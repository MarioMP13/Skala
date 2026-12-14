'use strict';

(function (G) {
  const main = document.getElementById('view');
  const title = document.getElementById('view-title');
  const actions = document.getElementById('topbar-actions');
  const draftBar = document.getElementById('draft-bar');
  const fab = document.getElementById('fab');
  let current = 'calendario';
  let lastToday = G.today();

  function renderActions() {
    const v = G.views[current];
    actions.innerHTML = v.actions ? v.actions() : '';
  }

  function renderDraftBar() {
    const d = G.draft.get();
    document.body.classList.toggle('has-draft', !!d);
    if (!d) { draftBar.innerHTML = ''; return; }
    const n = d.s.blocks.length;
    const running = d.startedAt && d.s.date === G.today()
      ? G.fmt.duration(Math.max(1, Math.round((Date.now() - d.startedAt) / 60000)))
      : '';
    const info = [G.fmt.dayMonth(d.s.date), running, n ? `${n} ${n === 1 ? 'bloque' : 'bloques'}` : ''].filter(Boolean).join(' · ');
    draftBar.innerHTML = `
      <button type="button" class="draft-main" data-draft="resume">
        <span class="pulse"></span>
        <span class="draft-txt"><b>${d.isNew ? 'Sesión en curso' : 'Cambios sin guardar'}</b><small>${G.esc(info)}</small></span>
        <span class="draft-go">Continuar</span>
      </button>
      <button type="button" class="icon-btn" data-draft="discard" aria-label="Descartar">${G.icon.close}</button>`;
  }

  G.show = name => {
    current = name;
    document.querySelectorAll('.tabbar [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === name));
    title.textContent = G.views[name].title;
    renderActions();
    G.views[name].render(main);
    renderDraftBar();
    const v = G.views[name];
    if (v.afterShow) v.afterShow(main); else window.scrollTo(0, 0);
  };

  G.refresh = () => {
    const y = window.scrollY;
    renderActions();
    G.views[current].render(main);
    renderDraftBar();
    window.scrollTo(0, y);
  };

  document.querySelector('.tabbar').addEventListener('click', e => {
    const b = e.target.closest('[data-view]');
    if (b) G.show(b.dataset.view);
  });

  actions.addEventListener('click', e => {
    const b = e.target.closest('[data-action]');
    const v = G.views[current];
    if (b && v.onAction) v.onAction(b.dataset.action);
  });

  fab.addEventListener('click', () => G.openSessionEditor({ resume: !!G.draft.get() }));

  draftBar.addEventListener('click', async e => {
    const b = e.target.closest('[data-draft]');
    if (!b) return;
    if (b.dataset.draft === 'resume') { G.openSessionEditor({ resume: true }); return; }
    const ok = await G.confirm({ title: '¿Descartar la sesión sin guardar?', ok: 'Descartar', danger: true });
    if (!ok) return;
    G.draft.clear();
    G.refresh();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (G.today() !== lastToday) {
      lastToday = G.today();
      G.views.calendario.reset();
      G.refresh();
    } else {
      renderDraftBar();
    }
  });
  setInterval(() => { if (!document.hidden) renderDraftBar(); }, 60000);

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    G.installPrompt = e;
    if (current === 'ajustes') G.refresh();
  });

  // ---------- Arranque ----------
  G.fillIcons(document);
  fab.innerHTML = G.icon.plus;
  G.load();
  G.show('calendario');

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo offline */ });
  }
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }
})(window.G);
