import { paintMark } from './brush.js';

/** Painting is spread out this way, so that large drawings don't freeze the page. */
const MARKS_PER_TURN = 1500;

/** Unlike timers, this isn't slowed down while the page is in the background. */
const nextTurn = () =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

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

/** Like `repaint`, but lets the page do other things in between. Calls `onPainted` with the marks since the last call. */
export async function repaintGently(layer, onPainted) {
  clear(layer);
  let count = 0;
  for (const { tool, marks } of layer.strokes) {
    for (const mark of marks) {
      paintMark(layer, tool, mark);
      if (++count % MARKS_PER_TURN !== 0) continue;
      onPainted?.(MARKS_PER_TURN);
      await nextTurn();
    }
  }
}
