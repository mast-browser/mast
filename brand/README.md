# Mast brand

<img src="lockup/lockup.svg" width="240" alt="Mast">

Every file here is written by [`browser/tools/brand.mjs`](../browser/tools/brand.mjs), which also
draws the browser's own icons. To change the logo, change the script and run it again
(`node browser/tools/brand.mjs`, needs `rsvg-convert`); never edit these files by hand.

## The files

| Folder | What | Use it for |
|---|---|---|
| `icon/` | White sails on a black tile (`icon.svg`), or black on white (`icon-light.svg`). PNGs from 16 to 1024 px in `png/`. | App icons, favicons, store listings |
| `mark/` | The sails alone: black, white, and an outline. PNGs at 256, 512 and 1024 px in `png/`. | Anywhere the name is already written nearby |
| `lockup/` | Sails and the word "Mast", black or white. PNGs 200, 400 and 800 px tall in `png/`. | Headers, slides, articles |
| `social/` | `avatar` (512 px square, for profile pictures) and `preview` (1280 × 640, the repo's social preview on GitHub). | Profiles and link previews |

SVG is the source; use it wherever it's accepted.

## The rules

- **Black and white only.** The logo is one flat colour: white on dark, black on light. No
  gradients, shadows or outlines (the outline mark is for line-art settings only).
- **Ember (#ff8f63) is never in the logo.** In Mast, Ember means "blocked".
- **Don't redraw it.** Don't stretch, rotate, recolour or re-set the word in another font.
  The "t" is drawn for the logo, so typing "Mast" in a font isn't the wordmark.
- **Give it room.** Leave clear space around it at least as wide as the jib (the smaller sail).

## The system

Two sails on a 240 grid; the gap between them is the mast. The mainsail is 3 × 6.5 units and
the jib the same shape at 10/13 of its size. The wordmark is drawn from Host Grotesk SemiBold
(OFL) and kept as outlines. The full construction is at the top of `brand.mjs`.
