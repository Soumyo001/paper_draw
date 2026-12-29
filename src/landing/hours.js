import { chooseLight, chosenLight, clockHour, DAY, isDark, LAMP_BACKDROP } from '../daylight.js';

const backdropAt = (hour) => DAY.find((entry) => entry.hour === hour).backdrop;

/** Which photo shows the desk best at an hour. In between, one fades into the next. */
const PHOTOS = [
  { hour: 0, photo: 'night', backdrop: LAMP_BACKDROP },
  { hour: 5.5, photo: 'night', backdrop: LAMP_BACKDROP },
  { hour: 7, photo: 'morning', backdrop: backdropAt(7) },
  { hour: 9.5, photo: 'noon', backdrop: backdropAt(9.5) },
  { hour: 16, photo: 'noon', backdrop: backdropAt(16) },
  { hour: 18, photo: 'evening', backdrop: backdropAt(18) },
  { hour: 19.6, photo: 'night', backdrop: LAMP_BACKDROP },
  { hour: 24, photo: 'night', backdrop: LAMP_BACKDROP },
];
/** The hours the lamp's button goes to. In the photos, the lamp is on when it is dark. */
const HOURS = { on: 21, off: 13 };

/** The hour to show for what was chosen on this page or in the app, or else for the clock. */
function currentHour() {
  const { hour, lamp } = chosenLight();
  const wanted = hour ?? clockHour();
  if (lamp === null || lamp === isDark(wanted)) return wanted;
  return lamp ? HOURS.on : HOURS.off;
}

/** The light on the desk: a slider through the day, and the lamp. */
export function setupHours(header) {
  const slider = header.querySelector('#hour');
  const clock = header.querySelector('#clock');
  const lamp = header.querySelector('#lamp');
  const photos = [...header.querySelectorAll('[data-photo]')];

  function show(hour) {
    const next = PHOTOS.findIndex((entry) => entry.hour > hour);
    const [from, to] = [PHOTOS[next - 1], PHOTOS[next]];
    const progress = (hour - from.hour) / (to.hour - from.hour);
    for (const { dataset, style } of photos) {
      // The next photo fades in on top of the current one.
      const isNext = dataset.photo === to.photo && to.photo !== from.photo;
      style.opacity = isNext ? progress : Number(dataset.photo === from.photo);
      style.zIndex = isNext ? 2 : 1;
    }

    const dark = isDark(hour);
    header.classList.toggle('dark', dark);
    header.style.setProperty('--backdrop', `color-mix(in srgb, ${to.backdrop} ${progress * 100}%, ${from.backdrop})`);
    lamp.ariaPressed = String(dark);
    slider.value = hour;
    const minutes = String(Math.floor((hour % 1) * 60 + 0.01)).padStart(2, '0');
    clock.value = `${Math.floor(hour)}:${minutes}`;
  }

  /** The app shows the desk in the same light. */
  function choose(hour) {
    chooseLight({ hour, lamp: isDark(hour) });
    show(hour);
  }

  slider.addEventListener('input', () => choose(slider.valueAsNumber));
  lamp.addEventListener('click', () => choose(isDark(currentHour()) ? HOURS.off : HOURS.on));
  // Browsers may keep this page while the visitor is in the app, and show it again as it was.
  window.addEventListener('pageshow', () => show(currentHour()));
  show(currentHour());
}
