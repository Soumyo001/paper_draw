# Pen & Paper — AI working guide

A 3D desk in the browser: pick up a pen, draw on a sheet of paper, export the result.
Vanilla JavaScript + Three.js + GSAP, built with Vite. No framework. The only backend is `api/planes.js`.
User docs: `README.md`. Live at https://paper-draw.vercel.app (Vercel deploys `main`).

There are two pages: the landing page at `/` (`index.html`, `src/landing/`) and the app at `/draw/`
(`draw/index.html`, everything else in `src/`). Below, "the app" is the second one.

## Architecture

**What both pages share** exists once, so they can't drift apart:

- `intro.html` is the title and tagline, put into both pages at `<!-- intro -->` by `vite.config.js`.
- `preview.html` is what messengers show for a link, put in at `<!-- preview -->`. Its picture is `public/preview.jpg`,
  a screenshot of the landing page's desk without its buttons, 1200 by 630 pixels.
- `icon.html` has the links to the icon of the tab, `public/icon.svg`, put in at `<!-- icon -->`. `icon.png` is a picture of it.
- `rescue.html` is a script, put in at `<!-- rescue -->`, that loads the page's own files again if they fail.
- `shared.css` has the colours, fonts, the title's look and the Start button.
- `daylight.js` has the light at every hour. It also keeps the light that was chosen on either page in
  `sessionStorage`, so the desk looks the same on both, until the tab is closed.
- `pressure.js` turns speed into the thickness of a line.

**The landing page** in `src/landing/`: `main.js` wires it up, `ink.js` draws strokes, `pictures.js` holds the
drawings, `sheet.js` is the live sheet on the photo of the desk (`perspective.js` lays it there), `hours.js`
fades the photos through the day, `torch.js` is the UV lamp and `book.js` the flipbook.
`tray.js` is the choice of tools and colours, and `pile.js` the boat with a sheet for each kind of tool.
`mixing.js`, `rubbing.js` and `cutting.js` let visitors try these with the app's own code: `mixture.js`, `paint.js`, `pencil.js`,
`relief.js` and `scrap.js` must work without Three.js for that. The inkwell is the same as the app's, kept in `localStorage`.

**The app:** `src/main.js` loads the assets, creates one object per concern and wires them together.
Modules don't reach for each other through globals; what they need is passed in.

- **State** — `layers.js`: `LayerStack`, an `EventTarget` that owns the layers and the active one.
  It knows nothing about Three.js or the panels.
- **Memory** — `history.js` undoes and redoes, `storage.js` saves the layers in IndexedDB, and `repaint.js`
  paints a layer again from its strokes, which both of them rely on.
- **Ink** — `brush.js`: stamps ink, erases or smudges on a layer's 2D canvas. No state, no scene access.
  `surface.js` creates those canvases, in main memory on purpose; `smooth.js` turns pointer positions
  into curves. `wet.js`: which ink in `layer.wet` is still wet, its shine, and how strongly a finger smudges it.
- **Mixed ink** — `mixture.js` knows what is in the inkwell and calculates its colour, without the scene.
  `shelf.js` has the bottles, the inkwell and the sponge. The mixing pen in `tools.js` stands in the inkwell.
- **Rubbings** — `relief.js` draws the things that can lie under the paper as heights, `pencil.js` paints graphite
  where they push the paper up, and `things.js` makes objects of them. In hand, they are tools like the others.
  `drawer.js` is the chest they are kept in; its panel is in `ui.js`. `plates.js` turns people's own pictures into
  plates: small grids of heights, named after a hash of their contents. A picture with a plain border is a drawing,
  any other a photo, whose contrast is evened out so its details survive the few shades of graphite.
- **Art supplies** — `paint.js` paints with brush, marker, crayon and coloured pencil, pixel by pixel and without Three.js.
  `supplies.js` has their models and the cup; `ArtSupply` in `tools.js` holds them, each with a colour of `PALETTE`.
- **Ruler and compass** — `instruments.js` lays them on the paper and lets them be dragged; `ruler.js` and `compass.js` are
  one each. They aren't tools: `drawing.js` asks `guideAt` at the start of a stroke, and then every point of it goes
  through the `guide`. The drawing only gets the marks, so it knows nothing of them.
