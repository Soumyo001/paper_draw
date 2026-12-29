import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';

/** Camera poses: a close-up of the pens for the menu, and the seat at the desk. */
const MENU_POSE = { position: { x: -4.5, y: 3.2, z: 6 }, target: { x: -8.4, y: 1.5, z: 0 } };
const DESK_POSE = { position: { x: 0, y: 5, z: 10 }, target: { x: 0, y: 0, z: 0 } };

/** Creates the renderer, camera, lights and orbit controls. */
export function createStage(canvas) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f0f0);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.copy(MENU_POSE.position);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enabled = false;
  controls.target.copy(MENU_POSE.target);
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
