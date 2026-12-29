import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import Swal from "sweetalert2";
import authContext from "../store/store";
import CourseImageViewer from "../components/CourseImageViewer";
import PackAccessDurationField from "../components/admin/PackAccessDurationField";
import MisCursos from "../pages/MisCursos/MisCursos";

vi.mock("axios");
vi.mock("jwt-decode", () => ({
  jwtDecode: vi.fn(() => ({ email: "alumno@test.com", role: "user" })),
}));
vi.mock("sweetalert2", () => ({
  default: {
    fire: vi.fn(() => Promise.resolve({ isConfirmed: true })),
  },
}));

describe("HD Image Viewer, Pack Duration Configurator & Live Auto-Lock", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("CourseImageViewer renders HD controls, supports 50%-300% zoom, fit toggle, and strips attachment params", () => {
    const onPrint = vi.fn();
    render(
      <CourseImageViewer
        url="https://ik.imagekit.io/demo/map.png?ik-attachment=true"
        fileName="Grammar Map.png"
        allowDownload={false}
        allowPrint={true}
        onPrint={onPrint}
      />
    );

    const img = screen.getByAltText("Grammar Map.png");
    expect(img.getAttribute("src")).toBe("https://ik.imagekit.io/demo/map.png");
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Zoom in cleanly
    const zoomInBtn = screen.getByTitle("Acercar");
    fireEvent.click(zoomInBtn);
    expect(screen.getByText("125%")).toBeInTheDocument();

    // Reset back to 100%
    fireEvent.click(screen.getByRole("button", { name: "100%" }));
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Toggle fit mode
    fireEvent.click(screen.getByRole("button", { name: /Ver completa/i }));
    expect(screen.getByRole("button", { name: /Ajustar al ancho/i })).toBeInTheDocument();

    // Print action allowed when allowPrint=true
    fireEvent.click(screen.getByRole("button", { name: /Imprimir/i }));
    expect(onPrint).toHaveBeenCalledTimes(1);
  });

  it("PackAccessDurationField lets admin choose presets, custom minutes/hours/days/months, or remove limit", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <PackAccessDurationField
        durationValue={null}
        durationUnit="days"
        onChange={onChange}
      />
    );

    expect(screen.getByText(/Sin límite de tiempo/i)).toBeInTheDocument();

    // Select 30 days preset
    fireEvent.click(screen.getByRole("button", { name: /30 días/i }));
    expect(onChange).toHaveBeenCalledWith(30, "days");

    // Re-render with custom minutes
    rerender(
      <PackAccessDurationField
        durationValue={45}
        durationUnit="minutes"
        onChange={onChange}
      />
    );
    expect(screen.getByText(/⏱ Límite: 45 minutos/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Unidad de tiempo límite"), {
      target: { value: "hours" },
    });
    expect(onChange).toHaveBeenCalledWith(45, "hours");

    fireEvent.click(screen.getByRole("button", { name: /Quitar límite/i }));
    expect(onChange).toHaveBeenCalledWith(null, "days");
  });

  it("MisCursos automatically closes and locks the open course viewer the moment the countdown reaches 0", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const baseNow = new Date("2026-12-29T12:00:00.000Z");
    vi.setSystemTime(baseNow);

    const expiresIn2Sec = new Date(baseNow.getTime() + 2500).toISOString();

    axios.get.mockImplementation((url) => {
      if (url.includes("/api/admin/student-access/status/")) {
        return Promise.resolve({
          data: { hasAccess: true, hasExpired: false, latestOrder: { accessGranted: true } },
        });
      }
      if (url.includes("/api/users/infoproducts/")) {
        return Promise.resolve({
          data: [
            {
              id: 77,
              nombre: "Pack Reloj Live",
              categoria: "Estudiantes",
              subcategoria: "B1",
              descripcion: "Curso temporizado",
              imagenes: [],
              archivos: [
                {
                  name: "Mapa.png",
                  fileType: "image/png",
                  url: "https://cdn.test/mapa.png",
                },
              ],
              speakingActivities: [],
              fechaExpiracion: expiresIn2Sec,
              isExpired: false,
              accesoHabilitado: true,
            },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <authContext.Provider
        value={{ token: "fake-jwt", role: "user", user: { email: "alumno@test.com" } }}
      >
        <MemoryRouter>
          <MisCursos />
        </MemoryRouter>
      </authContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText("Pack Reloj Live")).toBeInTheDocument();
    });

    // Open the course while timer is still active
    fireEvent.click(screen.getByText("Pack Reloj Live"));
    await waitFor(() => {
      expect(screen.getByText(/Volver a Mis Cursos/i)).toBeInTheDocument();
    });

    // Advance clock past expiration and verify viewer closes and triggers lock alert
    await act(async () => {
      vi.advanceTimersByTime(3200);
    });

    await waitFor(() => {
      expect(screen.queryByText(/Volver a Mis Cursos/i)).not.toBeInTheDocument();
      expect(Swal.fire).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Tiempo límite finalizado",
        })
      );
    });
  });
});