- **Scissors and glue** — `scrap.js` cuts pieces out and paints them, without Three.js: a cut and a glued piece are strokes of
  a single mark (`cut:…`, `scrap:…`), and what is on a piece is a JPEG. `loose.js` is the piece that lies loose on the
  paper, and `scissors.js` has the scissors, a tool, and the glue stick, which only a replay moves.
- **Photos** — `print.js` prints a picture on paper with a white border, which makes it a piece like those from the
  scissors, so everything that works with these works with photos. `photos.js` has the prints on the chest, and takes
  files that are chosen, dropped or pasted. `loose.js` keeps the photo itself for as long as its size can be changed.
- **Scene** — `stage.js` (renderer, camera, orbit controls), `light.js` (daylight and desk lamp), `desk.js`, `paper.js`,
  `tools.js` (pens, holder, eraser, trays), `lamp.js` (UV lamp), `bin.js` (deleted layers as crumpled sheets), `title.js`.
- **Input** — `drawing.js`: turns pointer events into tool changes and strokes.
- **Sharing** — `share.js` packs a layer's strokes into bytes and back, `post.js` encrypts and stores them and
  makes the link, `plane.js` animates the plane, and `receive.js` lands one from the page's address. `mailbox.js`
  remembers in `localStorage` which planes were sent, and finds replies to them.
- **Letters** are planes that stay closed until a time. `letter.js` is the folded sheet with its seal, `rack.js` seals them,
  keeps those that wait behind the ink and breaks them open, and `letters.js` decides when. The dialog is in `ui.js`.
- **Server** — `api/planes.js`, a Vercel Function, keeps encrypted drawings in a private Vercel Blob store.
  Vercel provides its credentials. The development server has no `api/`, so links are long there.
- **Playback** — `flipbook.js` steps through the layers from the render loop. `replay.js` plans a
  timeline from a layer's strokes, moves the tools and paints on its own canvas. `video.js` encodes
  frames with Mediabunny and is imported on demand, so keep it out of the main bundle.
- **Versions** — `update.js` lets a tab catch up with a newer version, by loading the page again, but only when it needs one.
- **Trouble** — `trouble.js` says why the desk can't be shown: no 3D graphics, a file that is missing, or something else.
- **Interface** — `ui.js` (layers and tools panels), `menu.js` (start page), `message.js` (`say`), `hints.js` (labels and
  one-time messages), `sound.js` (generated sounds). Markup lives in
  `draw/index.html` and styling in `style.css`; don't build static markup or inline styles in JS.

**How a stroke flows:** pointer event → `drawing.js` raycasts the paper to a UV → the tool in hand
(`Pen`, `Eraser`, `Lamp`, or `Finger` with empty hands, same interface: `pickUp`, `putBack`, `press`,
`move`, `hover`, `release`), which
returns its speed → a mark is recorded in `layer.strokes` and painted by `paintMark` in `brush.js` → `layers.markPainted()` → `Paper.update()` composites and uploads the
texture on the next frame.

**The one rule for speed:** pointer events may fire far more often than frames. They paint small
dabs on a canvas and mark it dirty; compositing and GPU uploads happen at most once per frame, in
`Paper.update()`, and only for the tiles that changed (`tiles.js`). A full upload is 12 MB, a stroke
needs well under 1 MB. Never create textures, materials or geometries while drawing.

## Commands

- `npm install` — needs Node.js 22.12+
- `npm run dev` — dev server
- `npm run build` — production build into `dist/`
- `npm run preview` — serve that build
- `npm test` — run all tests once; `npm run test:watch` reruns them while you work
- `npm run coverage` — the same with a coverage report, which fails below 100%

## Testing

Vitest runs the tests in a real Chromium, as canvas, WebGL, sound and storage can't be faked in a useful way.
`npx playwright install chromium` downloads it once.
GitHub builds the app and runs all tests on every pull request (`.github/workflows/tests.yml`): three machines share them,
and the job `tests`, which the rules for `main` ask for, puts their results and coverage together.

- `tests/unit/` tests modules on their own; `helpers.js` draws strokes and compares pixels.
- `tests/api/` tests the server's part in Node.js. In the browser, `fakeStore` from `helpers.js` stands in for it.
- `tests/landing/` does the same for the landing page, through `openPage`.
- `tests/app/` starts the whole app through `startApp` in `start.js`, once per file, and sends it pointer
  and keyboard events. `app` holds the objects that `main.js` creates, by the name of their class.
