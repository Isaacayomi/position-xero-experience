# Position Xero — /experience rebuild (hiring test)

Scroll-driven recreation of positionxero.com/experience, built with original code
for a hiring test. Placeholder/generated visuals; no proprietary assets or
code reused. `noindex, nofollow` is set in metadata and response headers.

## Stack
- Next.js 15 / React 19 / TypeScript (static prerender)
- Three.js custom GLSL shaders: distressed XERO texture, mottled glass X with
  iridescent fresnel rim, warped blueprint cylinder, halftone-dot X morph,
  violet wireframe gallery dome
- GSAP ScrollTrigger pinned stage sequence + Lenis smooth scroll (velocity
  clamped into shaders), stage rail DEMAND → PROOF → POSITION ZERO →
  CALCULATOR → METHOD → SERVICES
- Curved arc gallery for the 7 projects, working revenue calculator
  (exact ranges/defaults), light/dark chapter inversion, reduced-motion
  support, DPR capped, rendering pauses off-screen
- Archivo / Inter / IBM Plex Mono via next/font
- Design tokens: bg #05070A, fg #F2F5F7, cyan #2EE6FF, orange #FF6A1F,
  deep teal #0E5C77

## Run
```bash
npm install
npm run dev     # http://localhost:3123
npm run build && npm start
```
