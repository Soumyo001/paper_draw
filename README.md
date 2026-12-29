# paper_draw

Draw on a sheet of paper in 3D, with pens you pick up from a holder. Built with
[Three.js](https://threejs.org), [GSAP](https://gsap.com) and [Vite](https://vite.dev).

## Development

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

`npm run build` writes the production site to `dist/`, and `npm run preview` serves it.

## Controls

The start page lists these too; reopen it with **Menu** in the tools panel.

| Input | Action |
| --- | --- |
| Click a pen | Pick it up |
| Click the holder | Put the pen back |
| Click the eraser | Pick it up or put it back |
| Left drag / one finger | Draw or erase |
| Right drag / two fingers | Orbit the camera |
| Middle drag | Pan |
| Wheel / pinch | Zoom |
| Double-click a layer | Rename it |
| ← / → | Tilt the floating title |

## Code

| File | Purpose |
| --- | --- |
| `src/main.js` | Loads the assets and wires everything together |
| `src/stage.js` | Renderer, camera, lights, orbit controls, intro |
| `src/desk.js` | The wooden desk |
| `src/paper.js` | The sheets, the drawing texture and image export |
| `src/layers.js` | Layer state |
| `src/tools.js` | Pens, holder, eraser and its tray |
| `src/brush.js` | Ink and eraser strokes |
| `src/drawing.js` | Pointer input |
| `src/menu.js` | Start page |
| `src/title.js` | Floating title |
| `src/ui.js` | Layer and tools panels |
| `fix_pen.py` | Blender script that normalises pen models |

## Credits

Desk texture: [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) from Poly Haven (CC0).