- **Coverage stays at 100%**, but it only shows that code ran. Test what the user would notice, and check
  that the test fails without the change. Don't exclude code from coverage to get there.
- **Every bug fix comes with a test** that fails without it.
- `OLD_LINK` in `share.test.js` and `OLD_DRAWING` in `post.test.js` are what someone could have or what could be
  stored. Never replace them, only add others.
- Wait with `waitFor` from `helpers.js`, which is patient: without a graphics card, a frame can take a second,
  and GitHub's machines are slow. Wait for something that stays, not for a state between two frames, which may never be seen.
- **One thing per test, and `startApp` in `beforeAll`.** A test has 60 seconds, which a long one can use up on GitHub.
- The tests can't tell whether something looks good. For visual changes, look at the real app too, and say
  in the pull request what was checked and what wasn't.

To drive the app from a script of your own:

- Headless Chromium needs `--use-gl=swiftshader --enable-unsafe-swiftshader`. Software rendering is
  slow: use a small viewport, and `reducedMotion: 'reduce'` to skip the camera flights.
- Wait for `#curtain.open` before interacting; the scene is ready then.

## Invariants (don't break these)

- **Any change to a layer's canvas must be followed by `layers.markPainted()`**, or it won't show. Pass
  the mark while drawing, so only the tiles around it are redrawn.
- **The tip of a tool in use is exactly under the pointer.** Smooth its lean if you like, never its position.
  Only a stroke along the ruler or the compass is led away from it.
  Over the paper it replaces the mouse cursor, which would always be a frame or more ahead of the scene.
- **Shadows are only redrawn after `stage.castShadows()`.** Call it when something that casts one moves.
- **Drawings are 2048×1434**, the sheet's 10:7 proportions (`RESOLUTION` in `paper.js`). A square
  canvas would stretch the ink. Brush sizes are given for a 1024px wide drawing and scaled.
- **Fade ink to the transparent version of its own colour**, never to transparent black, which turns
  slow strokes nearly black.
- **The left button and a finger on the paper belong to drawing.** The right button orbits, two
  fingers zoom and pan (`mouseButtons` and `touches` in `stage.js`). A finger orbits when it starts beside
  the paper, or when there is no tool in hand and no wet ink to smudge (`turnWithOneFinger`). A finger's first moves are held
  back briefly in `drawing.js`, so a pinch leaves no ink; they must still be drawn if it was a flick.
- **Everything clickable on the desk has a label**: add it to `things` for `hints.js`.
- **Small screens** (the `max-width: 700px` / `max-height: 480px` query in `style.css`) hide panels behind
  `#tabs` and show `#tool-buttons`. Give every new panel a tab, and check 390×700 and 740×340.
- **The opening view must show the whole sheet and the holder.** Narrow screens get a computed pose
  (`narrowPose` in `stage.js`).
- **Heights:** the page lies at y = 0, the desk at `DESK_Y`. The eraser model's origin is not at its
  underside; use `ERASER_BASE`.
- **Links people have shared must keep working.** Never change what version 1 of the format in `share.js`
  means, nor version 2 in `post.js`, which is the same, encrypted: only add to the end of `TOOLS`, and use a
  new version number for anything else. A new tool that
  paints must be added to `TOOLS`. `mixed` is followed by its colour; the drops aren't shared.
  `paint` is followed by one of `KINDS` in `paint.js` (only add to its end), its colour and the things under the paper.
  `cut` is followed by its corners, `scrap` by the number of the piece, its middle and its angle.
- **A stroke's `tool` is what `paintMark` takes**: `eraser`, `finger`, `secret`, the name of a pen's colour, or
  `#rrggbb` for mixed ink, or `graphite:coin,612,500;…` with the things under the paper and their middle in pixels,
  or `brush#2f6bff` for art supplies (`paintInk`), of which crayon and pencil can be followed by things in the same way. The colour is stored, never the drops, so changing how inks mix can't change a drawing.
- **Never change a thing in `relief.js`, or how graphite works in `pencil.js`**: drawings only remember which
  thing lay where, so old rubbings would change. Add another thing to the end of `THINGS` instead. The same goes
  for how `relief.js` feels plates. How `carve` makes them may change, as finished plates are saved.
- **`pencil` is what `graphite` was called before it showed on marker, paint and glued paper.** Old drawings have it, so both stay.
- **Pieces are like plates**: a drawing carries the ones it needs, in the database (`scraps`) and in links (a sixth block), and
  they must be known (`rememberScrap`, `addScrap`) before it's painted. `usesSecret` tells which strokes need `addSecret`.
  Never change how `paintScrap` paints, nor decode a stranger's picture before `sizeOfJpeg` has checked its size.
