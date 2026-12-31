import { isPlane } from './post.js';
import { takeResumed } from './update.js';

/** Whether the desk was open in this tab, so that it still is after reloading the page. */
const STORAGE_KEY = 'desk-open';

/** Switches between the start page and the desk. */
export function setupMenu(stage) {
  const menu = document.querySelector('#menu');
  const start = document.querySelector('#start');
  const openButton = document.querySelector('#open-menu');
  const panels = document.querySelectorAll('.panel');

  function setOpen(open) {
    menu.hidden = !open;
    sessionStorage.setItem(STORAGE_KEY, String(!open));
    document.body.classList.toggle('in-menu', open);
    for (const panel of panels) panel.inert = open;
  }

  function openMenu() {
    setOpen(true);
    stage.showMenu();
    start.focus({ focusVisible: false });
  }

  function closeMenu() {
    setOpen(false);
    stage.showDesk();
    start.textContent = 'Continue drawing';
  }

  start.addEventListener('click', closeMenu);
  openButton.addEventListener('click', openMenu);

  const { hash } = window.location;
  const resumes = takeResumed();
  const wasOpen = sessionStorage.getItem(STORAGE_KEY) === 'true';
  // The landing page has greeted its visitors already. A plane is announced in the menu.
  // Unless the desk was open when it came, and only had to catch up with a newer version for it.
  if (hash === '#desk' || resumes || (wasOpen && !isPlane(hash))) closeMenu();
  else openMenu();
  return { close: closeMenu, start };
}
