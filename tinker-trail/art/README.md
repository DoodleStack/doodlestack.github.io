# Tinker Trail art, first package

40 SVG files in one flat cartoon style: one outline weight (4 units, round joins), every colour taken from a named token. No text appears in any artwork, so the same files work in English, Norsk and Urdu.

Contact sheets in `preview/` show the whole set in each palette: `sheet-bright.png`, `sheet-calm.png`, `sheet-colorblind.png`, and `sheet-grey.png` (the colour-blind palette in greyscale, to check that shapes carry the meaning without colour).

## Files

| Folder | Files | Size (viewBox) |
|---|---|---|
| `guides/` | `guide-workshop-rivet.svg` (Rivet the robot, Machine Workshop), `guide-garden-pim.svg` (Pim the snail, Number Garden), `guide-tower-ollo.svg` (Ollo the owl, Puzzle Tower), `guide-explorer-tumi.svg` (Tumi the hedgehog, Explorer Camp) | 200 x 200 |
| `avatars/` | `avatar-01-fox` … `avatar-12-dog` (fox, bear, rabbit, cat, panda, frog, lion, mouse, penguin, elephant, chick, dog) | 200 x 200 |
| `gadgets/` | `gadget-ramp`, `gadget-spring`, `gadget-fan`, `gadget-ball`, `gadget-goal` (bucket with a face), `gadget-star` | 120 x 120 |
| `scenes/` | `scene-workshop-`, `scene-garden-`, `scene-tower-`, `scene-trail-map-`, `scene-camp-` each in `day` and `night` | 1280 x 720 |
| `frames/` | `sticker-frame`, `sticker-frame-gold`, `sticker-slot-empty`, `tool-card-workshop`, `tool-card-garden`, `tool-card-tower`, `tool-card-explorer`, `tool-card-back` | 160 x 160 stickers, 240 x 320 cards |
| `tokens/` | `tokens.css`, `palettes.json`, `theme-svg.js` | |
| `manifest.json` | every SVG path with a title | |
| `src/` | the Python generator (`python3 build.py <out>`), so art can be tweaked and rebuilt | |

Guide names are placeholders and easy to change. All characters are original.

## Colour and theming

Each SVG has a small `<style>` block with classes such as `.f-goal{fill:var(--tt-goal,#2FB36E)}`. The bright value is the fallback, so a file opened on its own looks right.

* Inline SVG in the page: load `tokens/tokens.css` and set `data-palette="bright" | "calm" | "colorblind"` on `<html>`. The art follows the palette live.
* `<img>` or canvas: CSS variables do not reach inside an image, so use `themeSvg(svgText, palettes[name])` from `tokens/theme-svg.js`, which swaps the token values in and returns a data URL.
* Token names match the spec's style (`goal`, `gadget-ramp`, `surface`, …). If the app's own token table uses other names, map them in `tokens.css`.

Palettes:

* **Bright**: the default.
* **Calm**: derived from bright with lower saturation and softer contrast; yellows stay pastel instead of going olive.
* **Colour-blind safe**: world and gadget colours from the Okabe-Ito set (workshop orange #E69F00, garden bluish green #009E73, tower blue #0072B2, explorer reddish purple #CC79A7, spring vermillion #D55E00, fan sky blue #56B4E9, ball reddish purple #CC79A7, star yellow #F0E442).

Night is a separate scene file, not a palette: night sky, a veil over the landscape (`night-veil`, `night-veil-opacity`), then moon, stars, lit windows, lamp light and fireflies on top. Night combines freely with any palette.

## Shape, not colour

* Gadgets have distinct outlines: triangle ramp, zigzag spring, round fan with blades and air lines, ball with seams, bucket with a face, five-point star.
* Worlds are marked by shape as well as colour. Each tool card has its own header edge (workshop: straight with rivets, garden: wavy, tower: crenellated, explorer: mountain zigzag) and its own emblem (gear, leaf, tower, compass).
* Guides have different silhouettes (boxy robot, round snail, tall owl, spiky hedgehog), and all 12 avatars are different animals.
* The empty sticker slot is dashed, the earned sticker is solid, and the gold sticker has a star badge.

## Sizes

* Characters and avatars: show at 100–200 px.
* Gadgets: show at 60–120 px.
* Scenes fill the 1280 x 720 stage. The middle of each scene is kept open and low in detail, because puzzles are played on top of it.

## Explorer Camp (added in the second batch)

Explorer Camp (maps and geography) uses the tokens `explorer` (teal in bright, reddish purple in colour-blind safe) and `explorer-light`, plus scene tokens `mountain`, `mountain-far`, `snow`, `pine` and `water`. The camp scene has a tent, campfire, lake, mountains and a signpost with arrows pointing different ways. At night the fire and the tent door glow. The trail map scene still shows only the first three stops; it can be redrawn with a fourth stop when the map layout is settled. The tool-card back also still shows three emblems.
