import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BrowserRouter } from "react-router-dom";
import axios from "axios";
import MisCursos from "../pages/MisCursos/MisCursos";
import authContext from "../store/store";
import { isFileDownloadAllowed, getDefaultAllowDownload } from "../utils/courseFileUtils";

vi.mock("axios");

vi.mock("jwt-decode", () => ({
  jwtDecode: vi.fn(() => ({ email: "student@bloom.com", role: "user" }))
}));

vi.mock("../components/EditableText/EditableText.jsx", () => ({
  __esModule: true,
  default: ({ defaultText }) => <span>{defaultText}</span>
}));

// Mock pdfjs-dist for jsdom environment
const mockPageViewport = ({ scale = 1 }) => ({
  width: 600 * scale,
  height: 800 * scale
});

const mockRenderTask = () => ({
  promise: Promise.resolve(),
  cancel: vi.fn()
});

const mockPdfDoc = {
  numPages: 3,
  getPage: vi.fn(async () => ({
    getViewport: mockPageViewport,
    render: mockRenderTask
  })),
  destroy: vi.fn(async () => {})
};

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: vi.fn(() => ({
    promise: Promise.resolve(mockPdfDoc),
    destroy: vi.fn(async () => {})
  }))
}));

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: "/mock-pdf-worker.mjs"
}));

describe("courseFileUtils permissions", () => {
  it("respects explicit allowDownload true/false regardless of file type", () => {
    expect(isFileDownloadAllowed({ name: "guide.pdf", allowDownload: true })).toBe(true);
    expect(isFileDownloadAllowed({ name: "guide.pdf", allowDownload: false })).toBe(false);
    expect(isFileDownloadAllowed({ name: "notes.docx", allowDownload: false })).toBe(false);
    expect(isFileDownloadAllowed({ name: "slides.pptx", allowDownload: true })).toBe(true);
    expect(isFileDownloadAllowed({ name: "lesson.mp4", allowDownload: true })).toBe(true);
    expect(isFileDownloadAllowed({ name: "lesson.mp4", allowDownload: false })).toBe(false);
  });

  it("falls back to legacy behavior when allowDownload is undefined", () => {
    expect(isFileDownloadAllowed({ name: "worksheet.docx", fileType: "application/msword" })).toBe(true);
    expect(isFileDownloadAllowed({ name: "guide.pdf", fileType: "application/pdf" })).toBe(false);
    expect(isFileDownloadAllowed({ name: "slides.pptx" })).toBe(false);
  });

  it("sets default allowDownload to true only for Word files", () => {
    expect(getDefaultAllowDownload("doc.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe(true);
    expect(getDefaultAllowDownload("guide.pdf", "application/pdf")).toBe(false);
    expect(getDefaultAllowDownload("slides.pptx", "")).toBe(false);
  });
});

describe("MisCursos PDF viewer and per-file download permissions", () => {
  const sampleCourse = {
    id: 42,
    nombre: "Love & Relationships",
    descripcion: "Speaking pack",
    archivos: [
      {
        name: "Locked_Guide.pdf",
        fileType: "application/pdf",
        size: "1.20 MB",
        url: "https://ik.imagekit.io/demo/locked.pdf",
        allowDownload: false
      },
      {
        name: "Downloadable_Worksheet.pdf",
        fileType: "application/pdf",
        size: "0.45 MB",
        url: "https://ik.imagekit.io/demo/open.pdf",
        allowDownload: true
      },
      {
        name: "Slides_Class.pptx",
        fileType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        size: "2.10 MB",
        url: "https://ik.imagekit.io/demo/slides.pptx",
        allowDownload: true
      }
    ]
  };

  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();

    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      fillRect: vi.fn(),
      clearRect: vi.fn()
    }));

    axios.get.mockImplementation((url) => {
      if (url.includes("/api/admin/student-access/status/")) {
        return Promise.resolve({ data: { hasAccess: true } });
      }
      if (url.includes("/api/users/infoproducts/")) {
        return Promise.resolve({ data: [sampleCourse] });
      }
      return Promise.resolve({ data: [] });
    });
  });

  const renderViewer = () =>
    render(
      <authContext.Provider value={{ token: "tok", role: "user", user: { email: "student@bloom.com" } }}>
        <BrowserRouter>
          <MisCursos />
        </BrowserRouter>
      </authContext.Provider>
    );

  it("renders all PDF pages and respects allowDownload=false vs allowDownload=true across files", async () => {
    renderViewer();

    await waitFor(() => {
      expect(screen.getByText("Love & Relationships")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Love & Relationships"));

    // First file is Locked_Guide.pdf (allowDownload: false)
    await waitFor(() => {
      expect(screen.getByText("Solo lectura en web (Descarga prohibida)")).toBeInTheDocument();
      expect(screen.getByText("3 páginas")).toBeInTheDocument();
    });

    // Verify all 3 pages rendered without clipping
    expect(screen.getByText("Página 1 de 3")).toBeInTheDocument();
    expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
    expect(screen.getByText("Página 3 de 3")).toBeInTheDocument();

    // Sidebar badges reflect admin permissions
    expect(screen.getByText("Solo ver en web")).toBeInTheDocument();
    expect(screen.getAllByText("Ver • Descargar").length).toBe(2);

    // Zoom controls work
    fireEvent.click(screen.getByTitle("Acercar"));
    expect(screen.getByText("125%")).toBeInTheDocument();

    // Switch to Downloadable_Worksheet.pdf (allowDownload: true)
    fireEvent.click(screen.getByText("Downloadable_Worksheet.pdf"));

    await waitFor(() => {
      expect(screen.queryByText("Solo lectura en web (Descarga prohibida)")).not.toBeInTheDocument();
      expect(screen.getByText("Archivo Habilitado para Descarga")).toBeInTheDocument();
    });

    // Switch to Slides_Class.pptx (allowDownload: true)
    fireEvent.click(screen.getByText("Slides_Class.pptx"));
    await waitFor(() => {
      expect(screen.getByTitle("Slides_Class.pptx")).toBeInTheDocument();
      expect(screen.getByText("Archivo Habilitado para Descarga")).toBeInTheDocument();
    });
  });
});
