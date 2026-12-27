/* OSINT Field Kit, mounted into #o-root by the toolkit shell on first open. */
window.mountOsint = async () => {
  const res = await fetch('data/osint-kit.json'); if (!res.ok) throw new Error('tool directory: HTTP ' + res.status);
  const DATA = await res.json();
  const LANES = [["username","Username"],["email","Email"],["phone","Phone"],["person","Person & records"],["company","Company & money"],["domain","Domain, IP & infra"],["media","Images & media"],["place","Places & vehicles"],["social","Social platforms"],["crypto","Crypto"],["threat","Threats & leaks"],["search","Search & archives"],["opsec","OpSec & casework"]];
  const LANE_NAME = Object.fromEntries(LANES);
  LANE_NAME.kev = "Known exploited vulnerabilities";   // CVE references added from KEV Watch
  const ST = { "ok": ["s-ok", "Reachable"], "ok?": ["s-okq", "Blocks bots (likely fine in a browser)"], "slow": ["s-slow", "Slow to answer"], "down?": ["s-down", "Didn't answer"], "dead": ["s-dead", "Failed the check"], "tor": ["s-tor", "Tor (.onion) site"] };
  const MK = { T: "Install", R: "Account", D: "Dork", M: "Edit URL" };
  const $ = id => document.getElementById('o-' + id);
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };

  let state = store.get('ofk-filters', { lane: "", passive: false, noAcct: false, noInstall: false, live: true, src: "" });
  // The notebook is shared with KEV Watch (and other open tabs) through localStorage, so read it defensively:
  // keep every well-formed step, drop the rest, and never let one bad value stop the page.
  const str = v => typeof v === 'string' ? v : '';
  function sanitizeCase(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const steps = (Array.isArray(v.steps) ? v.steps : []).filter(s => s && typeof s === 'object' && (typeof s.i === 'number' || typeof s.i === 'string') && typeof s.n === 'string')
      .map(s => ({ i: s.i, n: s.n, u: str(s.u), l: str(s.l), act: !!s.act, note: str(s.note), at: str(s.at) || new Date(0).toISOString() }));
    return { id: str(v.id) || 'legacy-' + str(v.no), no: str(v.no) || caseNo(), title: str(v.title), target: str(v.target), auth: v.auth === true, steps };
  }
  const safeUrl = u => /^https?:\/\//i.test(u) ? u : '#';
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const newCase = () => ({ id: uid(), no: caseNo(), title: "", target: "", auth: false, steps: [] });
  let kase = sanitizeCase(store.get('ofk-case', null)) || newCase();
  let shown = 150;
  DATA.forEach((d, i) => { d.i = i; d.k = (d.n + " " + d.d + " " + d.c.join(" ") + " " + d.s.join(" ")).toLowerCase(); });

  function caseNo() { const t = new Date(), p = n => String(n).padStart(2, "0"); return `CASE-${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}-${p(t.getHours())}${p(t.getMinutes())}`; }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const live = d => d.st !== "dead" && d.st !== "down?";

  // Category counts use the same fixed baseline as the default link filter.
  const defaultCount = DATA.filter(live).length;
  const both = DATA.filter(d => d.src.length === 2).length;
  const active = DATA.filter(d => d.act).length;
  const lane = $('lane');
  for (const [key, name] of LANES) {
    const count = DATA.filter(d => d.l.includes(key) && live(d)).length;
    lane.add(new Option(name + ' (' + count.toLocaleString() + ')', key));
  }
  lane.value = state.lane;
  if (lane.selectedIndex === -1) lane.value = '';
  state.lane = lane.value;
  lane.addEventListener('change', () => { state.lane = lane.value; shown = 150; save(); render(); });

  // filters
  const bind = (id, key) => { const el = $(id); el.checked = !!state[key]; el.addEventListener('change', () => { state[key] = el.checked; shown = 150; save(); render(); }); };
  bind('fPassive', 'passive'); bind('fNoAcct', 'noAcct'); bind('fNoInstall', 'noInstall'); bind('fLive', 'live');
  $('fSrc').value = state.src; $('fSrc').addEventListener('change', () => { state.src = $('fSrc').value; shown = 150; save(); render(); });
  const narrow = matchMedia('(max-width: 600px)'), setPh = () => { $('q').placeholder = narrow.matches ? "Search tools, sites, categories" : "Search tools, sites or categories (e.g. reverse image, whois, telegram)"; };
  setPh(); narrow.addEventListener('change', setPh);
  let qt; $('q').addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { shown = 150; render(); }, 120); });
  $('more').addEventListener('click', () => { const from = shown; shown += 300; render(); document.querySelectorAll('#o-list .row a.name')[from]?.focus(); });
  function save() { store.set('ofk-filters', state); }

  function filtered() {
    const words = $('q').value.toLowerCase().split(/\s+/).filter(Boolean);
    return DATA.filter(d =>
      (!state.lane || d.l.includes(state.lane)) &&
      (!state.passive || !d.act) && (!state.noAcct || !d.m.includes("R")) && (!state.noInstall || !d.m.includes("T")) &&
      (!state.live || live(d)) &&
      (!state.src || (state.src === "both" ? d.src.length === 2 : d.src.includes(state.src))) &&
      words.every(w => d.k.includes(w)));
  }
  const inCase = i => kase.steps.some(s => s.i === i);

  function row(d) {
    const [cls, tip] = ST[d.st] || ST["down?"];
    const cats = d.l.map(l => LANE_NAME[l]).join(" · ");
    const sub = d.s.length ? ` › ${esc(d.s[0])}` : "";
    const tags = [d.act ? `<span class="tag act" title="Sends traffic to the target">ACTIVE</span>` : "",
      ...d.m.map(m => `<span class="tag" title="${MK[m]}">${MK[m]}</span>`),
      `<span class="tag" title="PTES phase">${esc(d.ph)}</span>`,
      d.src.length === 2 ? `<span class="tag src" title="Listed by both">Both lists</span>` : `<span class="tag" title="Source list">${d.src[0] === "of" ? "OSINT Framework" : "OSINT4ALL"}</span>`].join("");
    return `<li class="row"><span class="dot ${cls}" role="img" aria-label="${esc(tip)}" title="${esc(tip)}"></span>
      <div class="main"><a class="name" href="${esc(d.u)}" target="_blank" rel="noopener noreferrer">${esc(d.n)}</a>
        <div class="meta"><span class="dom">${esc(d.d)}</span><span>${esc(cats)}${sub}</span></div>
        <div class="meta">${tags}</div></div>
      <button class="add" data-i="${d.i}" aria-pressed="${inCase(d.i)}">${inCase(d.i) ? "✓ In case" : "+ Case"}</button></li>`;
  }

  function render() {
    const list = filtered();
    const q = $('q').value.trim();
    $('count').textContent = `${list.length.toLocaleString()} ${list.length === 1 ? "tool" : "tools"}${state.lane ? " for " + LANE_NAME[state.lane] : ""}${q ? ` matching “${q}”` : ""}`;
    const isDefaultList = !q && !state.lane && !state.passive && !state.noAcct && !state.noInstall && state.live && !state.src;
    $('stats').innerHTML = (isDefaultList ? '' : `<span><b>${defaultCount.toLocaleString()}</b> included by the default link filter</span>`)
      + `<span><b>${both.toLocaleString()}</b> in both lists</span><span><b>${active.toLocaleString()}</b> tagged ACTIVE</span>`;
    $('list').innerHTML = list.length ? list.slice(0, shown).map(row).join("") : `<li class="empty">No tools match. <button class="btn ghost" id="o-resetAll">Clear search and filters</button></li>`;
    $('more').hidden = list.length <= shown;
    $('more').textContent = `Show ${Math.min(300, list.length - shown)} more of ${list.length - shown}`;
  }
  $('list').addEventListener('click', e => { if (e.target.closest('#o-resetAll')) { $('q').value = ""; state = { lane: "", passive: false, noAcct: false, noInstall: false, live: true, src: "" };
      ['fPassive', 'fNoAcct', 'fNoInstall'].forEach(id => $(id).checked = false); $('fLive').checked = true; $('fSrc').value = lane.value = ""; shown = 150; save(); render(); $('q').focus(); return; }
    const b = e.target.closest('.add'); if (!b) return; const i = +b.dataset.i; toggleStep(i); document.querySelector(`#o-list .add[data-i="${i}"]`)?.focus(); });

  // case notebook
  // Every edit is applied to the LATEST stored notebook (another tab or KEV Watch may have changed it), never to a
  // stale copy. An edit aimed at a case that was replaced elsewhere is dropped and the current case is shown instead.
  // Writes from every tab (and KEV Watch) take one browser-wide lock, so read, identity check and write cannot interleave.
  const withLock = f => navigator.locks && navigator.locks.request ? navigator.locks.request('ofk-case', f) : Promise.resolve().then(f);
  let unsaved = false;   // the last write failed (storage full or blocked): keep this tab's draft as the base
  const saveEl = document.createElement('p'); saveEl.className = 'note'; saveEl.setAttribute('role', 'status'); $('out').after(saveEl);
  function mutate(fn, { fresh = false, expect = kase.id } = {}) {
    return withLock(() => {
      const latest = sanitizeCase(store.get('ofk-case', null));
      if (latest && latest.id !== expect) { kase = latest; unsaved = false; saveEl.textContent = ''; renderCase(); render(); return false; }
      const next = fresh ? newCase() : (unsaved || !latest ? kase : latest);
      fn(next); kase = next;
      unsaved = !store.set('ofk-case', kase);
      saveEl.textContent = unsaved ? 'Not saved: browser storage is full or blocked. Copy the report to keep this work.' : '';
      return !unsaved;
    });
  }
  const stepId = s => String(s.i);
  function reloadCase() {   // another tab or KEV Watch changed the notebook: show it without losing the note being typed
    const a = document.activeElement, id = a && a.matches && a.matches('#o-steps textarea') ? a.dataset.id : null, sel = id != null ? [a.selectionStart, a.selectionEnd] : null;
    const was = kase.id; kase = sanitizeCase(store.get('ofk-case', null)) || kase; renderCase(); render();
    if (id == null) return;
    if (kase.id !== was) { $('stepsHead').focus(); return; }   // a different case now: never carry typing into it
    const t = [...document.querySelectorAll('#o-steps textarea')].find(x => x.dataset.id === id);
    if (t) { t.focus(); t.setSelectionRange(...sel); } else $('stepsHead').focus();   // that step is gone
  }
  addEventListener('storage', e => { if (e.key === 'ofk-case') reloadCase(); });
  function toggleStep(i) {
    let added = false;
    return mutate(c => { const at = c.steps.findIndex(s => s.i === i);
      if (at >= 0) c.steps.splice(at, 1); else { const d = DATA[i]; c.steps.push({ i, n: d.n, u: d.u, l: d.l[0], act: d.act, note: "", at: new Date().toISOString() }); added = true; } })
      .then(() => { if (added) { const bar = $('caseBar'); bar.classList.remove('pulse'); void bar.offsetWidth; bar.classList.add('pulse'); } renderCase(); render(); });
  }
  function renderCase() {
    $('caseNo').textContent = kase.no; $('cTitle').value = kase.title; $('cTarget').value = kase.target; $('cAuth').checked = kase.auth;
    $('stepCt').textContent = kase.steps.length ? `(${kase.steps.length})` : "";
    $('stepsEmpty').hidden = kase.steps.length > 0;
    $('barCt').textContent = kase.steps.length ? `${kase.steps.length} ${kase.steps.length === 1 ? "tool" : "tools"}` : "Empty";
    $('steps').innerHTML = kase.steps.map((s, k) => `<li class="step"><div class="step-top"><a href="${esc(safeUrl(s.u))}" target="_blank" rel="noopener noreferrer">${esc(s.n)}</a>${s.act ? '<span class="tag act">ACTIVE</span>' : ''}<button class="rm" data-k="${k}" data-id="${esc(stepId(s))}" aria-label="Remove ${esc(s.n)}">Remove</button></div>
      <span class="stamp">Added ${new Date(s.at).toLocaleString()} · ${esc(LANE_NAME[s.l] || "")}</span>
      <textarea data-k="${k}" data-id="${esc(stepId(s))}" placeholder="What did you find? Paste the result or a screenshot reference.">${esc(s.note)}</textarea></li>`).join("");
  }
  $('steps').addEventListener('input', e => { const t = e.target.closest('textarea'); if (!t) return; const id = t.dataset.id; mutate(c => { const st = c.steps.find(x => stepId(x) === id); if (st) st.note = t.value; }); });
  $('steps').addEventListener('click', e => { const b = e.target.closest('.rm'); if (!b) return; const k = +b.dataset.k, id = b.dataset.id; mutate(c => { c.steps = c.steps.filter(x => stepId(x) !== id); }).then(() => { renderCase(); render(); const rms = document.querySelectorAll('#o-steps .rm'); (rms[Math.min(k, rms.length - 1)] || $('stepsHead')).focus(); }); });
  [['cTitle', 'title'], ['cTarget', 'target']].forEach(([id, key]) => $(id).addEventListener('input', () => { const v = $(id).value; mutate(c => { c[key] = v; }); }));
  $('cAuth').addEventListener('change', () => { const v = $('cAuth').checked; mutate(c => { c.auth = v; }); });

  function report() {
    const lines = [`# Reconnaissance report: ${kase.title || "(untitled case)"}`, ``, `- Case: ${kase.no}`, `- Prepared: ${new Date().toLocaleString()}`,
      `- Authorization and rules of engagement on file: ${kase.auth ? "yes" : "NO, active steps not permitted"}`, ``, `## Target and scope`, ``, kase.target || "(not set)", ``, `## Findings by area`, ``];
    const groups = {};
    kase.steps.forEach(s => (groups[LANE_NAME[s.l] || "Other"] ||= []).push(s));
    for (const [g, ss] of Object.entries(groups)) {
      lines.push(`### ${g}`, ``);
      ss.forEach(s => lines.push(`- **${s.n}**${s.act ? " (active)" : ""}: ${s.u}`, `  - Checked: ${new Date(s.at).toLocaleString()}`, `  - Result: ${s.note.trim() || "(no notes)"}`));
      lines.push(``);
    }
    if (!kase.steps.length) lines.push("(no tools recorded)", "");
    lines.push(`## Method`, ``, `Passive sources were used first. Active tools are marked; they require written authorization for the target.`);
    return lines.join("\n");
  }
  $('exportBtn').addEventListener('click', () => {
    const txt = report(), out = $('out'); out.value = txt; out.hidden = false;
    const done = ok => { $('exportBtn').textContent = ok ? "Copied" : "Select and copy below"; setTimeout(() => $('exportBtn').textContent = "Copy recon report", 1800); };
    navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt).then(() => done(true), () => { out.select(); done(false); }) : (out.select(), done(false));
  });
  let clearFor = null;   // the case the confirmation was opened for
  $('clearBtn').addEventListener('click', () => { clearFor = kase.id; $('clearConfirm').hidden = false; $('clearNo').focus(); });
  $('clearNo').addEventListener('click', () => { $('clearConfirm').hidden = true; $('clearBtn').focus(); });
  $('clearYes').addEventListener('click', e => { mutate(() => {}, { fresh: true, expect: clearFor }).then(() => { $('clearConfirm').hidden = true; $('out').hidden = true; renderCase(); render(); if (e.detail === 0) $('cTitle').focus(); }); });

  // Phone bottom sheet: the same <aside> moves into a modal <dialog> while open, so its inputs and listeners come with it.
  const sheet = $('sheet'), bar = $('caseBar'), aside = document.querySelector('aside.case'), grid = document.querySelector('.grid');
  const putBack = () => { if (!sheet.open && aside.parentNode !== grid) grid.appendChild(aside); };
  bar.addEventListener('click', () => { sheet.appendChild(aside); sheet.showModal(); bar.setAttribute('aria-expanded', 'true'); $('sheetClose').focus(); });
  $('sheetClose').addEventListener('click', () => sheet.close());
  sheet.addEventListener('close', () => { bar.setAttribute('aria-expanded', 'false'); matchMedia('(prefers-reduced-motion: no-preference)').matches ? setTimeout(putBack, 240) : putBack(); });
  if (!('closedBy' in HTMLDialogElement.prototype)) sheet.addEventListener('click', e => {   // Safari: no closedby, so close on a backdrop tap here
    if (e.target !== sheet) return; const r = sheet.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) sheet.close(); });
  matchMedia('(max-width: 980px)').addEventListener('change', e => { if (!e.matches && sheet.open) { sheet.close(); putBack(); } });

  // A CVE added from KEV Watch writes ofk-case directly; reload it here and focus that entry's notes.
  document.addEventListener('toolkit:case-changed', e => {
    reloadCase();
    const d = e.detail || {}, ta = d.caseId === kase.id && [...document.querySelectorAll('#o-steps textarea')].find(x => x.dataset.id === d.stepId);
    if (ta && !document.getElementById('o-root').hidden) { if (matchMedia('(max-width: 980px)').matches && !sheet.open) $('caseBar').click(); ta.scrollIntoView({ block: 'center' }); ta.focus(); }
  });

  renderCase(); render();
  document.getElementById('o-root').classList.remove('booting');
};
