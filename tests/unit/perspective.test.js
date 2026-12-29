import { expect, test } from 'vitest';
import { Perspective } from '../../src/landing/perspective.js';

const corners = [[40, 10], [90, 15], [100, 80], [20, 70]];
const perspective = new Perspective({ width: 200, height: 100 }, corners);

test('the corners of a sheet land where they should', () => {
  const sheet = [[0, 0], [200, 0], [200, 100], [0, 100]];
  sheet.forEach((corner, i) => {
    const [x, y] = perspective.toScreen(corner);
    expect(x).toBeCloseTo(corners[i][0]);
    expect(y).toBeCloseTo(corners[i][1]);
  });
});

test('a point on the screen can be found on the sheet', () => {
  const [x, y] = perspective.toSheet(perspective.toScreen([130, 40]));
  expect(x).toBeCloseTo(130);
  expect(y).toBeCloseTo(40);
});
