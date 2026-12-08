(() => {
  // This small classic script runs in the head, before the header is parsed.
  // Delegate events so the enhanced layout can be chosen before first paint.
  let updatingDisclosure = false;
  const inside = (container, target) => Boolean(container && target && container.contains(target));
  const services = () => ({
    button: document.querySelector('.services-toggle'),
    panel: document.querySelector('#services-menu-panel'),
  });
  function servicesOpen() {
    return services().button?.getAttribute('aria-expanded') === 'true';
  }
  function setServices(open, returnFocus = false) {
    const { button, panel } = services();
    if (!button || !panel) return;
    updatingDisclosure = true;
    try {
      button.setAttribute('aria-expanded', String(open));
      panel.hidden = !open;
      panel.classList.toggle('is-open', open);
      if (returnFocus) button.focus();
    } finally { updatingDisclosure = false; }
  }
  function insideServices(target) {
    const { button, panel } = services();
    return inside(button, target) || inside(panel, target);
  }
  function closeMenu(returnFocus = false) {
    setServices(false);
    const menuButton = document.querySelector('.menu-toggle');
    const navigation = document.querySelector('#navigation');
    if (!menuButton || !navigation) return;
    menuButton.setAttribute('aria-expanded', 'false');
    navigation.classList.remove('is-open');
    if (returnFocus) menuButton.focus();
  }

  document.addEventListener('click', event => {
    const { button: servicesButton, panel } = services();
    const menuButton = event.target.closest?.('.menu-toggle');
    const navigation = document.querySelector('#navigation');
    if (servicesButton && event.target.closest?.('.services-toggle') === servicesButton) {
      setServices(!servicesOpen());
    } else if (inside(panel, event.target.closest?.('.services-close'))) {
      setServices(false, true);
    } else if (menuButton && navigation) {
      const open = menuButton.getAttribute('aria-expanded') !== 'true';
      setServices(false);
      menuButton.setAttribute('aria-expanded', String(open));
      navigation.classList.toggle('is-open', open);
    } else if (event.target.closest?.('#navigation a')) {
      // Do not prevent the link's normal navigation or hash behaviour.
      closeMenu();
    } else {
      if (!insideServices(event.target)) setServices(false);
      if (!inside(navigation, event.target)) closeMenu();
    }
    if (event.target.closest?.('a[href^="tel:"]')) {
      window.dispatchEvent(new CustomEvent('clic_telephone'));
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (servicesOpen()) {
      event.preventDefault();
      setServices(false, true);
      return;
    }
    const menuButton = document.querySelector('.menu-toggle');
    if (menuButton?.getAttribute('aria-expanded') === 'true') {
      event.preventDefault();
      closeMenu(true);
    }
  });
  document.addEventListener('focusin', event => {
    if (updatingDisclosure) return;
    // This is a disclosure, not a dialog: Tab and Shift+Tab remain native.
    if (!insideServices(event.target)) setServices(false);
    if (!inside(document.querySelector('#navigation'), event.target)
        && !inside(document.querySelector('.menu-toggle'), event.target)) closeMenu();
  });
  document.addEventListener('focusout', event => {
    // Hiding the focused panel can itself dispatch a blur in some browsers.
    // That internal transition must not collapse its still-open mobile parent.
    if (updatingDisclosure) return;
    // A null destination includes tabbing into browser chrome. Never trap focus.
    if (event.relatedTarget) return;
    if (insideServices(event.target)) setServices(false);
    if (inside(document.querySelector('#navigation'), event.target)) closeMenu();
  });
  matchMedia('(min-width: 801px)').addEventListener('change', event => {
    const { button, panel } = services();
    const menuButton = document.querySelector('.menu-toggle');
    const active = document.activeElement;
    const focusWillHide = event.matches
      ? inside(panel, active) || inside(menuButton, active)
      : inside(document.querySelector('#navigation'), active);
    closeMenu();
    if (focusWillHide) (event.matches ? button : menuButton)?.focus();
  });

  // Without a successful script load, the CSS leaves navigation links visible.
  document.documentElement.classList.add('navigation-ready');
})();
