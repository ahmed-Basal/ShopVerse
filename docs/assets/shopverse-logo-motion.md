# ShopVerse Logo Motion Specification

- **Master SVG:** `docs/assets/shopverse-logo.svg`
- **Canvas:** `460x110`, transparent background (high-contrast Light Editorial emerald palette legible on both GitHub Light and Dark themes).
- **Palette:**
  - Icon badge gradient: `#0F6B50` -> `#148060` (deep forest emerald) with `#FFFFFF` bag body, `#E6F2EE` handle, `#A7F3D0` smile accent.
  - Spark dot: `#34D399` (mint emerald).
  - Wordmark gradient: `#0F6B50` -> `#128362` -> `#10B981`; subtitle `#6E7781` (dual-theme slate).
- **Layers:**
  - `icon-badge`: gentle vertical float (`0px -> -3px -> 0px`), `2.0s` smooth sine loop (`32` frames at `16 fps`).
  - `spark`: subtle emerald pulse (`opacity 0.75 -> 1.00`, radius `5.0 -> 6.1`), synchronized loop.
  - `wordmark`: static crisp typographic lockup (`ShopVerse` + subtitle).
- **Reduced Motion:** `README.md` uses `<picture>` with `<source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/shopverse-logo-static.png" />` so users with reduced motion see the static first frame.
