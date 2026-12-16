import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BrowserRouter } from "react-router-dom";
import authContext from "../store/store";
import FilePermissionSwitches from "../components/admin/FilePermissionSwitches";
import MisCursos from "../pages/MisCursos/MisCursos";
import {
  getFilePermissions,
  buildUpdatedFilePermissions,
  withDefaultFilePermissions,
  summarizeCourseFilePermissions,
  isOfficeDocument,
  getSafeWebPreviewUrl
} from "../utils/mapPrintPolicy";

vi.mock("axios", () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: [] }),
    post: vi.fn().mockResolvedValue({ data: {} }),
    put: vi.fn().mockResolvedValue({ data: {} })
  }
}));

vi.mock("jwt-decode", () => ({
  jwtDecode: vi.fn(() => ({ email: "admin@test.com", role: "admin" }))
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
      getPage: vi.fn(async () => ({
        getViewport: ({ scale = 1 }) => ({ width: 600 * scale, height: 800 * scale }),
        render: () => ({ promise: Promise.resolve(), cancel: vi.fn() })
      })),
      destroy: vi.fn(async () => {})
    }),
    destroy: vi.fn(async () => {})
  }))
}));

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: "/mock-pdf-worker.mjs"
}));

describe("File permissions policy", () => {
  it("supports combining Ver, Descargar, and Imprimir independently (including all 3 at once)", () => {
    const pdf = withDefaultFilePermissions({
      name: "Unit1.pdf",
      fileType: "application/pdf",
      url: "https://example.com/unit1.pdf"
    });

    expect(getFilePermissions(pdf)).toMatchObject({
      allowView: true,
      allowDownload: false,
      allowPrint: false,
      viewOnly: true,
      canSupportPrint: true
    });

    const viewAndDownload = buildUpdatedFilePermissions(pdf, { toggle: "download" });
    expect(getFilePermissions(viewAndDownload)).toMatchObject({
      allowView: true,
      allowDownload: true,
      allowPrint: false,
      viewOnly: false
    });

    const allThree = buildUpdatedFilePermissions(viewAndDownload, { toggle: "print" });
    expect(getFilePermissions(allThree)).toMatchObject({
      allowView: true,
      allowDownload: true,
      allowPrint: true,
      viewOnly: false
    });

    const downloadAndPrintNoView = buildUpdatedFilePermissions(allThree, { toggle: "view" });
    expect(getFilePermissions(downloadAndPrintNoView)).toMatchObject({
      allowView: false,
      allowDownload: true,
      allowPrint: true,
      viewOnly: false
    });
  });

  it("overrides legacy Word/Map defaults when explicit admin flags are set", () => {
    const lockedWord = {
      name: "worksheet.docx",
      fileType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      allowView: true,
      allowDownload: false,
      allowPrint: false
    };
    expect(getFilePermissions(lockedWord)).toMatchObject({
      allowView: true,
      allowDownload: false,
      allowPrint: false,
      viewOnly: true,
      canSupportPrint: false
    });

    const lockedMap = {
      name: "Grammar Maps.pdf",
      fileType: "application/pdf",
      allowView: true,
      allowDownload: false,
      allowPrint: false
    };
    expect(getFilePermissions(lockedMap, { nombre: "Grammar Maps Course" })).toMatchObject({
      allowView: true,
      allowDownload: false,
      allowPrint: false,
      viewOnly: true
    });
  });

  it("summarizes file permissions accurately across a course", () => {
    const files = [
      { name: "a.pdf", fileType: "application/pdf", allowView: true, allowDownload: true, allowPrint: false },
      { name: "b.pdf", fileType: "application/pdf", allowView: true, allowDownload: false, allowPrint: true },
      { name: "c.pdf", fileType: "application/pdf", allowView: true, allowDownload: true, allowPrint: true },
      { name: "d.pdf", fileType: "application/pdf", allowView: false, allowDownload: true, allowPrint: false }
    ];

    expect(summarizeCourseFilePermissions(files)).toEqual({
      total: 4,
      viewable: 3,
      downloadable: 3,
      printable: 2,
      viewOnly: 0
    });
  });
});

