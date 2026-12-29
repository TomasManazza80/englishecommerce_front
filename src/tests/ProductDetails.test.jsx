import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { Provider } from "react-redux";
import axios from "axios";
import { ReduxStore } from "../store/redux/ReduxStore";
import ProductDetails from "../pages/ProductDetails/ProductDetails";

vi.mock("axios");

vi.mock("lenis/react", () => ({
  useLenis: () => null
}));

vi.mock("sweetalert2", () => ({
  default: {
    fire: vi.fn().mockResolvedValue({ isConfirmed: false })
  }
}));

const renderProductDetails = (courseId = "99") =>
  render(
    <Provider store={ReduxStore}>
      <MemoryRouter initialEntries={[`/product/${courseId}`]}>
        <Routes>
          <Route path="/product/:id" element={<ProductDetails />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );

describe("ProductDetails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
  });

  it("renders course details without certificate or guarantee information", async () => {
    axios.get.mockResolvedValueOnce({
      data: {
        id: 99,
        nombre: "Avanzado",
        categoria: "Speaking",
        precioVenta: 16000,
        descripcion:
          "Diseñado para estudiantes avanzados.\nPráctica de estructuras gramaticales avanzadas.",
        archivosInfoproducto: [{ name: "Guia.pdf" }],
        speakingActivities: Array.from({ length: 19 }, (_, idx) => ({
          title: `Escenario ${idx + 1}`
        }))
      }
    });

    const { container } = renderProductDetails("99");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Avanzado" })).toBeInTheDocument();
    });

    expect(screen.getByText("4.9/5")).toBeInTheDocument();
    expect(screen.getByText("B1 → C1")).toBeInTheDocument();
    expect(screen.queryByText("12 Sem.")).not.toBeInTheDocument();
    expect(screen.queryByText("Acceso vitalicio")).not.toBeInTheDocument();

    expect(screen.queryByText("Este curso incluye:")).not.toBeInTheDocument();
    expect(screen.queryByText(/material\(es\) oficial\(es\) de estudio/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/práctica\(s\) guiada\(s\) con IA/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Tutor IA para resolución de dudas y pronunciación")).not.toBeInTheDocument();

    expect(screen.getByText("¿Cómo funciona el feedback fonético de la IA?")).toBeInTheDocument();
    expect(screen.getByText("¿Cuánto tiempo necesito dedicar al día?")).toBeInTheDocument();

    // Expand remaining FAQs and verify none mention certificate, guarantee, or weekly live session
    fireEvent.click(screen.getByText("¿Cómo funciona el feedback fonético de la IA?"));
    fireEvent.click(screen.getByText("¿Cuánto tiempo necesito dedicar al día?"));

    expect(
      screen.getByText(
        "El método está optimizado para personas con poco tiempo: 20 a 30 minutos al día son suficientes para generar memoria muscular y fluidez duradera."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/sesión semanal en vivo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/complementados/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/certificado/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/garant[ií]a/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/expectativas/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/reembolso/i)).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/certificado|garant[ií]a|expectativas|reembolso/i);
  });

  it("does not mention certificate in fallback bullets when description is missing", async () => {
    axios.get.mockResolvedValueOnce({
      data: {
        id: 100,
        nombre: "Curso Intermedio",
        categoria: "Conversación",
        precioVenta: 12000,
        descripcion: ""
      }
    });

    const { container } = renderProductDetails("100");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Curso Intermedio" })).toBeInTheDocument();
    });

    expect(screen.getByText("Material de estudio descargable")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/certificado|garant[ií]a|expectativas|reembolso/i);
  });

  it("displays the dynamic CEFR English level stored in subcategoria", async () => {
    axios.get.mockResolvedValueOnce({
      data: {
        id: 101,
        nombre: "Inglés Desde Cero",
        categoria: "Principiantes",
        subcategoria: "A1 · Principiante (Beginner)",
        precioVenta: 15000,
        descripcion: "Curso inicial."
      }
    });

    renderProductDetails("101");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Inglés Desde Cero" })).toBeInTheDocument();
    });

    expect(screen.getByText("A1 · Principiante")).toBeInTheDocument();
  });
});
