import { loadAssets } from './assets.js';
import { Bin } from './bin.js';
import { Compass } from './compass.js';
import { createDesk } from './desk.js';
import { Drawer } from './drawer.js';
import { enableDrawing } from './drawing.js';
import { Flipbook } from './flipbook.js';
import { setupHints } from './hints.js';
import { History } from './history.js';
import { Instruments } from './instruments.js';
import { LayerStack } from './layers.js';
import { describeLetter } from './letters.js';
import { Light } from './light.js';
import { LoosePiece } from './loose.js';
import { say } from './message.js';
import { Mixture } from './mixture.js';
import { Paper, RESOLUTION } from './paper.js';
import { Collection } from './plates.js';
import { setupMenu } from './menu.js';
import { Replay } from './replay.js';
import { Sound } from './sound.js';
import { enablePhotos, Photos } from './photos.js';
import { PaperPlane } from './plane.js';
import { Rack } from './rack.js';
import { receivePlane } from './receive.js';
import { Ruler } from './ruler.js';
import { Shelf } from './shelf.js';
import { createStage } from './stage.js';
import { Storage } from './storage.js';
import { FloatingTitle } from './title.js';
import { Toolbox } from './tools.js';
import { explain } from './trouble.js';
import { setupUI } from './ui.js';
import { watchParts } from './update.js';

const canvas = document.querySelector('#stage');
const curtain = document.querySelector('#curtain');

try {
  const stage = createStage(canvas);
  const assets = await loadAssets();

  const layers = new LayerStack({ ...RESOLUTION, count: 5 });
  const storage = new Storage();
  const collection = new Collection();
  await storage.start(layers, collection, (done) => {
    curtain.textContent = `Unpacking your drawings… ${Math.round(done * 100)}%`;
  });
  const paper = new Paper(assets.paperImage, layers, stage.uploader);
  const flipbook = new Flipbook(layers);
  const mixture = new Mixture();
  const shelf = new Shelf(mixture);
  const toolbox = new Toolbox(assets, mixture, shelf.well);
  const drawer = new Drawer(toolbox, assets.desk.color);
  const instruments = new Instruments(new Ruler(), new Compass());
  const replay = new Replay(layers, toolbox);
  const bin = new Bin(layers, paper);
  const history = new History(layers, bin);
  const loose = new LoosePiece(layers, history, paper);
  const photos = new Photos(() => document.querySelector('#photo-file').click());
  const plane = new PaperPlane(paper);
  const rack = new Rack(paper);
  const light = new Light(stage);
  const sound = new Sound();
  const title = new FloatingTitle(assets.font);
  stage.scene.add(createDesk(assets.desk), paper.group, toolbox.group, shelf.group, drawer.group, photos.group, instruments.group, loose.group, bin.group, light.group, plane.group, rack.group, title.mesh);

  function updateScene() {
    // It isn't part of any page.
    loose.group.visible = !replay.mode && !flipbook.playing;
    paper.update({
      ghost: replay.mode ? null : flipbook.ghost,
      replay: replay.canvas,
      replayed: replay.takePainted(),
      lamp: toolbox.lamp,
      under: toolbox.under,
    });
    if (toolbox.moved() || drawer.moved() || instruments.moved() || loose.moved() || shelf.busy || bin.busy || plane.busy || rack.moved()) stage.castShadows();
  }

  function drawReplayFrame(ctx, seconds, width, height) {
    replay.seek(seconds);
    updateScene();
    stage.capture(ctx, width, height);
  }

  setupUI({ canvas, layers, paper, toolbox, mixture, shelf, drawer, instruments, loose, collection, bin, flipbook, replay, light, sound, plane, rack, history, storage, drawReplayFrame });
  const { reading, pointAt } = enableDrawing({
    canvas,
    camera: stage.camera,
    paper,
    layers,
    toolbox,
    shelf,
    drawer,
    photos,
    rack,
    instruments,
    loose,
    bin,
    light,
    flipbook,
    replay,
    sound,
    history,
    turnWithOneFinger: stage.turnWithOneFinger,
  });
  enablePhotos({ loose, replay, pointAt });
  setupHints({
    canvas,
    camera: stage.camera,
    paper,
    toolbox,
    layers,
    reading,
    things: [
      ...toolbox.things,
      ...shelf.things,
      ...drawer.things,
      ...instruments.things,
      ...loose.things,
      ...photos.things,
      ...rack.thingsWith(describeLetter),
      {
        object: bin.group,
        text: () => (bin.newest ? `Bin: click to take back “${bin.newest.name}”` : 'Bin: layers you delete land here'),
      },
      ...light.things,
    ],
  });

  toolbox.addEventListener('change', () => sound.click());
  light.addEventListener('change', () => sound.click());
  drawer.addEventListener('change', () => sound.click());
  instruments.addEventListener('change', () => sound.click());
  const tips = {
    ruler: 'Drag the middle of the ruler to move it, and the arrows at its ends to turn it. Then draw along its edge.',
    compass: 'Drag the compass to move it, and its other leg to open it. Then draw along the circle.',
  };
  instruments.addEventListener('change', ({ laid }) => {
    if (tips[laid]) say(tips[laid], 8);
    delete tips[laid];
  });
  // They would be in the way of the pens, or of a sheet that folds itself.
  for (const show of [replay, plane, rack]) {
    show.addEventListener('change', () => (replay.mode || plane.busy || rack.busy) && instruments.putAway());
  }
  toolbox.addEventListener('glue', () => loose.useGlue());
  loose.addEventListener('change', () => sound.rustle({ bursts: 3, seconds: 0.25 }));
  shelf.addEventListener('drop', () => sound.drop());
  layers.addEventListener('remove', () => sound.rustle());

  stage.start((seconds) => {
    flipbook.update(seconds);
    replay.update(seconds);
    if (replay.writing) sound.rub(replay.writing.tool, replay.writing.speed);
    updateScene();
    title.update(seconds);
  });
  watchParts(storage);
  const menu = setupMenu(stage);
  receivePlane({ menu, layers, replay, plane, rack, sound, storage });
  curtain.classList.add('open');
} catch (error) {
  console.error(error);
  curtain.textContent = explain(error);
}