describe("FilePermissionSwitches component", () => {
  it("renders Ver, Descargar, and Imprimir switches and emits independent toggles", () => {
    const onToggle = vi.fn();
    const pdf = {
      name: "Guide.pdf",
      fileType: "application/pdf",
      allowView: true,
      allowDownload: true,
      allowPrint: true
    };

    render(<FilePermissionSwitches file={pdf} onToggle={onToggle} />);

    const viewSwitch = screen.getByRole("switch", { name: /Permitir ver Guide\.pdf/i });
    const downloadSwitch = screen.getByRole("switch", { name: /Permitir descargar Guide\.pdf/i });
    const printSwitch = screen.getByRole("switch", { name: /Permitir imprimir Guide\.pdf/i });

    expect(viewSwitch).toHaveAttribute("aria-checked", "true");
    expect(downloadSwitch).toHaveAttribute("aria-checked", "true");
    expect(printSwitch).toHaveAttribute("aria-checked", "true");

    fireEvent.click(viewSwitch);
    expect(onToggle).toHaveBeenCalledWith({ toggle: "view" });

    fireEvent.click(downloadSwitch);
    expect(onToggle).toHaveBeenCalledWith({ toggle: "download" });

    fireEvent.click(printSwitch);
    expect(onToggle).toHaveBeenCalledWith({ toggle: "print" });
  });

  it("labels view-only and print-only states clearly when a single switch is active", () => {
    const viewOnlyPdf = {
      name: "ReadOnly.pdf",
      fileType: "application/pdf",
      allowView: true,
      allowDownload: false,
      allowPrint: false
    };
    const { rerender } = render(<FilePermissionSwitches file={viewOnlyPdf} onToggle={vi.fn()} />);
    expect(screen.getByText("Solo ver")).toBeInTheDocument();

    const printOnlyPdf = {
      name: "PrintOnly.pdf",
      fileType: "application/pdf",
      allowView: false,
      allowDownload: false,
      allowPrint: true
    };
    rerender(<FilePermissionSwitches file={printOnlyPdf} onToggle={vi.fn()} />);
    expect(screen.getByText("Solo imprimir")).toBeInTheDocument();
  });

  it("disables Imprimir for media/office formats while keeping Ver and Descargar active", () => {
    const onToggle = vi.fn();
    const video = {
      name: "lesson.mp4",
      fileType: "video/mp4",
      allowView: true,
      allowDownload: false,
      allowPrint: false
    };

    render(<FilePermissionSwitches file={video} onToggle={onToggle} />);

    const printSwitch = screen.getByRole("switch", { name: /Permitir imprimir lesson\.mp4/i });
    const downloadSwitch = screen.getByRole("switch", { name: /Permitir descargar lesson\.mp4/i });
    const viewSwitch = screen.getByRole("switch", { name: /Permitir ver lesson\.mp4/i });

    expect(printSwitch).toBeDisabled();
    expect(downloadSwitch).not.toBeDisabled();
    expect(viewSwitch).not.toBeDisabled();

    fireEvent.click(printSwitch);
    expect(onToggle).not.toHaveBeenCalled();

    fireEvent.click(downloadSwitch);
    expect(onToggle).toHaveBeenCalledWith({ toggle: "download" });
  });
});

