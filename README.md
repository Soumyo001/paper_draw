<div align="center">

<img src="docs/banner.jpg" alt="Pen & Paper: a pen holder and a sheet of paper on a wooden desk" />

# Pen & Paper

**A real desk in your browser. Pick up a pen and draw.**

Pens in a holder, a sheet of paper, an eraser in its tray, all in 3D.
Nothing to install, no account, and your drawings stay in your browser unless you send one.

[**Start drawing →**](https://paper-draw.vercel.app)

![Three.js](https://img.shields.io/badge/Three.js-r188-black?logo=threedotjs)
![GSAP](https://img.shields.io/badge/GSAP-3.15-0ae448?logo=gsap&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20modules-f7df1e?logo=javascript&logoColor=black)

</div>

<p align="center">
  <img src="docs/drawing.jpg" alt="A house, trees, a sun and waves drawn on the paper with four coloured pens" width="820" />
</p>

---

## Why Pen & Paper

Most drawing apps give you a flat canvas and a toolbar. This one gives you a desk. You take the red
pen out of the holder, draw with it, and put it back before you reach for the blue one. The pen leans
and wobbles as it moves, the light through the window changes with the time of day, and the paper has a grain.

## Features

- 🖊 **Real pens** — red, green, blue, black and one with secret ink, taken from the holder and put back by hand.
- ✒️ **Ink that follows your hand** — the pen is your cursor, curves come out smooth, and lines are thick
  when you move slowly and thin when you move quickly.
- 💧 **Wet ink** — fresh ink shines and takes about 20 seconds to dry. Put the pen back, then drag over
  the ink with your finger, or with the mouse button held down, to smudge it.
- 🔦 **Secret ink** — the white pen's ink disappears as it dries. Take the UV lamp from behind the paper
  and move it over the sheet to find it again. It never shows up in exports, flipbooks or replays.
- 🧽 **An eraser that fades** — rub slowly to clear the ink, or sweep quickly to soften it.
- 💾 **Autosave** — your layers are kept in this browser, so they're still there when you come back.
- ↩️ **Undo and redo** — every stroke, cleared layer and deleted layer, as far back as you like.
- 📄 **Layers** — keep several separate drawings and switch between them; add, rename, clear or delete them.
- 🎞 **Flipbook** — play your layers as pages, up to 24 a second. Onion skin shows the previous page
  faintly so you can trace it, and **Save flipbook** gives you a video to share.
- ⏪ **Replay** — watch the pens draw your layer again, stroke by stroke, swapping colours at the
  holder. Long drawings become a 15-second time-lapse, and **Save replay** films it as a video.
- 🗑 **Crumple and throw** — a deleted layer is crumpled up and tossed into the bin. Click the bin or
  **Undo delete** to take it out again; the last eight are kept.
- ✈️ **Paper planes** — send a drawing as a link. Its sheet folds into a plane and flies off, and whoever
  opens the link sees it land, unfold, and can replay how it was drawn. The drawing is inside the link,
  so nothing is stored anywhere.
- 🖼 **Export** — save a drawing on its paper as PNG or JPG, from 2048×1434 up to 8192×5736 pixels.
- 🎥 **Look around** — orbit, pan and zoom around the desk.
- 🌗 **A living desk** — the light follows your clock, from a pink morning to a golden evening. At night the
  desk lamp comes on, and you can switch it yourself at any time.
- 🔊 **Sounds** — the pen scratches, paper crumples, and the lamp clicks. All of it can be muted.
- 🏷 **Labels** — point at anything on the desk to see what it is.
- 📱 **Made for phones too** — the view fits your screen, pens are one tap away and panels tuck into
  tabs. One finger draws on the paper and turns the view on the desk, two fingers
  zoom and move around the sheet.
- ♿ **Reduced motion** — camera flights are skipped if your system asks for less animation.

> Drawings are saved in this browser on this device only. Clearing its data deletes them, and some browsers
> do that by themselves when you don't visit for a while. Export what matters.

<p align="center">
  <img src="docs/flipbook.jpg" alt="The flipbook bar, with the previous page showing faintly under the current one" width="720" />
</p>

<p align="center">
  <img src="docs/replay.jpg" alt="A replay in progress: the red pen starting its line by itself" width="720" />
</p>

<p align="center">
  <img src="docs/phone.jpg" alt="The phone layout: the whole desk, drawing zoomed in, and the layers panel" width="720" />
</p>

<p align="center">
  <img src="docs/wet-ink.jpg" alt="A wet, shiny red line, smudged downwards in two places" width="720" />
</p>

<p align="center">
  <img src="docs/bin.jpg" alt="A sheet being crumpled up, and lying in the bin as a ball" width="720" />
</p>

<p align="center">
  <img src="docs/secret-ink.jpg" alt="Seemingly empty paper, and secret ink glowing on it under the UV lamp" width="720" />
</p>

<p align="center">
  <img src="docs/living-desk.jpg" alt="The desk at noon, in the evening sun, and at night under the lamp" width="720" />
</p>

<p align="center">
  <img src="docs/paper-plane.jpg" alt="A drawing being folded, and flying off as a paper plane" width="720" />
</p>

## Controls

The start page lists the main ones; reopen it with **Menu** in the tools panel.

| Input | Action |
| --- | --- |
| Click a pen | Pick it up |
| Click the holder | Put the pen back |
| Click the eraser or its tray | Pick it up or put it back |
| Click the UV lamp or its tray | Pick it up or put it back |
| Left drag / one finger | Draw or erase |
| Rub fresh ink with no tool in hand | Smudge it |
| Right drag / one finger on the desk, or anywhere with no tool in hand | Orbit the camera |
| Middle drag / two fingers | Pan |
| Wheel / pinch | Zoom |
| Click the desk lamp | Switch it on or off |
| Click the bin | Take back the layer you deleted last |
| Ctrl+Z / ⌘Z | Undo |
| Ctrl+Shift+Z / ⇧⌘Z, or Ctrl+Y | Redo |
| Click a layer | Switch to it |
| Double-click a layer, or its pencil | Rename it (Enter saves, Escape cancels) |
| ← / → | Tilt the floating title |

## Roadmap

Everything on the first list has landed:

- [x] **Flipbook** — turn layers into pages, play them as an animation and save it as a video
- [x] **Drawing replay** — the pen redraws your picture stroke by stroke, ready to share as a video
- [x] **Wet ink** — fresh ink stays wet for a few seconds and smudges when rubbed
- [x] **Crumple and throw** — a deleted layer is crumpled into a bin; take it back out to undo
- [x] **Secret ink** — an invisible pen that only shows under a UV lamp
- [x] **Living desk** — light that follows the time of day, a lamp at night, and the scratch of the pen
- [x] **Paper plane** — fold a drawing into a plane and send it as a link that unfolds

## Development

Requires Node.js 20.19+ or 22.12+.

```bash
git clone https://github.com/Soumyo001/paper_draw.git
cd paper_draw
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Write the production site to `dist/` |
| `npm run preview` | Serve that build locally |

## How it works

Every layer is an ordinary 2D canvas. When you draw, the pointer is projected onto the sheet and the
pen stamps soft dabs of ink along its path. Once per frame, the parts of the sheet that
changed are combined with the paper photo and sent to the graphics card, instead of the whole drawing.
That keeps the pen on your cursor, however large the sheet is.

```
src/
  main.js       loads the assets and wires everything together
  assets.js     loads models, textures and the font
  stage.js      renderer, camera and orbit controls
  light.js      daylight by the clock, and the desk lamp
  desk.js       the wooden desk
  paper.js      the sheets, the drawing texture and image export
  tiles.js      which parts of the drawing changed
  layers.js     layer state
  history.js    undo and redo
  storage.js    saves the layers in the browser
  repaint.js    paints a layer again from its strokes
  surface.js    the canvases that are drawn on
  smooth.js     turns pointer positions into curves
  tools.js      pens, holder, eraser and its tray
  lamp.js       the UV lamp
  bin.js        the waste bin and its crumpled layers
  brush.js      ink and eraser strokes
  wet.js        which ink is still wet, its shine, and how it smudges
  drawing.js    pointer input
  flipbook.js   plays the layers as pages
  replay.js     lets the pens draw a layer again
  video.js      encodes videos, loaded on demand
  share.js      packs drawings into links and unpacks them
  plane.js      folds, flies and unfolds paper planes
  receive.js    lands the plane in the page's address
  menu.js       start page
  title.js      floating title
  ui.js         layers and tools panels
  hints.js      labels for the things on the desk
  sound.js      generated sounds
public/         models, textures and fonts
fix_pen.py      Blender script that normalises pen models
```

[`CLAUDE.md`](CLAUDE.md) covers the architecture, invariants and conventions in more depth.

## Credits

- Desk texture: [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) from Poly Haven (CC0)
- Title font: [Caveat](https://github.com/googlefonts/caveat) (SIL Open Font License)
- Built with [Three.js](https://threejs.org), [GSAP](https://gsap.com), [Mediabunny](https://mediabunny.dev) and [Vite](https://vite.dev)
