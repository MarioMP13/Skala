'use strict';

(function (G) {
  const STEP_WEEKS = 4;
  let from = null;   // lunes de la primera semana mostrada
  let to = null;     // domingo de la última semana mostrada
  let byDate = {};
  let observer = null;
  let autoLoad = false;

  function earliest() {
    let e = G.data.startDate;
    const first = G.data.sessions[0];
    if (first && first.date < e) e = first.date;
    return G.mondayOf(e);
  }

  function resetRange() {
    const t = G.today();
    const thisMonday = G.mondayOf(t);
    from = G.mondayOf(G.addDays(t, -14));
    const e = earliest();
    if (from < e) from = e < thisMonday ? e : thisMonday;
    to = G.addDays(G.mondayOf(G.addDays(t, 7 * 8)), 6);
  }

  function dayHTML(d) {
    const t = G.today();
    const sessions = byDate[d] || [];
    const tpl = G.template(G.planFor(d));
    const cls = ['day'];
    if (d === t) cls.push('today'); else if (d < t) cls.push('past');

    let body;
    if (sessions.length) {
      body = sessions.map(G.sessionCardHTML).join('');
    } else if (tpl) {
      const missed = d < t;
      const pill = missed ? '<span class="pill">No registrado</span>' : d === t ? '<span class="pill accent">Hoy</span>' : '';
      body = `
        <div class="card plan-card ${missed ? 'missed' : ''}" style="--c:${G.esc(tpl.color)}">
          <div class="card-top"><span class="card-name">${G.esc(tpl.name)}</span>${pill}</div>
          ${missed ? '' : `<div class="tags">${tpl.items.map(i => `<span class="tag">${G.esc(G.itemTitle(i))}</span>`).join('')}</div>`}
        </div>`;
    } else {
      body = `<div class="rest">${d === t ? 'Hoy · descanso' : 'Descanso'}</div>`;
    }

    const date = G.parse(d);
    const mon = date.getDate() === 1 ? `<span class="mon">${G.fmt.month(d)}</span>` : '';
    return `
      <div class="${cls.join(' ')}" data-day="${d}">
        <div class="day-date"><span class="dow">${G.fmt.dow(d)}</span><span class="dnum">${date.getDate()}</span>${mon}</div>
        <div class="day-body">${body}</div>
      </div>`;
  }

  function weekHTML(monday) {
    const t = G.today();
    const days = Array.from({ length: 7 }, (_, i) => G.addDays(monday, i));
    let planned = 0, done = 0;
    days.forEach(d => {
      if (d > t || !G.planFor(d)) return;
      planned++;
      if (byDate[d]) done++;
    });
    const label = monday === G.mondayOf(t)
      ? 'Esta semana'
      : `${G.fmt.dayMonth(monday)} – ${G.fmt.dayMonth(days[6])}`;
    const adh = planned ? `<span class="adh ${done === planned ? 'full' : ''}">${done}/${planned} hechas</span>` : '';
    return `
      <section class="week" data-week="${monday}">
        <div class="week-head"><span>${label}</span>${adh}</div>
        ${days.map(dayHTML).join('')}
      </section>`;
  }

  function weeksHTML(a, b) {
    let html = '';
    for (let m = a; m <= b; m = G.addDays(m, 7)) html += weekHTML(m);
    return html;
  }

  function updatePrevButton(main) {
    const btn = main.querySelector('#c-prev');
    const end = from <= earliest();
    btn.hidden = end;
    main.querySelector('#c-start').hidden = !end;
  }

  function prepend(main) {
    const e = earliest();
    if (from <= e) return;
    const old = from;
    from = G.addDays(from, -7 * STEP_WEEKS);
    if (from < e) from = e;
    const before = document.documentElement.scrollHeight;
    main.querySelector('#c-weeks').insertAdjacentHTML('afterbegin', weeksHTML(from, G.addDays(old, -7)));
    window.scrollBy(0, document.documentElement.scrollHeight - before);
    updatePrevButton(main);
  }

  function append(main) {
    const old = to;
    to = G.addDays(to, 7 * STEP_WEEKS);
    main.querySelector('#c-weeks').insertAdjacentHTML('beforeend', weeksHTML(G.addDays(old, 1), G.mondayOf(to)));
  }

  function scrollToToday(smooth) {
    const el = document.querySelector('#c-weeks .day.today');
    if (!el) return;
    const week = el.closest('.week');
    const first = week.querySelector('.day');
    const target = first === el ? week : el;
    target.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
  }

  function render(main) {
    if (!from || G.today() > to) resetRange();
    byDate = G.sessionsByDate();
    main.innerHTML = `
      <div class="cal">
        <button type="button" class="btn ghost load-btn" id="c-prev">Ver semanas anteriores</button>
        <p class="cal-start" id="c-start" hidden>Inicio de tu registro</p>
        <div id="c-weeks">${weeksHTML(from, G.mondayOf(to))}</div>
        <button type="button" class="btn ghost load-btn" id="c-next">Ver más semanas</button>
      </div>`;
    updatePrevButton(main);

    main.querySelector('.cal').addEventListener('click', e => {
      if (e.target.closest('#c-prev')) { prepend(main); return; }
      if (e.target.closest('#c-next')) { append(main); return; }
      const day = e.target.closest('[data-day]');
      if (day) openDay(day.dataset.day);
    });

    if (observer) observer.disconnect();
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(entries => {
        if (autoLoad && entries.some(en => en.isIntersecting)) prepend(main);
      }, { rootMargin: '200px 0px 0px 0px' });
      observer.observe(main.querySelector('#c-prev'));
    }
  }

  // ---------- Hoja de detalle de un día ----------
  function openDay(iso) {
    const sh = G.openSheet({ title: G.fmt.long(iso), auto: true });
    sh.onClose = () => G.refresh();

    const draw = () => {
      const t = G.today();
      const tid = G.planFor(iso);
      const tpl = G.template(tid);
      const sessions = G.sessionsOn(iso);
      const base = G.basePlanFor(iso);
      const changed = G.hasOverride(iso) && tid !== base;
      const baseName = base ? G.template(base).name : 'Descanso';

      sh.body.innerHTML = `
        <label class="field">
          <span>Plan del día</span>
          <select id="d-plan">
            <option value="">Descanso</option>
            ${G.data.templates.map(x => `<option value="${G.esc(x.id)}" ${x.id === tid ? 'selected' : ''}>${G.esc(x.name)}</option>`).join('')}
          </select>
        </label>
        ${changed ? `<p class="hint">Cambiado respecto al plan semanal (${G.esc(baseName)}). <button type="button" class="link" id="d-reset">Restablecer</button></p>` : ''}
        ${tpl
          ? `<ol class="plan-items" style="--c:${G.esc(tpl.color)}">${tpl.items.map(i => `<li><b>${G.esc(G.itemTitle(i))}</b>${G.itemRest(i) ? `<span>${G.esc(G.itemRest(i))}</span>` : ''}</li>`).join('')}</ol>`
          : '<p class="muted pad-y">Día de descanso.</p>'}
        ${sessions.length ? `<div class="field"><span>Registrado</span><div class="stack">${sessions.map(G.sessionCardHTML).join('')}</div></div>` : ''}`;

      const canMove = tpl && !sessions.length && iso >= t;
      const canLog = iso <= t;
      sh.foot.innerHTML = [
        canMove ? '<button type="button" class="btn" id="d-move">Pasar a mañana</button>' : '',
        canLog ? `<button type="button" class="btn primary grow" id="d-log">${sessions.length ? 'Añadir otra sesión' : 'Registrar sesión'}</button>` : '',
      ].join('');
    };

    sh.body.addEventListener('change', e => {
      if (e.target.id === 'd-plan') { G.setPlanForDay(iso, e.target.value); draw(); }
    });

    sh.body.addEventListener('click', async e => {
      if (e.target.closest('#d-reset')) {
        delete G.data.overrides[iso];
        G.save();
        draw();
        return;
      }
      const card = e.target.closest('[data-sess]');
      if (card) {
        const s = G.data.sessions.find(x => x.id === card.dataset.sess);
        await sh.close();
        if (s) G.openSessionEditor({ session: s });
      }
    });

    sh.foot.addEventListener('click', async e => {
      if (e.target.closest('#d-log')) {
        await sh.close();
        G.openSessionEditor({ date: iso, templateId: G.planFor(iso) });
        return;
      }
      if (e.target.closest('#d-move')) {
        const tid = G.planFor(iso);
        const next = G.addDays(iso, 1);
        const nextTpl = G.template(G.planFor(next));
        if (nextTpl && nextTpl.id !== tid) {
          const ok = await G.confirm({
            title: 'Mañana ya tiene entrenamiento',
            text: `Se sustituirá «${nextTpl.name}» por «${G.template(tid).name}».`,
            ok: 'Sustituir',
          });
          if (!ok) return;
        }
        G.setPlanForDay(iso, '');
        G.setPlanForDay(next, tid);
        await sh.close();
        G.toast(`Movido a ${G.fmt.long(next).toLowerCase()}`);
      }
    });

    draw();
  }

  G.openDay = openDay;

  G.views = G.views || {};
  G.views.calendario = {
    title: 'Calendario',
    actions: () => `<button type="button" class="btn sm ghost" data-action="today">${G.icon.today}<span>Hoy</span></button>`,
    onAction: () => scrollToToday(true),
    render,
    afterShow: () => {
      autoLoad = false;
      scrollToToday(false);
      setTimeout(() => { autoLoad = true; }, 400);
    },
    reset: () => { from = null; },
  };
})(window.G);
