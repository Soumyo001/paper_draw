/*
 * How speed turns into ink. The app and the landing page share this, so a line drawn on
 * one looks like a line drawn on the other. Radii are in pixels of a 1024px wide drawing.
 */
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/** The faster the pen moves, the thinner the line. */
export const inkRadius = (speed) => clamp(6 / (speed + 1), 1.5, 4);
/** The speed that gives a line of this radius. */
export const inkSpeed = (radius) => 6 / radius - 1;

/** The faster the eraser moves, the less it removes. */
export const eraserPressure = (speed) => clamp(1.2 - speed / 50, 0.1, 1);
export const eraserSpeed = (pressure) => (1.2 - pressure) * 50;
