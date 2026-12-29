import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';

const INTRO_START = [20, 20, 20];
const VIEWPOINT = { x: 0, y: 5, z: 10 };

/** Creates the renderer, camera, lights and orbit controls. */
export function createStage(canvas) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f0f0);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.set(...INTRO_START);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  // The left button and a single finger are reserved for drawing.
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };

  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  hemisphere.position.set(0, 20, 0);
  const sun = new THREE.DirectionalLight(0xffffff, 0.8);
  sun.position.set(5, 10, 7);
  scene.add(hemisphere, sun);

  function resize() {
    const { innerWidth: width, innerHeight: height, devicePixelRatio } = window;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height);
  }
  window.addEventListener('resize', resize);
  resize();

  return {
    scene,
    camera,

    /** Runs `onFrame(seconds)` before every rendered frame. */
    start(onFrame) {
      renderer.setAnimationLoop((time) => {
        onFrame(time / 1000);
        controls.update();
        renderer.render(scene, camera);
      });
    },

    /** Flies the camera from the corner of the scene to the front of the paper. */
    playIntro() {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        camera.position.copy(VIEWPOINT);
        return;
      }
      gsap.to(camera.position, { ...VIEWPOINT, duration: 4, ease: 'power2.inOut' });
    },
  };
}
