(() => {
  'use strict';
  const panels = [...document.querySelectorAll('[data-view-panel]')];
  const content = document.querySelector('.content-shell');
  const routes = {
    main: 'home', 'video-library': 'video', shooting: 'shooting', 'shooting-help': 'shooting',
    todos: 'workflow', workflow: 'workflow', settings: 'settings', styles: 'settings', handoff: 'info',
  };
  const hashId = hash => { try { return decodeURIComponent((hash || '#main').slice(1)); } catch { return 'main'; } };
  const routeForHash = hash => routes[hashId(hash)] || 'home';
  function show(view, hash = '#main', updateAddress = false, moveFocus = true) {
    if (updateAddress && location.hash !== hash) history.pushState(null, '', hash);
    const activeView = ['home', 'video', 'shooting', 'workflow', 'settings', 'info'].includes(view) ? view : 'home';
    for (const panel of panels) panel.hidden = panel.dataset.viewPanel !== activeView;
    content.hidden = activeView === 'home';
    for (const link of document.querySelectorAll('.topbar nav a')) {
      const active = link.hash === hash || (link.hash === '#shooting' && activeView === 'shooting' && hash !== '#shooting-help') || (link.hash === '#settings' && activeView === 'settings');
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const targetId = hashId(hash);
    const target = document.getElementById(targetId === 'styles' ? 'settings' : targetId);
    if (targetId === 'shooting-help' && target instanceof HTMLDetailsElement) target.open = true;
    content.scrollTop = 0;
    document.dispatchEvent(new CustomEvent('workbench:viewchange', { detail: { view: activeView } }));
    requestAnimationFrame(() => {
      if (target && target !== document.getElementById('main') && !target.hidden) target.scrollIntoView({ block: 'start', behavior: 'auto' });
      if (moveFocus) {
        const heading = target?.querySelector('h1, h2, summary') || (targetId === 'shooting-help' ? target.querySelector('summary') : document.getElementById('main'));
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    });
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target) return;
    if (link.classList.contains('skip-link')) {
      event.preventDefault();
      document.getElementById('main').focus({ preventScroll: true });
      return;
    }
    const hash = link.hash;
    if (!Object.hasOwn(routes, hashId(hash))) return;
    event.preventDefault();
    show(routeForHash(hash), hash, true);
  });
  globalThis.WorkbenchNavigation = { open: id => show(routes[id] || 'home', '#' + id, true) };
  window.addEventListener('hashchange', () => show(routeForHash(location.hash), location.hash || '#main'));
  show(routeForHash(location.hash), location.hash || '#main', false, false);
})();


(() => {
  'use strict';
  const themeInfo = {
    warm: ['暖色编辑部', '纸张般的底色，让内容与操作自然分开。', '01 / 03'],
    sage: ['浅绿成长', '柔和而有生机，让记录得到温暖的回应。', '02 / 03'],
    ink: ['深色创作', '克制的深色面板，让编辑与预览更专注。', '03 / 03'],
  };
  function applyTheme(theme, save = false) {
    if (!Object.hasOwn(themeInfo, theme)) theme = 'warm';
    document.documentElement.dataset.uiTheme = theme;
    document.getElementById('palette-title').textContent = themeInfo[theme][0];
    document.getElementById('theme-description').textContent = themeInfo[theme][1];
    document.querySelector('.palette-card .edition').textContent = themeInfo[theme][2];
    document.querySelectorAll('[data-theme]').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.theme === theme)));
    const style = getComputedStyle(document.documentElement);
    document.querySelectorAll('[data-swatch]').forEach(item => {
      item.textContent = style.getPropertyValue(item.dataset.swatch).trim().toUpperCase();
    });
    if (save) {
      try {
        localStorage.setItem('weiguang-theme-v1', theme);
        document.getElementById('theme-save-status').textContent = '配色已保存，刷新后继续使用。';
      } catch {
        document.getElementById('theme-save-status').textContent = '配色已应用，但浏览器无法保存；刷新后需重新选择。';
      }
    }
  }
  document.querySelectorAll('[data-theme]').forEach(button => button.addEventListener('click', () => applyTheme(button.dataset.theme, true)));
  try { applyTheme(localStorage.getItem('weiguang-theme-v1')); } catch { applyTheme('warm'); }

})();
