import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

/** The pages are tested in a real browser, the server's part in Node.js. */
const browser = {
  enabled: true,
  headless: true,
  screenshotFailures: false,
  viewport: { width: 900, height: 600 },
  instances: [{ browser: 'chromium' }],
  provider: playwright({
    launchOptions: {
      args: [
        // Draws without a graphics card, so the tests run on any machine.
        '--use-gl=swiftshader',
        '--enable-unsafe-swiftshader',
        '--autoplay-policy=no-user-gesture-required',
      ],
    },
  }),
};

export default defineConfig({
  // Found while the tests run, these would make Vite reload the page halfway.
  optimizeDeps: {
    include: [
      'gsap',
      'mediabunny',
      'three',
      'three/addons/controls/OrbitControls.js',
      'three/addons/environments/RoomEnvironment.js',
      'three/addons/geometries/TextGeometry.js',
      'three/addons/loaders/FontLoader.js',
      'three/addons/loaders/GLTFLoader.js',
    ],
  },
  test: {
    // Drawing the scene without a graphics card keeps the processor busy. With more at once,
    // tests would have to wait for each other until they time out.
    maxWorkers: 2,
    testTimeout: 60_000,
    restoreMocks: true,
    projects: [
      { extends: true, test: { name: 'server', include: ['tests/api/**/*.test.js'], environment: 'node' } },
      { extends: true, test: { name: 'browser', include: ['tests/{unit,app,landing}/**/*.test.js'], browser } },
    ],
    coverage: {
      // The code counts its own steps. The browser's profiler ('v8') once lost some on GitHub.
      provider: 'istanbul',
      include: ['src/**/*.js', 'api/**/*.js'],
      reporter: ['text', 'html'],
      thresholds: { 100: true },
    },
  },
});
