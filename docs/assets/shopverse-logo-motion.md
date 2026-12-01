# ShopVerse Logo Motion Specification

- **Master SVG:** `docs/assets/shopverse-logo.svg`
- **Canvas:** `460x110`, transparent background.
- **Layers:**
  - `icon-badge` (`bag-group`): gentle vertical float (`0px -> -3px -> 0px`, `scale(1) -> scale(1.02) -> scale(1)`), `3.2s ease-in-out infinite`.
  - `spark` (`spark-dot`): subtle cyan pulse (`opacity 0.75 -> 1`, `scale 1 -> 1.22`), `2.4s ease-in-out infinite`.
  - `wordmark`: static crisp typographic lockup (`ShopVerse` + subtitle).
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` disables all animations cleanly.
