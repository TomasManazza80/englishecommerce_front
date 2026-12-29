import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import HomeGridOrganizer from "../components/admin/HomeGridOrganizer";

vi.mock("axios");
vi.mock("sweetalert2", () => ({
  default: {
    fire: vi.fn(() => Promise.resolve({ isConfirmed: true })),
  },
}));

describe("HomeGridOrganizer", () => {
  const sampleCategories = [
    {
      id: 1,
      slug: "estudiantes",
      title: "Para estudiantes",
      emoji: "🎓",
      layoutStyle: "student",
      gridCols: null,
      sortOrder: 1,
      isDefault: true,
      isActive: true,
    },
    {
      id: 2,
      slug: "docentes",
      title: "Para docentes",
      emoji: "👩‍🏫",
      layoutStyle: "teacher",
      gridCols: null,
      sortOrder: 2,
      isDefault: true,
      isActive: true,
    },
  ];

  const sampleProducts = [
    {
      id: 101,
      nombre: "Inglés Conversacional",
      audience: "estudiantes",
      subcategoria: "A2 – Elemental",
      esInfoproducto: true,
      homeOrder: 0,
      showInHome: true,
      variantes: [{ precioAlPublico: 25000 }],
      imagenes: [],
    },
    {
      id: 102,
      nombre: "Preparación IELTS",
      audience: "estudiantes",
      subcategoria: "B2 – Intermedio Alto",
      esInfoproducto: true,
      homeOrder: 1,
      showInHome: true,
      variantes: [{ precioAlPublico: 35000 }],
      imagenes: [],
    },
    {
      id: 201,
      nombre: "Pack Speaking Docentes",
      audience: "docentes",
      subcategoria: "C1 – Avanzado",
      esInfoproducto: true,
      homeOrder: 0,
      showInHome: true,
      variantes: [{ precioAlPublico: 40000 }],
      imagenes: [],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    axios.get.mockImplementation((url) => {
      if (url.includes("/api/home-categories")) {
        return Promise.resolve({ data: sampleCategories });
      }
      if (url.includes("/products")) {
        return Promise.resolve({ data: sampleProducts });
      }
      return Promise.resolve({ data: [] });
    });
    axios.put.mockResolvedValue({ data: { ok: true } });
  });

  it("renders sections and courses, allows reordering, changing columns, hiding, and saving batch payload", async () => {
    render(
      <MemoryRouter>
        <HomeGridOrganizer />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Organizador de la Grilla del Inicio")).toBeInTheDocument();
      expect(screen.getByText("Inglés Conversacional")).toBeInTheDocument();
      expect(screen.getByText("Preparación IELTS")).toBeInTheDocument();
    });

    // Move "Inglés Conversacional" after "Preparación IELTS"
    fireEvent.click(screen.getByLabelText("Mover después Inglés Conversacional"));

    // Change desktop columns of first section ("Para estudiantes") to 3
    const col3Buttons = screen.getAllByRole("button", { name: "3" });
    fireEvent.click(col3Buttons[0]);

    // Move "Pack Speaking Docentes" to "estudiantes" section
    fireEvent.change(screen.getByLabelText("Cambiar sección de Pack Speaking Docentes"), {
      target: { value: "estudiantes" },
    });

    // Save changes
    const saveBtn = screen.getByRole("button", { name: /Guardar Organización/i });
    expect(saveBtn).not.toBeDisabled();
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(axios.put).toHaveBeenCalledWith(
        expect.stringContaining("/products/home-order"),
        expect.objectContaining({
          items: [
            { id: 102, homeOrder: 0, audience: "estudiantes", showInHome: true },
            { id: 101, homeOrder: 1, audience: "estudiantes", showInHome: true },
            { id: 201, homeOrder: 2, audience: "estudiantes", showInHome: true },
          ],
        })
      );
      expect(axios.put).toHaveBeenCalledWith(
        expect.stringContaining("/api/home-categories/reorder"),
        expect.objectContaining({
          categories: expect.arrayContaining([
            expect.objectContaining({ id: 1, sortOrder: 1, gridCols: 3 }),
            expect.objectContaining({ id: 2, sortOrder: 2, gridCols: null }),
          ]),
        })
      );
    });
  });

  it("allows hiding a course and restoring it from the hidden courses tray", async () => {
    render(
      <MemoryRouter>
        <HomeGridOrganizer />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Inglés Conversacional")).toBeInTheDocument();
    });

    const hideButtons = screen.getAllByTitle("Ocultar este curso del Inicio");
    fireEvent.click(hideButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/Cursos ocultos del Inicio \(1\)/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /^Mostrar$/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Cursos ocultos del Inicio/i)).not.toBeInTheDocument();
    });
  });
});
