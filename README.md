<div align="center">

<img src="docs/banner.jpg" alt="Pen & Paper: pens in a holder and a sheet of paper on a wooden desk, in the evening sun" />

<br /><br />

**A real desk in your browser. Pick up a pen and draw.**

Ink that stays wet, a lamp that comes on at night, and drawings that fold into paper planes.<br />
Nothing to install, no account, and nothing leaves your browser unless you send it.

[![Start drawing](https://img.shields.io/badge/Start_drawing-paper--draw.vercel.app-c8102e?style=for-the-badge)](https://paper-draw.vercel.app/draw/)

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-23252b)](LICENSE)
![Three.js](https://img.shields.io/badge/Three.js-r188-23252b?logo=threedotjs)
![GSAP](https://img.shields.io/badge/GSAP-3.15-23252b?logo=gsap)
![Vite](https://img.shields.io/badge/Vite-8-23252b?logo=vite)

[Features](#features) · [Controls](#controls) · [Your drawings](#your-drawings) · [Development](#development) · [How it works](#how-it-works) · [Credits](#credits)

</div>

<p align="center">
  <img src="docs/drawing.jpg" alt="A house, trees, a sun and waves, drawn on the paper with four pens" width="880" />
</p>

Most drawing apps give you a flat canvas and a toolbar. This one gives you a desk. You take the red pen
out of the holder, draw with it, and swap it for the blue one. The light through the window changes with
the time of day, and the paper you throw away stays in the bin until you want it back.

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/wet-ink.jpg" alt="A wet, shiny red line, smudged downwards in two places" />
      <h3>💧 Wet ink</h3>
      Fresh ink shines and takes about 20 seconds to dry. Put the pen back and rub it to smudge it.
    </td>
    <td width="50%" valign="top">
      <img src="docs/secret-ink.jpg" alt="Secret ink glowing on the paper under the UV lamp" />
      <h3>🔦 Secret ink</h3>
      The white pen's ink disappears as it dries. Only the UV lamp brings it back.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/paper-plane.jpg" alt="A drawing being folded into a paper plane" />
      <h3>✈️ Paper planes</h3>
      Send a drawing as a link. It lands on someone else's desk, unfolds, and can be replayed. The drawing
      is stored encrypted, and only the link can open it.
    </td>
    <td valign="top">
      <img src="docs/living-desk.jpg" alt="The desk at noon, in the evening sun, and at night under the lamp" />
      <h3>🌗 A living desk</h3>
      Daylight follows your clock, from morning to a golden evening. At night, the desk lamp comes on.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/replay.jpg" alt="A replay in progress: the red pen drawing the sun by itself" />
      <h3>⏪ Replay</h3>
      Watch the pens draw your picture again, stroke by stroke, and save the performance as a video.
    </td>
    <td valign="top">
      <img src="docs/flipbook.jpg" alt="The flipbook bar, with the previous page showing faintly under the current one" />
      <h3>🎞 Flipbook</h3>
      Play your layers as pages, up to 24 a second. Onion skin helps you trace, and the result can be
      saved as a video.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/bin.jpg" alt="A sheet being crumpled up, next to the bin" />
      <h3>🗑 Crumple and throw</h3>
      Deleted layers are crumpled up and tossed into the bin. Click it to take the last one out again.
    </td>
    <td valign="top">
      <img src="docs/phone.jpg" alt="The phone layout: the whole desk, drawing zoomed in, and the layers panel" />
      <h3>📱 Made for phones too</h3>
      The view fits your screen, every tool is one tap away, and the panels tuck into tabs.
    </td>
  </tr>
</table>

**And the everyday things:**

- **Any colour you like.** Drip red, yellow, blue, black and water into the inkwell. They mix like real ink:
  yellow and blue give green. The last colours you used are kept.
- **Brush, marker and crayon.** They stand in the yellow cup, in six colours, and the pencil comes in these too. Paint
  shows its bristles and runs dry when you hurry, marker lets darker lines show through, and wax skips over the grain.
- **Rubbings.** Take one of 16 things from the drawer, such as a coin, a leaf or a butterfly, or a picture of
  your own (PNG, JPG, WebP or SVG). Slip it under the paper and shade over it with the pencil or a crayon: its pattern appears. Slow strokes of the pencil are fine lines, quick ones shade.
- **Scissors and glue.** Cut a piece out of a drawing, drag and turn it, and glue it down on the same sheet or another.
  It's real paper: it covers what is below. Glue copies onto several sheets to move a figure through a flipbook.
- **Photos as prints.** Click the photos on the chest, drop a picture onto the desk or paste one. It lies there as a print
  that you can move, turn, resize, glue down, draw on, or cut up with the scissors. To trace one, glue it onto a layer,
  switch on onion skin and draw on the layer after it. Photos stay in your browser unless you send a plane, and what
  else is in the file, such as where it was taken, is never kept.
- **Ruler and compass.** Click them to lay them on the paper, drag them where you need them, and draw along them with
  anything: pens, brush, crayon, even the eraser. The sheet is as large as A4, so they measure in real centimetres.
- **Letters with a wax seal.** Seal a drawing for a birthday: choose a day, the wax and a stamp, or the first letter of your
  name. Your friend gets the letter right away, and it waits on their desk with its seal until that day.
- **A pen that follows your hand.** It is your cursor, curves come out smooth, and slow strokes are thicker than quick ones.
- **Autosave**, so your drawings are still there when you come back.
- **Undo and redo** for strokes, cleared layers and deleted layers.
- **An eraser** that clears ink when you rub slowly and softens it when you sweep.
- **Export** as PNG or JPG, from 2048×1434 up to 8192×5736 pixels.
- **Sounds** of pen, paper and lamp, which can be muted.
- **Labels** for everything on the desk: just point at it.
- **Reduced motion** is respected if your system asks for it.

## Controls

| | Mouse | Touch |
| --- | --- | --- |
| Take or swap a tool | Click it | Tap its button at the bottom |
| Choose a colour for the pencil, brush, marker or crayon | Take it, then click a colour at the top | Take it, then tap a colour above the tools |
| Mix a colour | Click the bottles; the sponge empties the inkwell | Open the Ink tab |
| Make a rubbing | Click the chest, choose a thing, then click the paper; shade over it with the pencil or a crayon | The same, by tapping, or with the Drawer tab |
| Use the ruler or the compass | Click it; drag it, turn the ruler at an end, open the compass at its leg; start a stroke beside it to follow it | The same, or with its button at the bottom |
| Cut something out | Take the scissors and draw around it; drag the piece, turn it with the slider, and click the glue stick | The same, with the Scissors button and the panel that appears |
| Lay down a photo | Click the photos on the chest, drop a picture onto the desk, or paste it | Tap the photos, or the Photo button |
| Put it back | Click the holder, its tray or the cup; click the ruler or the compass itself | Tap its button again |
| Open a sealed letter | Click it, behind the ink bottles | Tap it, or its button under More |
| Draw, erase or shine the lamp | Drag on the paper | Drag on the paper |
| Smudge wet ink | Drag over it with no tool in hand | The same |
| Turn the view | Right-drag | Drag the desk, or anywhere with no tool in hand |
| Move around | Middle-drag | Drag with two fingers |
| Zoom | Wheel | Pinch |
| Switch the desk lamp, or take a layer out of the bin | Click it | Tap it |

| Key | Action |
| --- | --- |
| <kbd>Ctrl</kbd> <kbd>Z</kbd> or <kbd>⌘</kbd> <kbd>Z</kbd> | Undo |
| <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Z</kbd>, <kbd>⇧</kbd> <kbd>⌘</kbd> <kbd>Z</kbd> or <kbd>Ctrl</kbd> <kbd>Y</kbd> | Redo |
| <kbd>←</kbd> <kbd>→</kbd> | Tilt the floating title |

Double-click a layer, or click its pencil, to rename it.

## Your drawings

- **They are saved in this browser, on this device only.** Clearing the browser's data deletes them, and
  some browsers do that by themselves if you don't visit for a while. Export what matters.
- **They are only uploaded when you send a paper plane or a letter.** Your browser encrypts the drawing first. The key is
  after the `#` of the link, a part that browsers don't send to the server, so nobody else can look at it.
- **Replies find their way by themselves.** Someone who gets your plane can draw on it and send it back. It lands
  on your desk while it's open, or the next time you open it in the same browser, for up to 30 days and your last ten
  planes. An open desk looks out for replies often at first, and every few minutes after an hour; coming back to its
  window makes it look at once. There are
  no accounts: only the key in your link tells where its replies are, so everyone who has it can read them too.
- **A sealed letter really is closed.** The server knows when it may be opened and keeps the drawing back until then, so
  neither changing a computer's clock nor editing the link helps. It can't look inside either, as it never gets the key.
  A letter waits in the browser where its link was opened first; the link itself works everywhere, for good.
- **A link can't be taken back.** Anyone who has it can open the drawing, including any secret ink.
- **Planes that were sent are kept for good**, so their links keep working. If the store can't be reached, the
  whole drawing goes into the link instead. That makes it long, and the app tells you so. Letters can't be sent then.

## Development

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/Soumyo001/paper_draw.git
cd paper_draw
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` | Writes the production site to `dist/` |
| `npm run preview` | Serves that build locally |
| `npm test` | Runs the tests |
| `npm run coverage` | Runs them and shows how much of the code they cover |

The tests run in a real browser. Before the first time, download it with `npx playwright install chromium`.

**Paper planes need a store.** Without one, as on the development server, their links contain the whole
drawing, and letters can't be sent. On Vercel, create a **private** Blob store and connect it to the project; nothing else has to be set.

## How it works

Plain JavaScript modules, without a framework. The only thing on a server is a small function that stores
encrypted paper planes.

- **Drawing.** Every layer is a 2D canvas. The pointer is projected onto the sheet, its path is turned into
  a smooth curve, and the pen stamps soft dabs of ink along it.
- **Staying smooth.** Once per frame, only the parts of the sheet that changed are sent to the graphics
  card: well under 1 MB for a stroke, instead of 12 MB for the whole drawing.
- **Remembering.** Every stroke is recorded, and painting the same strokes always gives the same picture.
  Replay, undo, autosave and paper planes are all built on that.

<details>
<summary><b>Project structure</b></summary>

```
index.html      the landing page, at /
draw/index.html the app, at /draw/

src/landing/    the scripts and styling of the landing page
src/
  intro.html    title and tagline, the same on both pages
  shared.css    colours, fonts and the title's look, the same on both pages
  daylight.js   the light at every hour, and the light that was chosen
  pressure.js   how speed turns into thickness

  main.js       loads the assets and wires everything together
  assets.js     loads models, textures and the font

  drawing.js    pointer input
  smooth.js     turns pointer positions into curves
  brush.js      ink, eraser and smudges
  wet.js        which ink is still wet, its shine, and how it smudges

  layers.js     layer state
  surface.js    the canvases that are drawn on
  repaint.js    paints a layer again from its strokes
  history.js    undo and redo
  storage.js    saves the layers in the browser

  stage.js      renderer, camera and orbit controls
  mixture.js    what is in the inkwell, and the colour it gives
  shelf.js      the bottles of ink, the inkwell and the sponge
  relief.js     the things in the drawer, and how they feel through paper
  plates.js     people's own pictures, as plates that can be felt too
  pencil.js     graphite, and what it shows of the things under the paper
  things.js     the same things as objects in the scene
  drawer.js     the chest they are kept in
  light.js      daylight by the clock, and the desk lamp
  desk.js       the wooden desk
  paper.js      the sheets, the drawing texture and image export
  tiles.js      which parts of the drawing changed
  tools.js      pens, holder, eraser and trays
  lamp.js       the UV lamp
  bin.js        the waste bin and its crumpled layers
  title.js      the floating title

  flipbook.js   plays the layers as pages
  replay.js     lets the pens draw a layer again
  video.js      encodes videos, loaded on demand
  share.js      packs drawings into a few bytes and unpacks them
  post.js       sends paper planes off: encrypts, stores and fetches them
  plane.js      folds, flies and unfolds paper planes
  receive.js    lands the plane in the page's address, and replies
  letter.js     a sheet folded into a letter, and its seal of wax
  rack.js       seals letters, lets them wait on the desk, and breaks them open
  letters.js    keeps letters that came until they may be opened
  mailbox.js    remembers the planes that were sent, and looks for replies

  ui.js         the panels
  menu.js       the start page
  message.js    messages above the playback bar
  hints.js      labels for the things on the desk
  sound.js      generated sounds

public/         models, textures and fonts
api/planes.js   stores encrypted paper planes, as a Vercel Function
tests/          tests of single modules and of the whole app
fix_pen.py      Blender script that normalises pen models
make_paper.py   makes the picture of the paper
```

</details>

[`CLAUDE.md`](CLAUDE.md) covers the architecture, the rules that keep it working, and the conventions for
commits and pull requests. Please read it before you contribute.

## Credits

**3D models**, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). In the app they are resized,
and the pen gets new colours and materials.

- [Blue pen](https://sketchfab.com/3d-models/blue-pen-154d581896354a168182a4e353abe780) by [MarziaDiMassimo](https://sketchfab.com/MarziaDiMassimo)
- [pen holder](https://sketchfab.com/3d-models/pen-holder-06d79ffd2e254fff89a591d7a28666d5) by [li_osh](https://sketchfab.com/li_osh)
- [Eraser from Poly by Google](https://sketchfab.com/3d-models/eraser-from-poly-by-google-9af75e02408341be98f3c76bb0365cbe) by [IronEqual](https://sketchfab.com/ie-niels)

**Textures and fonts**

- The paper is generated by [`make_paper.py`](make_paper.py) and is part of this project
- [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) from Poly Haven (CC0)
- The photo that can be cut up on the landing page is a part of [Alps Field](https://polyhaven.com/a/alps_field) from Poly Haven (CC0)
- [Caveat](https://github.com/googlefonts/caveat) and [Inter](https://github.com/rsms/inter) (SIL Open Font License 1.1)
- Helvetiker, made from MgOpen Moderna by Magenta Ltd. Its licence is in the font file

**Built with** [Three.js](https://threejs.org), [GSAP](https://gsap.com), [Mediabunny](https://mediabunny.dev) and [Vite](https://vite.dev).

## Licence

The code is released under the [MIT Licence](LICENSE): use it, change it and share it, as long as you keep the
copyright notice. The models, textures, fonts and libraries above keep their own licences.
