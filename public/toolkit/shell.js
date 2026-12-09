/* Security Toolkit shell: owns the tool tabs and the URL. #osint, #kev and #kev/<view>; the old /osint/ and /kev/
   pages redirect here with ?tool=, and an old #<view> link from KEV Watch still opens that view. */
addEventListener('DOMContentLoaded', () => {
  const KEV_VIEWS = ['due', 'added', 'rw', 'ft', 'follow', 'all'];
  const $ = id => document.getElementById(id);
  const TOOLS = {
    osint: { root: $('o-root'), tab: $('tab-osint'), mount: () => window.mountOsint(), name: 'OSINT Field Kit' },
    kev: { root: $('k-root'), tab: $('tab-kev'), mount: () => window.mountKev(), name: 'KEV Watch' },
  };
  const mounted = {};
  function ensure(t) {   // mount a tool once; a failed mount is forgotten so a retry can succeed
    if (!mounted[t]) mounted[t] = Promise.resolve().then(TOOLS[t].mount).catch(err => { delete mounted[t]; failed(t, err); });
    return mounted[t];
  }
  function failed(t, err) {
    const list = $(t === 'osint' ? 'o-list' : 'k-list');
    TOOLS[t].root.classList.remove('booting');
    list.innerHTML = `<li class="tk-fail" role="alert">Could not load the ${TOOLS[t].name}. Check the connection, then <button type="button" class="tk-retry">Retry</button></li>`;
    list.querySelector('.tk-retry').addEventListener('click', () => show(t));
    console.warn(err);
  }
  function current() {
    const q = new URLSearchParams(location.search).get('tool');
    let h = (location.hash || '').slice(1).toLowerCase();
    if (q === 'kev' || q === 'osint') {                       // arrived through an old-URL redirect
      h = q === 'kev' ? 'kev' + (KEV_VIEWS.includes(h) ? '/' + h : h.startsWith('kev/') ? h.slice(3) : '') : 'osint';
      history.replaceState(null, '', location.pathname + '#' + h);
    } else if (KEV_VIEWS.includes(h)) {                       // legacy KEV view link
      h = 'kev/' + h; history.replaceState(null, '', location.pathname + '#' + h);
    }
    return h === 'kev' || h.startsWith('kev/') ? 'kev' : 'osint';
  }
  function leave(tool) {   // a hidden tool must not keep a modal dialog or the wall display
    if (tool === 'kev') {
      if ($('k-dlg')?.open) $('k-dlg').close();
      if (document.body.classList.contains('kiosk')) $('k-kiosk')?.click();
    } else if ($('o-sheet')?.open) $('o-sheet').close();
  }
  function show(tool) {
    for (const [name, t] of Object.entries(TOOLS)) {
      const on = name === tool;
      if (!on && !t.root.hidden) leave(name);
      t.root.hidden = !on;
      on ? t.tab.setAttribute('aria-current', 'page') : t.tab.removeAttribute('aria-current');
    }
    document.title = TOOLS[tool].name + ' · Security Toolkit · blurxy';
    return ensure(tool);
  }
  addEventListener('hashchange', () => show(current()));

  document.addEventListener('toolkit:kev-status', e => {
    const { count, src } = e.detail || {}, el = $('kevCount');
    if (!count) { el.textContent = src === '' ? 'Unavailable' : 'Loading…'; return; }
    el.innerHTML = `${count.toLocaleString()} records · <span class="${src === 'live' ? 'live' : 'snap'}">${src || 'loading'}</span>`;
  });
  document.addEventListener('toolkit:open-case', async e => {
    location.hash = '#osint';                                 // a deliberate move: Back returns to KEV Watch
    await show('osint');
    if (current() !== 'osint' || TOOLS.osint.root.hidden) return;   // the visitor navigated away while the directory loaded
    document.dispatchEvent(new CustomEvent('toolkit:case-changed', { detail: e.detail }));
  });

  show(current()).then(() => {
    if (location.hash === '' || location.hash === '#') history.replaceState(null, '', location.pathname + '#osint');
  });
});
