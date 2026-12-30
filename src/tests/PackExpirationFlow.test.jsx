import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import Swal from "sweetalert2";
import authContext from "../store/store";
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

describe("Student Expiration Flow in MisCursos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks opening an expired course while still letting the student open an active unlimited course", async () => {
    const expiredDate = new Date(Date.now() - 5 * 60 * 1000).toISOString();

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
              id: 1,
              nombre: "Pack Vencido 24h",
              categoria: "Estudiantes",
              subcategoria: "A2",
              descripcion: "Ya expiró",
              imagenes: [],
              archivos: [],
              speakingActivities: [],
              fechaExpiracion: expiredDate,
              isExpired: true,
              accesoHabilitado: false,
            },
            {
              id: 2,
              nombre: "Pack Permanente",
              categoria: "Estudiantes",
              subcategoria: "B1",
              descripcion: "Acceso libre",
              imagenes: [],
              archivos: [
                {
                  name: "Guia.png",
                  fileType: "image/png",
                  url: "https://cdn.test/guia.png",
                },
              ],
              speakingActivities: [],
              fechaExpiracion: null,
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
      expect(screen.getByText("Pack Vencido 24h")).toBeInTheDocument();
      expect(screen.getByText("Pack Permanente")).toBeInTheDocument();
    });

    expect(screen.getByText("Curso Bloqueado")).toBeInTheDocument();
    expect(screen.getByText("Acceso vencido")).toBeInTheDocument();

    // Clicking the expired course MUST NOT open the viewer and MUST show lock alert
    fireEvent.click(screen.getByText("Pack Vencido 24h"));
    expect(screen.queryByTestId("course-content-grid")).not.toBeInTheDocument();
    expect(Swal.fire).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Curso Bloqueado",
      })
    );

    // Clicking the unlimited course opens it normally
    fireEvent.click(screen.getByText("Pack Permanente"));
    await waitFor(() => {
      expect(screen.getByTestId("course-content-grid")).toBeInTheDocument();
      expect(screen.getByLabelText("Guia.png")).toBeInTheDocument();
    });
  });

  it("closes active course, switches UI to expired lock screen, and prevents re-entry when timer runs out", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const t0 = new Date("2026-12-30T10:00:00.000Z");
    vi.setSystemTime(t0);
    const expiresAt = new Date(t0.getTime() + 3000).toISOString();

    let serverExpired = false;

    axios.get.mockImplementation((url) => {
      if (url.includes("/api/admin/student-access/status/")) {
        return Promise.resolve({
          data: serverExpired
            ? {
                hasAccess: false,
                hasExpired: true,
                expiredAt: expiresAt,
                latestOrder: {
                  verificationCode: "BLOOM-123456",
                  accessGranted: true,
                },
              }
            : { hasAccess: true, hasExpired: false, latestOrder: { accessGranted: true } },
        });
      }
      if (url.includes("/api/users/infoproducts/")) {
        return Promise.resolve({
          data: [
            {
              id: 55,
              nombre: "Pack 3 Segundos",
              categoria: "Estudiantes",
              subcategoria: "B2",
              descripcion: "Demo tiempo límite",
              imagenes: [],
              archivos: serverExpired
                ? []
                : [{ name: "Slides.png", fileType: "image/png", url: "https://cdn.test/s.png" }],
              speakingActivities: [],
              fechaExpiracion: expiresAt,
              isExpired: serverExpired,
              accesoHabilitado: !serverExpired,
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
      expect(screen.getByText("Pack 3 Segundos")).toBeInTheDocument();
      expect(screen.getByText(/Tiempo restante:/i)).toBeInTheDocument();
    });

    // Open while active
    fireEvent.click(screen.getByText("Pack 3 Segundos"));
    await waitFor(() => {
      expect(screen.getByTestId("course-content-grid")).toBeInTheDocument();
    });

    // Simulate 4 seconds passing on server & client clock
    serverExpired = true;
    await act(async () => {
      vi.advanceTimersByTime(4000);
    });

    // Viewer closes, lock notification appears, and MisCursos shows locked screen
    await waitFor(() => {
      expect(screen.queryByTestId("course-content-grid")).not.toBeInTheDocument();
      expect(Swal.fire).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Tiempo límite finalizado",
        })
      );
      expect(screen.getByText("Curso Bloqueado por Vencimiento")).toBeInTheDocument();
    });
  });
});
