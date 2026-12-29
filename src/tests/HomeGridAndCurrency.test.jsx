import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CmsContext from "../store/CmsContext";
import HOME from "../pages/Home/index";

vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get: (_target, prop) => {
        const Tag = typeof prop === "string" ? prop : "div";
        return ({ children, ...props }) => <Tag {...props}>{children}</Tag>;
      },
    }
  ),
  AnimatePresence: ({ children }) => <>{children}</>,
}));

vi.mock("../components/Footer/Footer.jsx", () => ({
  default: () => <footer data-testid="footer" />,
}));

describe("Home Page Grid Ordering, Columns, Visibility & ARS Currency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

    global.fetch = vi.fn((url) => {
      if (String(url).includes("/api/home-categories")) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: 1,
              slug: "estudiantes",
              title: "Para estudiantes",
              badge: "Nivel A1-C2",
              description: "Cursos con tutor IA",
              icon: "school",
              emoji: "🎓",
              layoutStyle: "student",
              gridCols: 3,
              sortOrder: 1,
              isDefault: true,
              isActive: true,
            },
          ],
        });
      }
      if (String(url).includes("/products")) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: 10,
              nombre: "Curso Segundo",
              audience: "estudiantes",
              subcategoria: "B2 – Intermedio Alto",
              esInfoproducto: true,
              homeOrder: 2,
              showInHome: true,
              precioVenta: 28000,
              imagenes: ["https://cdn.test/2.jpg"],
            },
            {
              id: 11,
              nombre: "Curso Primero",
              audience: "estudiantes",
              subcategoria: "A1 – Principiante",
              esInfoproducto: true,
              homeOrder: 0,
              showInHome: true,
              precioVenta: 19500,
              imagenes: ["https://cdn.test/1.jpg"],
            },
            {
              id: 12,
              nombre: "Curso Oculto",
              audience: "estudiantes",
              subcategoria: "C1",
              esInfoproducto: true,
              homeOrder: 1,
              showInHome: false,
              precioVenta: 45000,
              imagenes: ["https://cdn.test/3.jpg"],
            },
          ],
        });
      }
      return Promise.resolve({ ok: true, json: async () => [] });
    });
  });

  it("renders courses sorted by homeOrder, excludes hidden courses, applies custom gridCols=3 basis, and formats prices in ARS", async () => {
    render(
      <CmsContext.Provider value={{ cmsReady: true, texts: {}, editMode: false }}>
        <MemoryRouter>
          <HOME />
        </MemoryRouter>
      </CmsContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText("Curso Primero")).toBeInTheDocument();
      expect(screen.getByText("Curso Segundo")).toBeInTheDocument();
    });

    // Hidden course should NOT appear in the Home grid
    expect(screen.queryByText("Curso Oculto")).not.toBeInTheDocument();

    // Order must follow homeOrder (Primero before Segundo)
    const h4s = screen
      .getAllByRole("heading", { level: 4 })
      .map((el) => el.textContent)
      .filter((t) => t === "Curso Primero" || t === "Curso Segundo");
    expect(h4s).toEqual(["Curso Primero", "Curso Segundo"]);

    // Verify ARS price formatting on Home cards
    expect(screen.getByText(/19\.500\s*ARS/i)).toBeInTheDocument();
    expect(screen.getByText(/28\.000\s*ARS/i)).toBeInTheDocument();

    // Verify gridCols=3 basis class applied to cards
    const card = screen.getByText("Curso Primero").closest("article");
    expect(card?.className).toContain("lg:basis-[calc(33.333%-0.9rem)]");
  });
});
