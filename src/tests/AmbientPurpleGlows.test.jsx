import React from "react";
import { render } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import AmbientPurpleGlows from "../components/AmbientPurpleGlows";

describe("AmbientPurpleGlows", () => {
  it("renders multi-depth randomized purple glow layers for tall-section with vignette", () => {
    const { container } = render(<AmbientPurpleGlows preset="tall-section" showVignette />);
    const root = container.firstChild;

    expect(root).toHaveAttribute("aria-hidden", "true");
    expect(root.className).toContain("pointer-events-none");
    expect(root.className).toContain("z-0");

    // 1 vignette layer + 8 depth blobs
    const children = Array.from(root.children);
    expect(children).toHaveLength(9);

    const blobs = children.slice(1);
    blobs.forEach((blob) => {
      expect(blob.className).toMatch(/blob-wander-[a-f]/);
      expect(blob.style.background).toContain("radial-gradient");
      expect(blob.style.filter).toMatch(/blur\(\d+px\)/);
      expect(Number.parseFloat(blob.style.animationDuration)).toBeGreaterThan(0);
      expect(Number.parseFloat(blob.style.animationDelay)).toBeLessThanOrEqual(0);
    });
  });

  it("renders distinct glow counts for card, hero, page, header-band, and footer presets", () => {
    const expected = { hero: 3, card: 4, page: 6, "header-band": 7, footer: 3 };
    Object.entries(expected).forEach(([preset, count]) => {
      const { container } = render(<AmbientPurpleGlows preset={preset} />);
      expect(container.firstChild.children).toHaveLength(count);
    });
  });
});