- **Never keep or send a photo's own file.** It can say where it was taken. Only what was printed anew leaves `printPhoto`.
- **A loose piece must never get lost.** It isn't in `layer.strokes`, but `layers.loose` is what gluing it down would paint, and
  is saved with the active layer. Whatever shows or sends the drawing glues it down first (`setupUI`).
- **Never change what the tools in `paint.js` leave behind**, for the same reason: not the grain, the bristles or a radius.
- **A brush needs the mark before**, to turn a corner. Whatever calls `paintMark` passes it, as a drawing would
  otherwise look different after an undo, a replay or a reload.
- **A drawing carries the plates it was drawn over**, in the database and in links (numbers from 1000 on, in a fifth
  block). It must never depend on what is in the drawer. Plates must be known (`rememberPlate`, `addPlate`)
  before a layer that needs them is painted.
- **Inks mix by absorbing light** (`colorOf`), as on paper. Don't average colours: yellow and blue would give grey.
- **Links from before the app moved to `/draw/`** point to `/#plane=…`. The script in the head of the landing page
  passes them on; never remove it, nor use `#plane=` there for anything else.
- **`/draw/#desk` opens the desk without the menu.** The landing page links there, as it is the menu already.
- **The landing page must stay light.** Never import Three.js there, not even through a module of the app. What is
  further down is only drawn when someone comes near (`whenNear` in `ink.js`).
- **Links are untrusted.** `unpack` checks and limits everything; show the name in them as text only.
- **The server never sees a drawing.** It gets encrypted bytes; the key (or in version 1 links, the whole
  drawing) stays behind the `#`, which browsers don't send. Never put it into a request or a log.
- **Stored drawings are never deleted or changed.** They're cached forever, and links must keep working. Anyone
  can store anything, so `api/planes.js` must limit the size and never let a browser show it as a page.
- **Replies are found through the key of the plane they answer** (`addressOfReply` in `post.js`). Never change how, or
  replies that are on their way get lost. They are version 3, which starts with a random `iv`, as several people can
  reply with the same key. `layer.origin` is the key a reply needs. The store refuses to replace anything.
- **The server decides when a letter opens**, never the visitor's clock. Letters are version 4, `plane=4.<id>.<time>.<wax>-<stamp>.<key>`.
  The time is in the link and a part of the path in the store (`letters/<time>/<id>`), so `api/planes.js` can refuse without
  asking the store, and another time finds nothing. Refusals must never be cached. Nothing about a closed letter's contents
  may be shown, as nothing is known. Names of waxes and stamps in `letter.js` are in links, so they stay.
- **A letter that waits costs no requests.** An open desk only looks at its clock. Replies to one are looked for from when it opens.
- **Tabs of one browser share the list of sent planes**, but each is a desk of its own. `mailbox.js` tells them apart
  with Web Locks, so a tab never lands what it sent itself or what is meant for another one.
- **What arrives while someone draws is painted with `repaintInBackground`**, a few milliseconds per frame. Only the
  loading screen may use `repaintGently`, which is faster but lets frames wait.
- **Asking for replies costs requests to the store**, and Vercel's free plan has 10,000 of them a month; beyond that the
  store is off for 30 days. An open desk asks every 15 seconds at first, but `mailbox.js` lets it wait for a tenth of a
  plane's age, which makes less than 50 requests in the first hour. Never ask at a steady pace.
- **A reply can arrive at any time**, so `receive.js` waits until nobody has touched the paper for a moment.
- **Nobody should have to reload the page**, but it only reloads itself when something needs a newer version. A plane or reply that can't be read may come from a newer version, so
  `catchUp` gets that before anything is called damaged, and a reply doesn't count as landed. It never reloads a desk
  that isn't saved here.
- **Sharing works without the store**, with long version 1 links. Only letters can't, as such a link couldn't be closed.
- **There is one light source.** The sun and the desk lamp are the same spotlight, moved. A second one
  costs every pixel more and needs its own shadow map.
- **The backdrop can be dark.** Text on it must follow `.dark` in `shared.css`; panels stay light. The page
  opts out of automatic dark modes, which would recolour the panels but not the scene.
