(() => {
  // This small classic script runs in the head, before the header is parsed.
  // Delegate events so the enhanced layout can be chosen before first paint.
  function closeMenu(returnFocus = false) {
    const menuButton = document.querySelector('.menu-toggle');
    const navigation = document.querySelector('#navigation');
    if (!menuButton || !navigation) return;
    menuButton.setAttribute('aria-expanded', 'false');
    navigation.classList.remove('is-open');
    if (returnFocus) menuButton.focus();
  }

  document.addEventListener('click', event => {
    const menuButton = event.target.closest?.('.menu-toggle');
    const navigation = document.querySelector('#navigation');
    if (menuButton && navigation) {
      const open = menuButton.getAttribute('aria-expanded') !== 'true';
      menuButton.setAttribute('aria-expanded', String(open));
      navigation.classList.toggle('is-open', open);
    } else if (event.target.closest?.('#navigation a')) {
      closeMenu();
    }
    if (event.target.closest?.('a[href^="tel:"]')) {
      window.dispatchEvent(new CustomEvent('clic_telephone'));
    }
  });
  document.addEventListener('keydown', event => {
    const menuButton = document.querySelector('.menu-toggle');
    if (event.key === 'Escape' && menuButton?.getAttribute('aria-expanded') === 'true') {
      closeMenu(true);
    }
  });
  matchMedia('(min-width: 801px)').addEventListener('change', event => {
    if (event.matches) closeMenu();
  });

  // Without a successful script load, the CSS leaves navigation links visible.
  document.documentElement.classList.add('navigation-ready');
})();
