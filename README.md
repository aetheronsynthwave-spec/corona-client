# Corona Client — website

Promo site for **Corona**, a Minecraft 1.21.11 Fabric client for Crystal PvP & HvH.
Static site, served with GitHub Pages.

## Structure
- `index.html` — the page
- `style.css` — styling (aurora theme)
- `main.js` — nav + scroll reveals
- `assets/` — trailer, poster, stills, favicon

## Local preview
Open `index.html` in a browser, or run `python -m http.server` in this folder.

## Deploy
GitHub Pages is served from the `main` branch root. `.nojekyll` keeps Pages from
processing the files. Push to `main` and the site updates automatically.

## Tech
- **three.js** — custom GLSL plasma core, aurora backdrop shader, instanced orbiting
  shards, particle field and UnrealBloom post-processing (`js/hero.js`)
- **GSAP + ScrollTrigger** — intro timeline, scroll reveals, parallax, counters
- **Lenis** — smooth scrolling
- Interactive module explorer driven by `data/modules.json` (107 real modules)
- Respects `prefers-reduced-motion`; lighter scene on low-power devices