describe("MisCursos individual file permission enforcement", () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      fillRect: vi.fn(),
      clearRect: vi.fn()
    }));
  });

  const renderPreview = (archivos) =>
    render(
      <authContext.Provider value={{ token: "tok", role: "admin", user: { email: "admin@test.com" } }}>
        <BrowserRouter>
          <MisCursos
            previewCourse={{
              id: 99,
              nombre: "Curso de Prueba Permisos",
              descripcion: "Contenido de prueba",
              archivosInfoproducto: archivos
            }}
            onClosePreview={() => {}}
          />
        </BrowserRouter>
      </authContext.Provider>
    );

  it("renders download, print, all-three, and view-only states per individual file", () => {
    renderPreview([
      {
        name: "solo-descarga.pdf",
        fileType: "application/pdf",
        url: "https://example.com/solo-descarga.pdf",
        allowView: true,
        allowDownload: true,
        allowPrint: false
      },
      {
        name: "solo-impresion.pdf",
        fileType: "application/pdf",
        url: "https://example.com/solo-impresion.pdf",
        allowView: true,
        allowDownload: false,
        allowPrint: true
      },
      {
        name: "todos.pdf",
        fileType: "application/pdf",
        url: "https://example.com/todos.pdf",
        allowView: true,
        allowDownload: true,
        allowPrint: true
      },
      {
        name: "solo-ver.pdf",
        fileType: "application/pdf",
        url: "https://example.com/solo-ver.pdf",
        allowView: true,
        allowDownload: false,
        allowPrint: false
      }
    ]);

    expect(screen.getByText(/Archivo Habilitado para Descarga/i)).toBeInTheDocument();
    expect(screen.getByLabelText("solo-descarga.pdf")).toHaveAttribute("data-allow-download", "true");
    expect(screen.getByLabelText("solo-descarga.pdf")).toHaveAttribute("data-allow-print", "false");

    fireEvent.click(screen.getByText("solo-impresion.pdf"));
    expect(screen.getByText(/Impresión Habilitada - Protección Anti-Descarga/i)).toBeInTheDocument();
    expect(screen.getByLabelText("solo-impresion.pdf")).toHaveAttribute("data-allow-download", "false");
    expect(screen.getByLabelText("solo-impresion.pdf")).toHaveAttribute("data-allow-print", "true");

    fireEvent.click(screen.getByText("todos.pdf"));
    expect(screen.getByText(/Descarga e Impresión Habilitadas/i)).toBeInTheDocument();
    expect(screen.getByLabelText("todos.pdf")).toHaveAttribute("data-allow-download", "true");
    expect(screen.getByLabelText("todos.pdf")).toHaveAttribute("data-allow-print", "true");

    fireEvent.click(screen.getByText("solo-ver.pdf"));
    expect(screen.getByText(/Solo Lectura - Protección Anti-Descarga/i)).toBeInTheDocument();
    expect(screen.getByLabelText("solo-ver.pdf")).toHaveAttribute("data-allow-download", "false");
    expect(screen.getByLabelText("solo-ver.pdf")).toHaveAttribute("data-allow-print", "false");
  });

  it("never renders a raw download-triggering iframe for PowerPoint or unknown binary files", () => {
    const pptCustomName = {
      name: "Clase 1 Presentación",
      url: "https://ik.imagekit.io/tdgfhnzop/products/materials/clase1.pptx?ik-attachment=true",
      allowView: true,
      allowDownload: false,
      allowPrint: false
    };
    expect(isOfficeDocument(pptCustomName)).toBe(true);
    expect(getSafeWebPreviewUrl(pptCustomName, "http://localhost:3003")).toBe(
      "https://view.officeapps.live.com/op/embed.aspx?src=https%3A%2F%2Fik.imagekit.io%2Ftdgfhnzop%2Fproducts%2Fmaterials%2Fclase1.pptx"
    );

    const zipFile = {
      name: "recursos.zip",
      fileType: "application/zip",
      url: "https://ik.imagekit.io/tdgfhnzop/products/materials/recursos.zip",
      allowView: true,
      allowDownload: false,
      allowPrint: false
    };
    expect(getSafeWebPreviewUrl(zipFile, "http://localhost:3003")).toBeNull();

    renderPreview([pptCustomName, zipFile]);

    const pptIframe = screen.getByTitle("Clase 1 Presentación");
    expect(pptIframe.getAttribute("src")).toContain("https://view.officeapps.live.com/op/embed.aspx?src=");
    expect(pptIframe.getAttribute("sandbox")).not.toContain("allow-downloads");

    fireEvent.click(screen.getByText("recursos.zip"));
    expect(screen.queryByTitle("recursos.zip")).not.toBeInTheDocument();
    expect(screen.getByText(/Este formato no tiene vista previa directa en web/i)).toBeInTheDocument();
  });
});
