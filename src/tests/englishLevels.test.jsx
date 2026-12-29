import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BrowserRouter } from "react-router-dom";
import axios from "axios";
import InventarioProductos from "../pages/admin/productos/inventarioProductos";
import {
  ENGLISH_LEVELS,
  formatCourseLevelShort,
  extractPrimaryCefrCode,
  matchesCefrLevelFilter
} from "../utils/englishLevels";

vi.mock("axios");
vi.mock("sweetalert2", () => ({
  default: {
    fire: vi.fn().mockResolvedValue({ isConfirmed: true })
  }
}));

describe("englishLevels helpers", () => {
  it("formats preset and custom CEFR levels cleanly", () => {
    expect(formatCourseLevelShort("A1 · Principiante (Beginner)")).toBe("A1 · Principiante");
    expect(formatCourseLevelShort("B1")).toBe("B1 · Intermedio");
    expect(formatCourseLevelShort("B2+ Business")).toBe("B2+ Business");
    expect(formatCourseLevelShort("")).toBe("");
  });

  it("extracts primary CEFR code and matches CEFR catalog filters", () => {
    expect(extractPrimaryCefrCode("C1 · Avanzado (Advanced)")).toBe("c1");
    expect(matchesCefrLevelFilter({ subcategoria: "A1 / A2 · Básico Inicial" }, "a2")).toBe(true);
    expect(matchesCefrLevelFilter({ subcategoria: "Todos los niveles (A1 – C2)" }, "c1")).toBe(true);
    expect(matchesCefrLevelFilter({ subcategoria: "B1 · Intermedio (Intermediate)" }, "a1")).toBe(false);
  });
});

describe("InventarioProductos quick English level editor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    axios.get.mockImplementation((url) => {
      if (url.includes("/api/categories")) return Promise.resolve({ data: [] });
      if (url.includes("/api/home-categories")) return Promise.resolve({ data: [] });
      return Promise.resolve({
        data: [
          {
            id: 55,
            nombre: "English Speaking Pro",
            categoria: "Conversación",
            subcategoria: "B1 · Intermedio (Intermediate)",
            audience: "estudiantes",
            esInfoproducto: true,
            variantes: [{ precioAlPublico: 25000, stock: 99 }],
            archivosInfoproducto: [],
            speakingActivities: []
          }
        ]
      });
    });
    axios.put.mockResolvedValue({ data: {} });
  });

  it("allows changing the required English level directly from the inventory card and persists via PUT", async () => {
    render(
      <BrowserRouter>
        <InventarioProductos />
      </BrowserRouter>
    );

    const levelSelect = await screen.findByLabelText("Nivel de inglés para English Speaking Pro");
    expect(levelSelect.value).toBe("B1 · Intermedio (Intermediate)");

    const targetA1 = ENGLISH_LEVELS.find((l) => l.code === "A1").label;
    fireEvent.change(levelSelect, { target: { value: targetA1 } });

    await waitFor(() => {
      expect(axios.put).toHaveBeenCalledWith(
        expect.stringContaining("/products/55"),
        { subcategoria: targetA1 }
      );
    });

    await waitFor(() => {
      expect(screen.getByText(`Nivel: ${targetA1}`)).toBeInTheDocument();
    });
  });
});
