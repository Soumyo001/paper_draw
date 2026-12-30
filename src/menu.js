/** Switches between the start page and the desk. */
export function setupMenu(stage) {
  const menu = document.querySelector('#menu');
  const start = document.querySelector('#start');
  const openButton = document.querySelector('#open-menu');
  const panels = document.querySelectorAll('.panel');

  function setOpen(open) {
    menu.hidden = !open;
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

  // The landing page has greeted its visitors already.
  if (window.location.hash === '#desk') closeMenu();
  else openMenu();
  return { close: closeMenu, start };
}
