import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';

const BACKGROUND = 0xf3e9da;

/** Camera poses: a close-up of the pens for the menu, and the seat at the desk. */
const MENU_POSE = { position: { x: -4.5, y: 3.2, z: 6 }, target: { x: -8.4, y: 1.5, z: 0 } };
const DESK_POSE = { position: { x: 0, y: 5, z: 10 }, target: { x: 0, y: 0, z: 0 } };

/** Below this width-to-height ratio, `DESK_POSE` would leave the pens out of view. */
const NARROW_ASPECT = 1.2;
/** What narrow screens must show: the corners of the sheet, the pen holder and the bin. */
const MUST_FIT = [
  [-5.2, 0, -3.6],
  [5.2, 0, -3.6],
  [-5.2, 0, 3.7],
  [5.2, 0, 3.7],
  [-6.8, 1.9, 0],
  [-6.8, 0, 0.7],
  [-7, 0, 2.2],
].map((point) => new THREE.Vector3(...point));

/** The view in videos: the whole sheet from above, tilted enough to see the pens. */
const VIDEO_POSE = { position: { x: -0.8, y: 11, z: 6.3 }, target: { x: -0.8, y: 0, z: 0.1 } };

/** A steeper view for narrow screens, just far enough away to fit everything. */
function narrowPose(aspect) {
  const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 1000);
  const target = new THREE.Vector3(-0.7, 0, 0);
  const direction = new THREE.Vector3(0, 0.85, 0.53).normalize();
  for (let distance = 8; distance < 40; distance += 0.25) {
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const fits = ({ x, y }) => Math.abs(x) < 0.96 && Math.abs(y) < 0.96;
    if (MUST_FIT.every((point) => fits(point.clone().project(camera)))) break;
  }
  return { position: camera.position, target };
}

/** Below this frame rate, resolution is given up for smoothness. */
const MIN_FRAME_RATE = 55;
const FRAMES_PER_CHECK = 40;
const MIN_PIXEL_RATIO = 0.75;
/** Large, sharp screens would otherwise render many more pixels than anyone can see. */
const MAX_PIXELS = 3_200_000;

/** Creates the renderer, camera, lights and orbit controls. */
export function createStage(canvas) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);
  scene.fog = new THREE.Fog(BACKGROUND);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.copy(MENU_POSE.position);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  // Shadows are only redrawn when `castShadows` is called.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // Soft light from all around, which also gives the pens their reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  // Keep the camera above the desk and within sight of the paper.
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 2;
  controls.maxDistance = 32;
  controls.enabled = false;
  controls.target.copy(MENU_POSE.target);
  // The left button and a single finger are reserved for drawing.
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_PAN };
  // Slide along the desk, and don't stray too far from the paper.
  controls.screenSpacePanning = false;
  controls.maxTargetRadius = 10;

  // Low, warm light, as if from a window on the left.
  const sun = new THREE.DirectionalLight(0xffecd2, 1.55);
  sun.position.set(-11, 12, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 35 });
  scene.add(sun);

  let pixelRatioLimit = 2;

  function resize() {
    const { innerWidth: width, innerHeight: height, devicePixelRatio } = window;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatioLimit, Math.sqrt(MAX_PIXELS / (width * height))));
    renderer.setSize(width, height);
  }
  resize();

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Where the user left the camera, to return to after visiting the menu. */
  let deskPose;
  let narrow;

  /** Reframes the desk when a phone is turned, but not for every small resize. */
  function frameDesk() {
    const isNarrow = camera.aspect < NARROW_ASPECT;
    if (isNarrow === narrow) return;
    narrow = isNarrow;
    deskPose = narrow ? narrowPose(camera.aspect) : DESK_POSE;
    if (controls.enabled) flyTo(deskPose);
  }

  function flyTo({ position, target }, onComplete) {
    const tween = { duration: reducedMotion.matches ? 0 : 2.5, ease: 'power2.inOut', overwrite: true };
    gsap.to(controls.target, { ...target, ...tween });
    gsap.to(camera.position, { ...position, ...tween, onComplete });
  }

  window.addEventListener('resize', () => {
    resize();
    frameDesk();
  });
  frameDesk();

  function drift() {
    if (reducedMotion.matches) return;
    gsap.to(camera.position, { x: '+=2', y: '+=0.6', duration: 10, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }

  let frames = 0;
  let checkedAt = 0;

  /** Lowers the resolution if the graphics card can't keep up. */
  function checkFrameRate(milliseconds) {
    if (++frames < FRAMES_PER_CHECK) return;
    const frameRate = (frames * 1000) / (milliseconds - checkedAt);
    // The first check covers the start-up, and a very low rate means a hidden tab.
    if (checkedAt && frameRate < MIN_FRAME_RATE && frameRate > 5 && renderer.getPixelRatio() > MIN_PIXEL_RATIO) {
      pixelRatioLimit = Math.max(MIN_PIXEL_RATIO, renderer.getPixelRatio() * 0.8);
      resize();
    }
    frames = 0;
    checkedAt = milliseconds;
  }

  const gl = renderer.getContext();

  /** Whether a capture has already rendered the view for the next frame. */
  let rendered = false;

  return {
    scene,
    camera,

    /** Runs `onFrame(seconds)` before every rendered frame. */
    start(onFrame) {
      renderer.setAnimationLoop((time) => {
        onFrame(time / 1000);
        controls.update();
        // The desk fades out behind the paper, however far away the camera is.
        scene.fog.near = Math.max(controls.getDistance(), 11) + 5;
        scene.fog.far = scene.fog.near + 22;
        if (rendered) {
          // Saving a video takes its own time, which says nothing about the frame rate.
          rendered = false;
          frames = 0;
          checkedAt = 0;
          return;
        }
        renderer.render(scene, camera);
        checkFrameRate(time);
      });
    },

    /** Call this when something that casts a shadow has moved. */
    castShadows() {
      renderer.shadowMap.needsUpdate = true;
    },

    /** Replaces parts of a texture that has been shown before, instead of all of it. */
    uploader: {
      upload(texture, source, x, y) {
        const { width, height } = source;
        renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(texture).__webglTexture);
        renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        // Textures count rows from the bottom.
        const row = texture.image.height - y - height;
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, row, width, height, gl.RGBA, gl.UNSIGNED_BYTE, source);
      },
      /** Call this once after the uploads of a frame. */
      finish(texture) {
        renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(texture).__webglTexture);
        gl.generateMipmap(gl.TEXTURE_2D);
      },
    },

    /** Renders the scene from the video camera onto a 2D canvas. */
    capture(ctx, width, height) {
      const videoCamera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
      videoCamera.position.copy(VIDEO_POSE.position);
      videoCamera.lookAt(VIDEO_POSE.target.x, VIDEO_POSE.target.y, VIDEO_POSE.target.z);

      // The browser only shows the canvas once this function is done, so the
      // change of size isn't visible as long as the normal view is restored.
      renderer.setDrawingBufferSize(width, height, 1);
      renderer.render(scene, videoCamera);
      ctx.drawImage(canvas, 0, 0, width, height);
      resize();
      renderer.render(scene, camera);
      rendered = true;
    },

    showMenu() {
      if (controls.enabled) {
        const { x, y, z } = camera.position;
        const { x: tx, y: ty, z: tz } = controls.target;
        deskPose = { position: { x, y, z }, target: { x: tx, y: ty, z: tz } };
      }
      controls.enabled = false;
      flyTo(MENU_POSE, drift);
    },

    showDesk() {
      flyTo(deskPose, () => (controls.enabled = true));
    },
  };
}
