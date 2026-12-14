'use strict';

(function (G) {
  let period = '90';
  let filter = 'all';

  const PERIODS = [['30', '30 días'], ['90', '90 días'], ['365', '1 año'], ['all', 'Todo']];
  const FILTERS = [['all', 'Todos'], ['send', 'Encadenados'], ['proyecto', 'Proyectos']];

  const seg = (name, opts, value) => `
    <div class="seg sm" data-seg="${name}">
      ${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${v === value ? 'on' : ''}">${l}</button>`).join('')}
    </div>`;

  const stat = (value, label) => `<div class="stat"><b>${G.esc(value)}</b><span>${G.esc(label)}</span></div>`;

  function render(main) {
    const since = period === 'all' ? '' : G.addDays(G.today(), -(Number(period) - 1));
    const sessions = G.data.sessions.filter(s => s.blocks.length && (!since || s.date >= since)).reverse();
    const blocks = sessions.flatMap(s => s.blocks);
    const sends = blocks.filter(G.isSend);
    const flashes = sends.filter(G.isFlash);
    const keep = b => filter === 'all' || (filter === 'send' ? G.isSend(b) : !G.isSend(b));

    const groups = sessions.map(s => {
      const bs = s.blocks.filter(keep);
      if (!bs.length) return '';
      return `
        <div class="card bgroup" data-sess="${G.esc(s.id)}" style="--c:${G.esc(G.sessionColor(s))}">
          <div class="card-top">
            <span class="card-name">${G.esc(G.fmt.dow(s.date))} ${G.esc(G.fmt.dayMonth(s.date))}</span>
            <span class="muted small">${G.esc(G.sessionName(s))}</span>
          </div>
          <div class="bchips">
            ${bs.map(b => {
              const r = G.result(b.result);
              return `<span class="bchip" style="--rc:${r.color}" title="${G.esc(r.label)}">${G.esc(b.grade)}${b.attempts > 1 ? `<i>${b.attempts}</i>` : ''}</span>`;
            }).join('')}
          </div>
        </div>`;
    }).join('');

    main.innerHTML = `
      <div class="stack-lg">
        <div class="stack">
          ${seg('period', PERIODS, period)}
          ${seg('filter', FILTERS, filter)}
        </div>
        <div class="stats4">
          ${stat(blocks.length, 'Bloques')}
          ${stat(sends.length, 'Encadenados')}
          ${stat(sends.length ? `${Math.round((flashes.length / sends.length) * 100)}%` : '—', 'Flash / a vista')}
          ${stat(G.maxGrade(sends) || '—', 'Grado máx.')}
        </div>
        <div class="legend">
          ${G.RESULTS.map(r => `<span><i style="background:${r.color}"></i>${r.label}</span>`).join('')}
          <span class="muted">Número pequeño = intentos</span>
        </div>
        <div class="stack">
          ${groups || `<div class="empty">
              <p><b>Aún no hay bloques en este periodo.</b></p>
              <p class="muted">Registra una sesión con el botón + y pulsa «Registrar bloques».</p>
            </div>`}
        </div>
      </div>`;

    main.firstElementChild.addEventListener('click', e => {
      const b = e.target.closest('[data-seg] [data-v]');
      if (b) {
        const which = b.parentElement.dataset.seg;
        if (which === 'period') period = b.dataset.v; else filter = b.dataset.v;
        render(main);
        return;
      }
      const card = e.target.closest('[data-sess]');
      if (card) {
        const s = G.data.sessions.find(x => x.id === card.dataset.sess);
        if (s) G.openSessionEditor({ session: s });
      }
    });
  }

  G.views = G.views || {};
  G.views.bloques = { title: 'Bloques', render };
})(window.G);
