import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';

const BACKGROUND = 0xf3e9da;

/** Camera poses: a close-up of the pens for the menu, and the seat at the desk. */
const MENU_POSE = { position: { x: -4.5, y: 3.2, z: 6 }, target: { x: -8.4, y: 1.5, z: 0 } };
const DESK_POSE = { position: { x: 0, y: 5, z: 10 }, target: { x: 0, y: 0, z: 0 } };

/** The view in videos: the whole sheet from above, tilted enough to see the pens. */
const VIDEO_POSE = { position: { x: -0.8, y: 11, z: 6.3 }, target: { x: -0.8, y: 0, z: 0.1 } };

/** Creates the renderer, camera, lights and orbit controls. */
export function createStage(canvas) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);
  scene.fog = new THREE.Fog(BACKGROUND, 16, 38);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.copy(MENU_POSE.position);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;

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
  controls.maxDistance = 25;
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

  function resize() {
    const { innerWidth: width, innerHeight: height, devicePixelRatio } = window;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height);
  }
  window.addEventListener('resize', resize);
  resize();

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Where the user left the camera, to return to after visiting the menu. */
  let deskPose = DESK_POSE;

  function flyTo({ position, target }, onComplete) {
    const tween = { duration: reducedMotion.matches ? 0 : 2.5, ease: 'power2.inOut', overwrite: true };
    gsap.to(controls.target, { ...target, ...tween });
    gsap.to(camera.position, { ...position, ...tween, onComplete });
  }

  function drift() {
    if (reducedMotion.matches) return;
    gsap.to(camera.position, { x: '+=2', y: '+=0.6', duration: 10, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }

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
        if (!rendered) renderer.render(scene, camera);
        rendered = false;
      });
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
