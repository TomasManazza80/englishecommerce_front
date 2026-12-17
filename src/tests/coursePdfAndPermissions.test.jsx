import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BrowserRouter } from "react-router-dom";
import axios from "axios";
import MisCursos from "../pages/MisCursos/MisCursos";
import CoursePdfViewer from "../components/CoursePdfViewer";
import authContext from "../store/store";
import { isFileDownloadAllowed, getDefaultAllowDownload } from "../utils/courseFileUtils";
import { getSafeWebPreviewUrl } from "../utils/mapPrintPolicy";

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
      const slidesIframe = screen.getByTitle("Slides_Class.pptx");
      expect(slidesIframe).toBeInTheDocument();
      expect(slidesIframe.getAttribute("sandbox")).not.toContain("allow-downloads");
      expect(slidesIframe.getAttribute("sandbox")).not.toContain("allow-popups");
      expect(screen.getByText("Archivo Habilitado para Descarga")).toBeInTheDocument();
    });
  });

  it("never downloads files automatically on course open, and downloads only on explicit user click when admin enabled allowDownload", async () => {
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      blob: () => Promise.resolve(new Blob(["file-bytes"], { type: "application/pdf" }))
    });
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:manual-download");
    URL.revokeObjectURL = vi.fn();

    const downloadableCourse = {
      id: 77,
      nombre: "Business Writing",
      descripcion: "Writable docs",
      archivos: [
        {
          name: "Workbook.pdf",
          fileType: "application/pdf",
          size: "1.00 MB",
          url: "https://ik.imagekit.io/demo/workbook.pdf?ik-attachment=true",
          allowView: true,
          allowDownload: true
        },
        {
          name: "Template.docx",
          fileType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          size: "0.50 MB",
          url: "https://ik.imagekit.io/demo/template.docx?ik-attachment=true",
          allowView: true,
          allowDownload: true
        }
      ]
    };

    axios.get.mockImplementation((url) => {
      if (url.includes("/api/admin/student-access/status/")) {
        return Promise.resolve({ data: { hasAccess: true } });
      }
      if (url.includes("/api/users/infoproducts/")) {
        return Promise.resolve({ data: [downloadableCourse] });
      }
      return Promise.resolve({ data: [] });
    });

    try {
      renderViewer();

      await waitFor(() => {
        expect(screen.getByText("Business Writing")).toBeInTheDocument();
      });

      // Enter the course
      fireEvent.click(screen.getByText("Business Writing"));

      await waitFor(() => {
        expect(screen.getByText("3 páginas")).toBeInTheDocument();
      });

      // Entering the course must NOT trigger any automatic download
      expect(anchorClickSpy).not.toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();

      // Switch to Word file (allowDownload=true): preview iframe must still block auto-downloads
      fireEvent.click(screen.getByText("Template.docx"));
      await waitFor(() => {
        const docxIframe = screen.getByTitle("Template.docx");
        expect(docxIframe).toBeInTheDocument();
        expect(docxIframe.getAttribute("sandbox")).not.toContain("allow-downloads");
        expect(docxIframe.getAttribute("sandbox")).not.toContain("allow-popups");
      });
      expect(anchorClickSpy).not.toHaveBeenCalled();
      expect(global.fetch).not.toHaveBeenCalled();

      // Only an explicit click on Descargar triggers download
      const downloadButtons = screen.getAllByRole("button", { name: /Descargar/i });
      fireEvent.click(downloadButtons[0]);

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith("https://ik.imagekit.io/demo/workbook.pdf?ik-attachment=true");
        expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      });
    } finally {
      anchorClickSpy.mockRestore();
      global.fetch = originalFetch;
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it("retries PDF loading via print-proxy when direct CORS fails and never renders a raw auto-downloading iframe", async () => {
    const pdfjsLib = await import("pdfjs-dist");

    // 1) Direct URL fails, proxy succeeds
    pdfjsLib.getDocument
      .mockImplementationOnce(() => ({
        promise: Promise.reject(new Error("CORS blocked")),
        destroy: vi.fn(async () => {})
      }))
      .mockImplementationOnce(() => ({
        promise: Promise.resolve(mockPdfDoc),
        destroy: vi.fn(async () => {})
      }));

    const { rerender, container } = render(
      <CoursePdfViewer
        url="https://ik.imagekit.io/demo/guide.pdf?ik-attachment=true"
        fileName="guide.pdf"
        apiUrl="https://api.bloom.test"
        courseId={42}
        allowDownload={false}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("3 páginas")).toBeInTheDocument();
    });

    expect(pdfjsLib.getDocument).toHaveBeenNthCalledWith(1, {
      url: "https://ik.imagekit.io/demo/guide.pdf",
      withCredentials: false
    });
    expect(pdfjsLib.getDocument).toHaveBeenNthCalledWith(2, {
      url: "https://api.bloom.test/api/auth/imagekit/print-proxy?url=https%3A%2F%2Fik.imagekit.io%2Fdemo%2Fguide.pdf&mode=view&courseId=42",
      withCredentials: false
    });
    expect(container.querySelector("iframe")).toBeNull();

    // 2) Both direct and proxy fail -> no raw iframe, no auto-download, manual download only if allowDownload=true
    pdfjsLib.getDocument.mockImplementation(() => ({
      promise: Promise.reject(new Error("Network down")),
      destroy: vi.fn(async () => {})
    }));

    const onDownload = vi.fn();
    rerender(
      <CoursePdfViewer
        url="https://ik.imagekit.io/demo/broken.pdf?ik-attachment=true"
        fileName="broken.pdf"
        apiUrl="https://api.bloom.test"
        allowDownload={true}
        onDownload={onDownload}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/No se pudo mostrar la vista previa web de este PDF/i)).toBeInTheDocument();
    });
    expect(container.querySelector("iframe")).toBeNull();
    expect(onDownload).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Descargar PDF/i }));
    expect(onDownload).toHaveBeenCalledTimes(1);

    // Unsupported Office formats like .rtf/.odt must not be embedded in Office viewer
    expect(
      getSafeWebPreviewUrl({ name: "notes.rtf", url: "https://ik.imagekit.io/demo/notes.rtf" }, "https://api.bloom.test")
    ).toBeNull();
    expect(
      getSafeWebPreviewUrl({ name: "notes.odt", url: "https://ik.imagekit.io/demo/notes.odt" }, "https://api.bloom.test")
    ).toBeNull();
  });

  it("expands interactive exercises to fill available space alongside a compact left sidebar and accurate file count", async () => {
    const scenariosOnlyCourse = {
      id: 88,
      nombre: "15 escenarios de conversación",
      descripcion: "Práctica oral guiada",
      archivos: []
    };

    axios.get.mockImplementation((url) => {
      if (url.includes("/api/admin/student-access/status/")) {
        return Promise.resolve({ data: { hasAccess: true } });
      }
      if (url.includes("/api/users/infoproducts/")) {
        return Promise.resolve({ data: [scenariosOnlyCourse] });
      }
      return Promise.resolve({ data: [] });
    });

    renderViewer();

    await waitFor(() => {
      expect(screen.getByText("15 escenarios de conversación")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("15 escenarios de conversación"));

    await waitFor(() => {
      expect(screen.getByTestId("course-content-grid")).toHaveAttribute("data-view-format", "interactive");
    });

    const grid = screen.getByTestId("course-content-grid");
    expect(grid.className).toContain("xl:grid-cols-[280px_minmax(0,1fr)]");
    expect(grid.className).not.toContain("_250px");
    const exercisesContainer = screen.getByTestId("interactive-exercises-container");
    expect(exercisesContainer.className).toContain("w-full");
    expect(exercisesContainer.className).not.toContain("max-w-4xl");
    expect(exercisesContainer.className).not.toContain("max-w-[680px]");
    expect(screen.getByText("0 Materiales")).toBeInTheDocument();
    expect(screen.getByText("Este curso no tiene archivos adjuntos.")).toBeInTheDocument();
  });

  it("unmounts cleanly when exiting a course even if PDFDocumentProxy has no destroy() method", async () => {
    const pdfjsLib = await import("pdfjs-dist");
    const cleanupSpy = vi.fn();
    const taskDestroySpy = vi.fn().mockResolvedValue(undefined);

    // Simulates pdfjs-dist v6 PDFDocumentProxy (has cleanup(), no destroy())
    const docWithoutDestroy = {
      numPages: 1,
      cleanup: cleanupSpy,
      getPage: vi.fn(async () => ({
        getViewport: mockPageViewport,
        render: mockRenderTask
      }))
    };

    pdfjsLib.getDocument.mockImplementationOnce(() => ({
      promise: Promise.resolve(docWithoutDestroy),
      destroy: taskDestroySpy
    }));

    const pdfCourse = {
      id: 91,
      nombre: "Curso PDF Exit Test",
      descripcion: "Test exit",
      archivos: [
        {
          name: "Test.pdf",
          fileType: "application/pdf",
          size: "1.00 MB",
          url: "https://ik.imagekit.io/demo/test.pdf",
          allowView: true,
          allowDownload: false
        }
      ]
    };

    axios.get.mockImplementation((url) => {
      if (url.includes("/api/admin/student-access/status/")) {
        return Promise.resolve({ data: { hasAccess: true } });
      }
      if (url.includes("/api/users/infoproducts/")) {
        return Promise.resolve({ data: [pdfCourse] });
      }
      return Promise.resolve({ data: [] });
    });

    renderViewer();

    await waitFor(() => {
      expect(screen.getByText("Curso PDF Exit Test")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Curso PDF Exit Test"));

    await waitFor(() => {
      expect(screen.getByText("1 página")).toBeInTheDocument();
    });

    // Clicking "Volver a Mis Cursos" unmounts CoursePdfViewer and must not throw
    fireEvent.click(screen.getByRole("button", { name: /Volver a Mis Cursos/i }));

    await waitFor(() => {
      expect(screen.getByText("Curso PDF Exit Test")).toBeInTheDocument();
    });
    expect(cleanupSpy).toHaveBeenCalledTimes(1);
    expect(taskDestroySpy).toHaveBeenCalledTimes(1);
  });
});
