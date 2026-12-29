import { paintMark } from './brush.js';

/** Painting is spread out this way, so that large drawings don't freeze the page. */
const MARKS_PER_TURN = 1500;

const nextTurn = () => new Promise((resolve) => setTimeout(resolve));

function clear(layer) {
  for (const surface of [layer, layer.secret]) {
    surface?.ctx.clearRect(0, 0, surface.canvas.width, surface.canvas.height);
  }
}

/** Paints a layer from its strokes, which gives exactly the drawing they were recorded from. */
export function repaint(layer) {
  clear(layer);
  for (const { tool, marks } of layer.strokes) {
    for (const mark of marks) paintMark(layer, tool, mark);
  }
}

/** Like `repaint`, but lets the page do other things in between. */
export async function repaintGently(layer) {
  clear(layer);
  let count = 0;
  for (const { tool, marks } of layer.strokes) {
    for (const mark of marks) {
      paintMark(layer, tool, mark);
      if (++count % MARKS_PER_TURN === 0) await nextTurn();
    }
  }
}
