import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import authContext from "../store/store";
import AdminStudentAccess from "../pages/admin/AdminStudentAccess";
import MisCursos from "../pages/MisCursos/MisCursos";
import {
  formatAccessDurationLabel,
  getAccessCountdownState,
} from "../utils/accessDurationUtils";

vi.mock("axios");
vi.mock("jwt-decode", () => ({
  jwtDecode: vi.fn(() => ({ email: "student@test.com", role: "user" })),
}));
vi.mock("sweetalert2", () => ({
  default: {
    fire: vi.fn(() => Promise.resolve({ isConfirmed: true })),
  },
}));

describe("Pack Access Time Limit & Countdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("formats duration labels and countdown string cleanly", () => {
    expect(formatAccessDurationLabel(null, "days")).toBe("Sin límite");
    expect(formatAccessDurationLabel(30, "days")).toBe("30 días");
    expect(formatAccessDurationLabel(1, "months")).toBe("1 mes");

    const now = new Date("2026-12-29T12:00:00Z").getTime();
    const active = getAccessCountdownState("2026-12-30T14:05:09Z", now);
    expect(active.hasLimit).toBe(true);
    expect(active.isExpired).toBe(false);
    expect(active.formatted).toBe("1d 02h 05m 09s");

    const expired = getAccessCountdownState("2026-12-29T11:59:59Z", now);
    expect(expired.hasLimit).toBe(true);
    expect(expired.isExpired).toBe(true);
    expect(expired.formatted).toBe("00m 00s");
  });

  it("renders countdown and Renew button in AdminStudentAccess for timed packs", async () => {
    const future = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    axios.get.mockResolvedValueOnce({
      data: [
        {
          id: 50,
          verificationCode: "BLOOM-505050",
          name: "Sofía Pérez",
          userEmail: "sofia@test.com",
          cellphone: "5491112345678",
          status: "paid",
          total: 25000,
          accessGranted: true,
          accessGrantedAt: new Date().toISOString(),
          hasTimeLimit: true,
          earliestExpiresAt: future,
          allExpired: false,
          items: [
            {
              id: 7,
              title: "Pack Speaking 7 Días",
              accessDurationValue: 7,
              accessDurationUnit: "days",
              fechaExpiracion: future,
              isExpired: false,
            },
          ],
          createdAt: new Date().toISOString(),
        },
      ],
    });

    render(<AdminStudentAccess />);

    await waitFor(() => {
      expect(screen.getByText(/Sofía Pérez/i)).toBeInTheDocument();
      expect(screen.getByText(/Restan:/i)).toBeInTheDocument();
      expect(screen.getByText(/⏱ 7 días/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Renovar Tiempo/i })).toBeInTheDocument();
    });
  });

  it("shows live countdown in MisCursos for active timed pack and blocks expired screen", async () => {
    const future = new Date(Date.now() + 45 * 60 * 1000).toISOString();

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
              id: 10,
              nombre: "Pack Express 60m",
              categoria: "Estudiantes",
              subcategoria: "B1 – Intermedio",
              descripcion: "Contenido de práctica",
              imagenes: [],
              archivos: [{ name: "leccion.pdf", url: "https://cdn.test/leccion.pdf" }],
              speakingActivities: [],
              fechaExpiracion: future,
              isExpired: false,
              accesoHabilitado: true,
            },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });

    const { unmount } = render(
      <authContext.Provider
        value={{ token: "fake-jwt", role: "user", user: { email: "student@test.com" } }}
      >
        <MemoryRouter>
          <MisCursos />
        </MemoryRouter>
      </authContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText("Pack Express 60m")).toBeInTheDocument();
      expect(screen.getByText(/Tiempo restante:/i)).toBeInTheDocument();
    });

    unmount();

    // Now simulate expired access
    axios.get.mockImplementation((url) => {
      if (url.includes("/api/admin/student-access/status/")) {
        return Promise.resolve({
          data: {
            hasAccess: false,
            hasExpired: true,
            expiredAt: new Date(Date.now() - 60000).toISOString(),
            latestOrder: {
              verificationCode: "BLOOM-100099",
              accessGranted: true,
            },
          },
        });
      }
      if (url.includes("/api/users/infoproducts/")) {
        return Promise.resolve({
          data: [
            {
              id: 10,
              nombre: "Pack Express 60m",
              isExpired: true,
              accesoHabilitado: false,
              archivos: [],
            },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <authContext.Provider
        value={{ token: "fake-jwt", role: "user", user: { email: "student@test.com" } }}
      >
        <MemoryRouter>
          <MisCursos />
        </MemoryRouter>
      </authContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Curso Bloqueado por Vencimiento/i)).toBeInTheDocument();
      expect(screen.getByText(/Tiempo Límite Finalizado/i)).toBeInTheDocument();
    });
  });
});
