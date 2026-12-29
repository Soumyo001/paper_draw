import { loadAssets } from './assets.js';
import { createDesk } from './desk.js';
import { enableDrawing } from './drawing.js';
import { Flipbook } from './flipbook.js';
import { LayerStack } from './layers.js';
import { Paper, RESOLUTION } from './paper.js';
import { setupMenu } from './menu.js';
import { Replay } from './replay.js';
import { createStage } from './stage.js';
import { FloatingTitle } from './title.js';
import { Toolbox } from './tools.js';
import { setupUI } from './ui.js';

const canvas = document.querySelector('#stage');
const curtain = document.querySelector('#curtain');

try {
  const stage = createStage(canvas);
  const assets = await loadAssets();

  const layers = new LayerStack({ ...RESOLUTION, count: 5 });
  const paper = new Paper(assets.paperImage, layers, stage.uploader);
  const flipbook = new Flipbook(layers);
  const toolbox = new Toolbox(assets);
  const replay = new Replay(layers, toolbox);
  const title = new FloatingTitle(assets.font);
  stage.scene.add(createDesk(assets.desk), paper.group, toolbox.group, title.mesh);

  function updateScene() {
    paper.update({
      ghost: replay.mode ? null : flipbook.ghost,
      replay: replay.canvas,
      replayed: replay.takePainted(),
    });
    if (toolbox.moved()) stage.castShadows();
  }

  function drawReplayFrame(ctx, seconds, width, height) {
    replay.seek(seconds);
    updateScene();
    stage.capture(ctx, width, height);
  }

  setupUI({ canvas, layers, paper, toolbox, flipbook, replay, drawReplayFrame });
  enableDrawing({ canvas, camera: stage.camera, paper, layers, toolbox, flipbook, replay });

  stage.start((seconds) => {
    flipbook.update(seconds);
    replay.update(seconds);
    updateScene();
    title.update(seconds);
  });
  setupMenu(stage);
  curtain.classList.add('open');
} catch (error) {
  console.error(error);
  curtain.textContent = 'The scene could not be loaded. Please reload the page to try again.';
}