- **Colour:** textures holding colours need `colorSpace = SRGBColorSpace`; normal and roughness maps
  must not have it.
- **At least one layer always exists**, and `layers.active` is always one of them.
- **Everything painted on a layer must also be recorded in `layer.strokes`**, and `paintMark` must stay
  deterministic (no randomness, no clock). Otherwise a replay ends in a different drawing.
- **Whatever changes a layer must be undoable and be saved.** Painting goes through `history.beginStroke`,
  `beforeMark` and `endStroke`; other changes need an entry of their own in `history.js`. `storage.js`
  notices changes through the events of `LayerStack`, so dispatch one.
- **Finished strokes never change.** `history.js` and `storage.js` both count on it.
- **A save must not wait for anything** before its transaction is committed, or closing the page loses it.
- **Saved drawings must stay readable.** Raise the version in `storage.js` and convert old data when its
  format changes.
- **Drying depends on the clock, painting must not.** `wet.js` turns wetness into a `strength` that is
  stored in the smudge's mark; the shine is drawn on the paper only, never on the layer.
- **Secret ink stays secret.** It lives on `layer.secret`, a separate surface that is created on first use.
  Never draw it into the layer, an export, a flipbook or a replay. The paper's shader shows it where the
  lamp shines, and it's only uploaded while the lamp is on. Erasing and smudging affect both surfaces.
- **A finger must feel its whole path.** Fast mice report points far apart, so `drawing.js` splits a
  finger's path into short steps before asking `wet.js`. Otherwise quick sweeps jump over lines.
- **Smudges are mixed in floating point** (`smudgeLine`). Repeated canvas drawing rounds every time and
  turns ink black.
- **Deleted layers live on in the bin** with their canvas (12 MB each), so its `CAPACITY` is limited.
  `LayerStack` only announces the removal; the bin gives the layer back through `restore`.
- **A replay never touches the layer.** Any change to the layers stops it.
- **`layer.hasInk`** follows from the strokes and decides which layers count as flipbook pages.
- **The layers panel must not cover the pen holder** in the opening view. That's why it is compact
  and scrolls after five rows.
- **Load files from `public/` through `import.meta.env.BASE_URL`** (see `assets.js`), so the app also
  works under a sub-path.

## Conventions

- **Simplicity first.** The least code that solves the problem, matching the existing style.
- ES modules, private `#fields`, comments that explain why rather than what.
- Tween with `overwrite: true` (the `glide` helper in `tools.js`), so a new move replaces the old one.
- Respect `prefers-reduced-motion` for camera flights and page animations.
- Keep new assets small and record their source and licence in the README credits.
- New features are built one at a time, each in its own pull request.
- The code is MIT licensed. Don't add anything under the GPL: GSAP's licence doesn't go together with it.
  Models under CC BY must be credited in the README, with their author, source and licence.

## Commits and pull requests

- One commit per logical change.
- Name commits and pull requests after what they actually change. Avoid vague titles such as
  "Modernize the app" or "Update files".
- In the commit body, say why the change was needed and list what was done.
- In the pull request description, give a short summary, then what was added, modified, fixed and
  removed, and how it was tested, including what wasn't.
- Update `README.md` and this file when a change makes them wrong.

## Pitfalls

- **Three.js has moved on from many tutorials.** In the installed version `TextGeometry` takes
  `depth`, not `height`, and `PCFSoftShadowMap` is gone. Check `node_modules/three` when unsure.
- **Pens stand behind the holder's wire mesh**, so a raycast hits the holder first.
  `Toolbox.handleClick` looks past it when no tool is in hand.
- **`OrbitControls` damps per call of `update`**, and calls it for every pointer event too. `stage.js` sets
  `dampingFactor` from the time between frames, and to 0 in between, so the camera is as fast on every screen.
- **`OrbitControls` rewrites the camera's rotation every frame.** Move `controls.target`, never
  `camera.rotation`.
- **The photos in `public/landing/` all have one camera**, which `CORNERS` in `sheet.js` depends on. To add things to
  them, render these with it on a transparent background: focal length 1806.8 px, looking down by 0.526, at
  (-1.2, 9.607, 14.611), with the middle of the view at (1164, 647.3) of 2000 by 1250 pixels.
- `fix_pen.py` is a one-off Blender script, and `make_paper.py` generates `public/paper.jpg`. Neither is part
  of the build. Change the paper through the script, not by hand.
