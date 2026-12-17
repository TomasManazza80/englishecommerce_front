import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { Provider } from "react-redux";
import axios from "axios";
import { ReduxStore } from "../store/redux/ReduxStore";
import authContext from "../store/store";
import StudentChat from "../pages/StudentChat";
import NavBar from "../components/NavBar/index.jsx";
import MisCursos from "../pages/MisCursos/MisCursos";

vi.mock("axios");

vi.mock("jwt-decode", () => ({
  jwtDecode: vi.fn(() => ({ email: "admin@bloom.com", role: "admin" }))
}));

vi.mock("sweetalert2", () => ({
  default: {
    fire: vi.fn().mockResolvedValue({ isConfirmed: true })
  }
}));

vi.mock("../components/EditableText/EditableText.jsx", () => ({
  __esModule: true,
  default: ({ defaultText }) => <span>{defaultText}</span>
}));

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: vi.fn(() => ({
    promise: Promise.resolve({
      numPages: 1,
      getPage: vi.fn(),
      destroy: vi.fn(async () => {})
    }),
    destroy: vi.fn(async () => {})
  }))
}));

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: "/mock-pdf-worker.mjs"
}));

const sampleActivities = [
  {
    num: "01",
    emoji: "❤️",
    title: "First Date Chat",
    topics: ["hobbies", "small talk"],
    questions: [
      {
        q: "You have just met someone for a first date at a café. Describe the setting and ask about their hobbies.",
        hint: "Use: 'I'm glad we could meet here because...' / 'What do you enjoy doing in your free time?'",
        vocab: ["cozy", "hobbies", "free time"]
      },
      {
        q: "Tell your date about a memorable trip you took recently.",
        hint: "Use past simple and feelings: 'Last year I visited...' / 'It felt amazing because...'",
        vocab: ["memorable", "trip", "experience"]
      }
    ]
  },
  {
    num: "02",
    emoji: "☕",
    title: "Keeping the Conversation Going",
    topics: ["follow-up questions"],
    questions: [
      {
        q: "Ask a thoughtful follow-up question about their favorite movie or music.",
        hint: "Use: 'What kind of... do you enjoy most?'",
        vocab: ["soundtrack", "genre", "recommend"]
      }
    ]
  }
];

function LocationProbe() {
  const loc = useLocation();
  return (
    <div
      data-testid="location-probe"
      data-pathname={loc.pathname}
      data-state={JSON.stringify(loc.state || null)}
    />
  );
}

