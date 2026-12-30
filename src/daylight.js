/*
 * The light on the desk at any hour. The app and the landing page share this table, and
 * the light that was chosen on one of them, so going from one to the other changes nothing.
 */

/** The sun through the day, and the moon at night. */
export const DAY = [
  { hour: 0, color: '#9db4ff', strength: 0.55, height: 11, ambient: 0.16, backdrop: '#1b2030' },
  { hour: 5.5, color: '#9db4ff', strength: 0.55, height: 11, ambient: 0.16, backdrop: '#1b2030' },
  { hour: 7, color: '#ffc39a', strength: 1.2, height: 6, ambient: 0.4, backdrop: '#f0d9c9' },
  { hour: 9.5, color: '#ffecd2', strength: 1.55, height: 12, ambient: 0.5, backdrop: '#f3e9da' },
  { hour: 16, color: '#ffecd2', strength: 1.55, height: 12, ambient: 0.5, backdrop: '#f3e9da' },
  { hour: 18, color: '#ffb574', strength: 1.5, height: 6, ambient: 0.4, backdrop: '#f0cba4' },
  { hour: 19.5, color: '#b08cc4', strength: 0.6, height: 5, ambient: 0.24, backdrop: '#4a3d57' },
  { hour: 21, color: '#9db4ff', strength: 0.55, height: 11, ambient: 0.16, backdrop: '#1b2030' },
  { hour: 24, color: '#9db4ff', strength: 0.55, height: 11, ambient: 0.16, backdrop: '#1b2030' },
];
/** What lies behind the desk while the desk lamp is on. */
export const LAMP_BACKDROP = '#2a2431';

/** Outside these hours, the desk lamp comes on by itself. */
const BRIGHT_HOURS = [6.75, 18.75];
export const isDark = (hour) => hour < BRIGHT_HOURS[0] || hour >= BRIGHT_HOURS[1];

export function clockHour() {
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

const STORAGE_KEY = 'light';

/**
 * The light that was chosen by hand: the `hour`, and whether the `lamp` is on. Both are null
 * as long as they follow the clock. It lasts until the tab is closed, so tomorrow's light
 * is tomorrow's again.
 */
export const chosenLight = () => ({ hour: null, lamp: null, ...JSON.parse(sessionStorage.getItem(STORAGE_KEY)) });

export const chooseLight = (changes) =>
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...chosenLight(), ...changes }));
