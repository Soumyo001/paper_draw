let hiding;

/** Tells the user something, above the playback bar. The next message replaces it. */
export function say(text, seconds = 5) {
  const message = document.querySelector('#message');
  message.textContent = text;
  message.hidden = false;
  clearTimeout(hiding);
  hiding = setTimeout(() => (message.hidden = true), seconds * 1000);
}
