import React, { useMemo } from "react";

const WANDER_CLASSES = [
  "blob-wander-a",
  "blob-wander-b",
  "blob-wander-c",
  "blob-wander-d",
  "blob-wander-e",
  "blob-wander-f"
];

/**
 * Volumetric purple radial gradients grouped by depth plane:
 * - deep: wide, moody indigo/violet backdrop washes that anchor spatial depth
 * - mid: luminous purple nebulae drifting through the mid-plane
 * - highlight: brighter lavender-violet accents giving closer parallax lift
 */
const DEPTH_PALETTES = {
  deep: [
    "radial-gradient(ellipse at center, rgba(91, 33, 182, 0.68) 0%, rgba(76, 29, 149, 0.36) 48%, transparent 76%)",
    "radial-gradient(ellipse at center, rgba(109, 40, 217, 0.62) 0%, rgba(59, 7, 100, 0.34) 50%, transparent 76%)",
    "radial-gradient(ellipse at center, rgba(88, 28, 135, 0.64) 0%, rgba(46, 16, 101, 0.35) 52%, transparent 78%)"
  ],
  mid: [
    "radial-gradient(ellipse at center, rgba(124, 58, 237, 0.62) 0%, rgba(109, 40, 217, 0.30) 46%, transparent 74%)",
    "radial-gradient(ellipse at center, rgba(139, 92, 246, 0.56) 0%, rgba(124, 58, 237, 0.28) 46%, transparent 74%)",
    "radial-gradient(ellipse at center, rgba(147, 51, 234, 0.52) 0%, rgba(107, 33, 168, 0.26) 48%, transparent 75%)"
  ],
  highlight: [
    "radial-gradient(ellipse at center, rgba(192, 132, 252, 0.44) 0%, rgba(147, 97, 219, 0.20) 44%, transparent 72%)",
    "radial-gradient(ellipse at center, rgba(167, 139, 250, 0.46) 0%, rgba(124, 58, 237, 0.20) 45%, transparent 72%)",
    "radial-gradient(ellipse at center, rgba(216, 180, 254, 0.36) 0%, rgba(139, 92, 246, 0.18) 46%, transparent 72%)"
  ]
};

const PRESET_ZONES = {
  hero: [
    { top: [-10, 14], left: [8, 34], w: [460, 620], h: [320, 430], blur: [70, 90], plane: "deep", dur: [11, 15] },
    { top: [18, 48], left: [50, 76], w: [420, 560], h: [310, 420], blur: [65, 82], plane: "mid", dur: [7.5, 10.5] },
    { top: [35, 70], left: [20, 48], w: [320, 440], h: [250, 340], blur: [55, 72], plane: "highlight", dur: [6, 8.5] }
  ],
  "tall-section": [
    { top: [-4, 10], left: [14, 44], w: [540, 720], h: [360, 490], blur: [78, 98], plane: "deep", dur: [11, 15] },
    { top: [4, 20], left: [56, 82], w: [450, 610], h: [340, 460], blur: [68, 88], plane: "mid", dur: [7.5, 10.5] },
    { top: [6, 24], left: [-4, 20], w: [360, 500], h: [290, 400], blur: [60, 78], plane: "highlight", dur: [6.5, 9] },
    { top: [28, 46], left: [28, 58], w: [560, 740], h: [380, 510], blur: [80, 100], plane: "deep", dur: [12, 17] },
    { top: [36, 58], left: [-2, 26], w: [440, 600], h: [340, 460], blur: [68, 88], plane: "mid", dur: [8, 11.5] },
    { top: [50, 70], left: [52, 80], w: [360, 490], h: [290, 400], blur: [60, 78], plane: "highlight", dur: [6.5, 9.5] },
    { top: [66, 86], left: [12, 40], w: [540, 720], h: [370, 490], blur: [78, 98], plane: "deep", dur: [12, 16] },
    { top: [74, 92], left: [50, 78], w: [440, 600], h: [340, 460], blur: [68, 86], plane: "mid", dur: [7.5, 11] }
  ],
  page: [
    { top: [-4, 12], left: [16, 46], w: [520, 690], h: [350, 470], blur: [75, 95], plane: "deep", dur: [11, 15] },
    { top: [14, 34], left: [56, 82], w: [440, 590], h: [340, 450], blur: [68, 86], plane: "mid", dur: [7.5, 10.5] },
    { top: [8, 28], left: [-4, 18], w: [350, 480], h: [280, 380], blur: [58, 76], plane: "highlight", dur: [6.5, 9] },
    { top: [46, 68], left: [20, 52], w: [540, 700], h: [360, 480], blur: [78, 96], plane: "deep", dur: [12, 16] },
    { top: [58, 82], left: [-2, 28], w: [420, 570], h: [330, 440], blur: [68, 86], plane: "mid", dur: [8, 11] },
    { top: [66, 88], left: [52, 78], w: [340, 470], h: [280, 380], blur: [58, 76], plane: "highlight", dur: [6.5, 9.5] }
  ],
  card: [
    { top: [-20, 18], left: [-10, 24], w: [320, 440], h: [240, 340], blur: [60, 78], plane: "deep", dur: [9.5, 13.5] },
    { top: [20, 66], left: [44, 78], w: [290, 410], h: [230, 320], blur: [55, 72], plane: "mid", dur: [7, 10] },
    { top: [-12, 36], left: [46, 76], w: [240, 340], h: [190, 270], blur: [50, 66], plane: "highlight", dur: [6, 8.5] },
    { top: [36, 78], left: [6, 40], w: [280, 390], h: [220, 300], blur: [55, 72], plane: "mid", dur: [7.5, 11] }
  ],
  "header-band": [
    { top: [-15, 22], left: [-4, 14], w: [260, 360], h: [210, 290], blur: [55, 72], plane: "mid", dur: [6.5, 9.5] },
    { top: [35, 72], left: [12, 32], w: [210, 300], h: [170, 250], blur: [48, 65], plane: "highlight", dur: [5.5, 8] },
    { top: [-12, 24], left: [32, 54], w: [310, 420], h: [230, 320], blur: [65, 84], plane: "deep", dur: [9, 13] },
    { top: [38, 76], left: [36, 58], w: [240, 340], h: [190, 270], blur: [52, 70], plane: "mid", dur: [6.5, 9.5] },
    { top: [0, 36], left: [58, 76], w: [200, 290], h: [170, 240], blur: [48, 64], plane: "highlight", dur: [5.5, 8.5] },
    { top: [32, 74], left: [74, 92], w: [260, 370], h: [200, 280], blur: [56, 74], plane: "mid", dur: [7, 10] },
    { top: [-14, 22], left: [78, 96], w: [290, 390], h: [220, 300], blur: [62, 80], plane: "deep", dur: [8.5, 12] }
  ],
  footer: [
    { top: [-20, 18], left: [6, 32], w: [430, 560], h: [260, 350], blur: [70, 88], plane: "deep", dur: [10, 14] },
    { top: [-8, 36], left: [48, 76], w: [370, 500], h: [240, 320], blur: [62, 80], plane: "mid", dur: [7.5, 11] },
    { top: [8, 46], left: [24, 54], w: [280, 390], h: [190, 270], blur: [55, 72], plane: "highlight", dur: [6.5, 9.5] }
  ]
};

