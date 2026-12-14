// Recolour a Tinker Trail SVG for a palette, for use in <img> or on a canvas,
// where CSS custom properties from the page do not reach the SVG.
// Inline SVGs need none of this: they follow tokens.css directly.
//
//   import { themeSvg } from './theme-svg.js';
//   const url = themeSvg(svgText, palettes.calm);   // palettes = palettes.json
//   img.src = url;
export function themeSvg(svgText, palette) {
  const values = { ...palette.colors, ...palette.opacity };
  const text = svgText.replace(/var\(--tt-([a-z0-9-]+),([^)]+)\)/g,
    (m, name, fallback) => (name in values ? values[name] : fallback));
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
}