describe("StudentChat expanded dark AI Tutor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();

    global.URL.createObjectURL = vi.fn(() => "blob:mock-audio");
    global.URL.revokeObjectURL = vi.fn();

    window.Audio = class MockAudio {
      constructor() {
        this.preload = "auto";
        this.volume = 1;
        this.currentTime = 0;
        this.onended = null;
        this.onerror = null;
      }
      play() {
        return Promise.resolve(undefined);
      }
      pause() {}
    };

    axios.get.mockImplementation((url) => {
      if (url.includes("/api/pronunciation/chat-history/")) {
        return Promise.resolve({ data: { history: [] } });
      }
      return Promise.resolve({ data: [] });
    });

    axios.post.mockImplementation((url) => {
      if (url.includes("/api/tts")) {
        return Promise.resolve({ data: new Blob(["mock-audio"], { type: "audio/mpeg" }) });
      }
      if (url.includes("/api/pronunciation/chat")) {
        return Promise.resolve({
          data: {
            reply: "Great start! Try describing the cozy atmosphere of the café too.",
            corrections: [
              {
                incorrect: "hi there was about the girls",
                correct: "Hi, I'm glad we could meet here at this nice café.",
                explanation: "Usa frases naturales para describir el lugar."
              }
            ]
          }
        });
      }
      return Promise.resolve({ data: {} });
    });

    axios.put.mockResolvedValue({ data: {} });
  });

  const renderChat = ({ role = "user", stateOverrides = {} } = {}) => {
    const initialState = {
      courseId: 55,
      courseName: "LOVE & RELATIONSHIPS",
      courseCategory: "Conversation",
      courseLevel: "B1",
      speakingActivities: sampleActivities,
      activeScenario: sampleActivities[0],
      activeQuestion: sampleActivities[0].questions[0].q,
      initialScenarioIdx: 0,
      initialQuestionIdx: 0,
      initialAutoSpeak: false,
      returnPath: "/mis-cursos",
      ...stateOverrides
    };

    return render(
      <Provider store={ReduxStore}>
        <authContext.Provider value={{ token: "fake-jwt", role, user: { email: `${role}@bloom.com` } }}>
          <MemoryRouter initialEntries={[{ pathname: "/chat", state: initialState }]}>
            <Routes>
              <Route path="/" element={<NavBar />}>
                <Route path="chat" element={<StudentChat />} />
                <Route path="mis-cursos" element={<LocationProbe />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </authContext.Provider>
      </Provider>
    );
  };

  it("renders dark web styles, hides public navbar, and matches Photo 2 UI & controls", async () => {
    const { container } = renderChat({ role: "user" });

    await waitFor(() => {
      expect(screen.getByText(/Tutor IA • LOVE & RELATIONSHIPS/i)).toBeInTheDocument();
    });

    // Dark theme tokens present, old light pink classes absent, public navbar hidden
    expect(container.querySelector(".bg-surface-container-low")).toBeTruthy();
    expect(container.querySelector(".bg-\\[\\#f8f3f6\\]")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(document.body.style.backgroundColor).toBe("rgb(21, 16, 35)");

    // Material question bar, Tip, voice selector, speaker toggle, collapse, close, and mic/input
    expect(screen.getByText(/Powered by Google Gemini • Voz Neural Humana HD/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Seleccionar voz del Tutor IA")).toBeInTheDocument();
    expect(screen.getByLabelText("Seleccionar pregunta del material")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Siguiente/i })).toBeInTheDocument();
    expect(screen.getByText(/I'm glad we could meet here because/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Escribe tu respuesta o presiona el micro para hablar/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Escuchar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Editar/i })).toBeNull();
  });

  it("switches questions via dropdown and Siguiente button and updates Tip", async () => {
    renderChat({ role: "user" });

    await waitFor(() => {
      expect(screen.getByLabelText("Seleccionar pregunta del material")).toBeInTheDocument();
    });

    // Click Siguiente -> moves to 01.2
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));

    await waitFor(() => {
      expect(screen.getByText(/Let's practice "First Date Chat" \(Question 2\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Last year I visited/i)).toBeInTheDocument();
    });

    // Select 02.1 (1:0) via dropdown
    fireEvent.change(screen.getByLabelText("Seleccionar pregunta del material"), {
      target: { value: "1:0" }
    });

    await waitFor(() => {
      expect(screen.getByText(/Let's practice "Keeping the Conversation Going" \(Question 1\)/i)).toBeInTheDocument();
      expect(screen.getByText(/What kind of\.\.\. do you enjoy most/i)).toBeInTheDocument();
    });
  });

  it("sends message, displays corrections card, and plays/stops per-message audio", async () => {
    renderChat({ role: "user" });

    await waitFor(() => {
      expect(screen.getByText(/Hello! I am your AI Conversation Tutor/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/Escribe tu respuesta/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/Escribe tu respuesta/i);
    fireEvent.change(input, { target: { value: "hi there was about the girls" } });
    fireEvent.click(screen.getByLabelText("Enviar mensaje"));

    await waitFor(() => {
      expect(screen.getAllByText("hi there was about the girls")).toHaveLength(2);
      expect(screen.getByText(/Great start! Try describing the cozy atmosphere/i)).toBeInTheDocument();
      expect(screen.getByText(/Corrección y Recomendación:/i)).toBeInTheDocument();
      expect(screen.getByText("Hi, I'm glad we could meet here at this nice café.")).toBeInTheDocument();
    });

    const listenButtons = screen.getAllByRole("button", { name: "Escuchar" });
    fireEvent.click(listenButtons[0]);

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining("/api/tts"),
        expect.objectContaining({ text: expect.stringContaining("LOVE & RELATIONSHIPS") }),
        expect.any(Object)
      );
      expect(screen.getByRole("button", { name: "Detener" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Detener" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Detener" })).toBeNull();
    });
  });

  it("allows admin to open Editar modal and save updated material questions", async () => {
    renderChat({ role: "admin" });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Editar/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Editar/i }));

    await waitFor(() => {
      expect(screen.getByText(/Editar Preguntas del Material • LOVE & RELATIONSHIPS/i)).toBeInTheDocument();
    });

    const questionTextarea = screen.getByPlaceholderText(/Escribe la pregunta en inglés sobre este material/i);
    fireEvent.change(questionTextarea, {
      target: { value: "What makes a first conversation unforgettable?" }
    });

    fireEvent.click(screen.getByRole("button", { name: /Guardar Preguntas del Material/i }));

    await waitFor(() => {
      expect(axios.put).toHaveBeenCalledWith(
        expect.stringContaining("/products/55"),
        expect.objectContaining({
          speakingActivities: expect.arrayContaining([
            expect.objectContaining({
              questions: expect.arrayContaining([
                expect.objectContaining({
                  q: "What makes a first conversation unforgettable?"
                })
              ])
            })
          ])
        }),
        expect.any(Object)
      );
      expect(screen.getByText(/I updated our practice questions/i)).toBeInTheDocument();
    });
  });

  it("returns to MisCursos on close_fullscreen with resume state", async () => {
    renderChat({
      role: "user",
      stateOverrides: {
        initialMessages: [
          { role: "ai", content: "Hello! Initial message" },
          { role: "user", content: "Hello tutor!" }
        ]
      }
    });

    await waitFor(() => {
      expect(screen.getByText("Hello tutor!")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText("Salir de pantalla completa"));

    await waitFor(() => {
      const probe = screen.getByTestId("location-probe");
      expect(probe).toHaveAttribute("data-pathname", "/mis-cursos");
      const resumed = JSON.parse(probe.getAttribute("data-state"));
      expect(resumed).toMatchObject({
        resumeCourseId: 55,
        resumeCourseName: "LOVE & RELATIONSHIPS",
        resumeAiModal: true
      });
      expect(resumed.resumeMessages).toHaveLength(2);
    });
  });

  it("reopens course and AI modal in MisCursos when returning from fullscreen chat", async () => {
    axios.get.mockImplementation((url) => {
      if (url.includes("/api/admin/student-access/status/")) {
        return Promise.resolve({ data: { hasAccess: true } });
      }
      if (url.includes("/api/users/infoproducts/")) {
        return Promise.resolve({
          data: [
            {
              id: 55,
              nombre: "LOVE & RELATIONSHIPS",
              descripcion: "First date English",
              speakingActivities: sampleActivities,
              archivos: []
            }
          ]
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <authContext.Provider value={{ token: "tok", role: "user", user: { email: "student@bloom.com" } }}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: "/mis-cursos",
              state: {
                resumeCourseId: 55,
                resumeCourseName: "LOVE & RELATIONSHIPS",
                resumeScenarioIdx: 0,
                resumeQuestionIdx: 1,
                resumeMessages: [
                  { role: "ai", content: "Welcome back from fullscreen!" },
                  { role: "user", content: "Thanks!" }
                ],
                resumeAutoSpeak: false,
                resumeAiModal: true
              }
            }
          ]}
        >
          <Routes>
            <Route path="/mis-cursos" element={<MisCursos />} />
          </Routes>
        </MemoryRouter>
      </authContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText("Welcome back from fullscreen!")).toBeInTheDocument();
      expect(screen.getByText("Thanks!")).toBeInTheDocument();
      expect(screen.getByLabelText("Abrir en pantalla completa")).toBeInTheDocument();
    });
  });
});