function randBetween(min, max) {
  return min + Math.random() * (max - min);
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * Generates an organic, randomly staggered set of layered purple radial glows
 * with independent animations and depth planes so dark sections never look flat.
 */
export default function AmbientPurpleGlows({ preset = "page", className = "", showVignette = false }) {
  const blobs = useMemo(() => {
    const zones = PRESET_ZONES[preset] || PRESET_ZONES.page;
    return zones.map((zone, idx) => {
      const palette = DEPTH_PALETTES[zone.plane] || DEPTH_PALETTES.mid;
      const duration = randBetween(zone.dur[0], zone.dur[1]);
      const delay = -randBetween(0, duration);
      const wanderClass = WANDER_CLASSES[(idx + Math.floor(Math.random() * WANDER_CLASSES.length)) % WANDER_CLASSES.length];
      const blurPx = Math.round(randBetween(zone.blur[0], zone.blur[1]));
      const widthPx = Math.round(randBetween(zone.w[0], zone.w[1]));
      const heightPx = Math.round(randBetween(zone.h[0], zone.h[1]));
      const topPct = randBetween(zone.top[0], zone.top[1]).toFixed(1);
      const leftPct = randBetween(zone.left[0], zone.left[1]).toFixed(1);

      return {
        id: `${preset}-${idx}`,
        wanderClass,
        style: {
          top: `${topPct}%`,
          left: `${leftPct}%`,
          width: `${widthPx}px`,
          height: `${heightPx}px`,
          background: pickRandom(palette),
          filter: `blur(${blurPx}px)`,
          animationDuration: `${duration.toFixed(2)}s`,
          animationDelay: `${delay.toFixed(2)}s`,
          animationDirection: Math.random() > 0.45 ? "alternate" : "alternate-reverse"
        }
      };
    });
  }, [preset]);

  return (
    <div aria-hidden="true" className={`absolute inset-0 overflow-hidden pointer-events-none z-0 ${className}`}>
      {showVignette && (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 50% at 50% 25%, rgba(109, 40, 217, 0.14) 0%, transparent 70%), radial-gradient(ellipse 75% 45% at 50% 75%, rgba(91, 33, 182, 0.16) 0%, transparent 72%)"
          }}
        />
      )}
      {blobs.map((blob) => (
        <div
          key={blob.id}
          className={`absolute rounded-full ${blob.wanderClass}`}
          style={blob.style}
        />
      ))}
    </div>
  );
}
