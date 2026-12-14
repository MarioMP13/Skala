'use strict';

(function (G) {
  let pyrPeriod = '90';
  let strengthType = 'multipresa';

  const weeksBack = n => {
    const m = G.mondayOf(G.today());
    return Array.from({ length: n }, (_, i) => G.addDays(m, -7 * (n - 1 - i)));
  };
  const monthsBack = n => {
    const d = G.parse(G.today());
    return Array.from({ length: n }, (_, i) => G.iso(new Date(d.getFullYear(), d.getMonth() - (n - 1 - i), 1)));
  };

  const card = (title, sub, body, extra = '') => `
    <section class="card chart-card">
      <div class="cc-head"><h3>${title}</h3>${extra}</div>
      ${sub ? `<p class="cc-sub">${sub}</p>` : ''}
      ${body}
    </section>`;

  const kpi = (label, value, sub) => `
    <div class="kpi"><span>${G.esc(label)}</span><b>${G.esc(value)}</b>${sub ? `<small>${G.esc(sub)}</small>` : ''}</div>`;

  const segHTML = (name, opts, value) => `
    <div class="seg xs" data-seg="${name}">
      ${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${v === value ? 'on' : ''}">${l}</button>`).join('')}
    </div>`;

  const noData = msg => `<p class="empty-sm">${msg}</p>`;

  function niceTicks(min, max) {
    const range = Math.max(1, max - min);
    const step = range <= 4 ? 1 : range <= 10 ? 2 : range <= 25 ? 5 : 10;
    const lo = Math.floor(min / step) * step;
    let hi = Math.ceil(max / step) * step;
    if (hi === lo) hi = lo + step;
    const ticks = [];
    for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
    return { lo, hi, ticks };
  }

  function render(main) {
    const t = G.today();
    const S = G.data.sessions;
    const byDate = G.sessionsByDate();
    const all = S.flatMap(s => s.blocks.map(b => Object.assign({ date: s.date }, b)));
    const sends = all.filter(G.isSend);
    const since90 = G.addDays(t, -89);
    const since28 = G.addDays(t, -27);
    const sends90 = sends.filter(b => b.date >= since90);

    // ---- Indicadores ----
    let planned = 0, plannedDone = 0;
    const from28 = since28 > G.data.startDate ? since28 : G.data.startDate;
    for (let d = from28; d <= t; d = G.addDays(d, 1)) {
      if (G.planFor(d)) { planned++; if (byDate[d]) plannedDone++; }
    }
    const sess28 = S.filter(s => s.date >= since28);
    const blocks28 = all.filter(b => b.date >= since28);

    const kpis = `
      <div class="kpis">
        ${kpi('Grado máx.', G.maxGrade(sends) || '—', sends90.length ? `90 días: ${G.maxGrade(sends90)}` : '')}
        ${kpi('Flash máx.', G.maxGrade(sends.filter(G.isFlash)) || '—', sends90.some(G.isFlash) ? `90 días: ${G.maxGrade(sends90.filter(G.isFlash))}` : '')}
        ${kpi('Sesiones · 4 sem.', sess28.length, planned ? `${plannedDone} de ${planned} planificadas` : '')}
        ${kpi('Bloques · 4 sem.', blocks28.length, blocks28.length ? `${blocks28.filter(G.isSend).length} encadenados` : '')}
      </div>`;

    // ---- Volumen semanal ----
    const weeks = weeksBack(12);
    const wIndex = date => weeks.indexOf(G.mondayOf(date));
    const order = ['encadenado', 'flash', 'avista', 'proyecto'];
    const series = order.map(id => ({ id, color: G.result(id).color, values: weeks.map(() => 0) }));
    all.forEach(b => {
      const i = wIndex(b.date);
      if (i >= 0) series[order.indexOf(G.result(b.result).id)].values[i]++;
    });
    const wLabels = weeks.map(m => G.fmt.dayMonth(m));
    const volume = card('Bloques por semana', 'Últimas 12 semanas',
      G.chart.bars({ labels: wLabels, series }) +
      `<div class="legend">${order.map(id => `<span><i style="background:${G.result(id).color}"></i>${G.result(id).label}</span>`).join('')}</div>`);

    // ---- Carga semanal ----
    const loads = weeks.map(() => 0);
    S.forEach(s => {
      const i = wIndex(s.date);
      if (i >= 0 && s.duration && s.rpe) loads[i] += s.duration * s.rpe;
    });
    const load = card('Carga semanal', 'Duración (min) × RPE de cada sesión. Evita subidas bruscas de una semana a otra.',
      loads.some(Boolean)
        ? G.chart.bars({ labels: wLabels, series: [{ color: '#5b9dff', values: loads }], fmt: v => (v >= 1000 ? `${G.fmt.num(v / 1000)}k` : v) })
        : noData('Indica duración y RPE al guardar tus sesiones para ver la carga.'));

    // ---- Grado máximo por mes ----
    let months = monthsBack(12);
    const maxOfMonth = m => {
      const key = m.slice(0, 7);
      const g = G.maxGrade(sends.filter(b => b.date.slice(0, 7) === key));
      return g ? G.gradeIndex(g) : null;
    };
    const firstWithData = months.findIndex(m => maxOfMonth(m) != null);
    if (firstWithData > 0) months = months.slice(Math.min(firstWithData, months.length - 4));
    const mValues = months.map(maxOfMonth);
    const present = mValues.filter(v => v != null);
    let gradeChart = noData('Todavía no hay bloques encadenados.');
    if (present.length) {
      const lo = Math.max(0, Math.min(...present) - 1);
      const hi = Math.min(G.GRADES.length - 1, Math.max(...present) + 1);
      const step = Math.max(1, Math.ceil((hi - lo) / 4));
      const ticks = [];
      for (let v = lo; v <= hi; v += step) ticks.push(v);
      gradeChart = G.chart.line({
        labels: months.map(m => G.fmt.month(m)), values: mValues, yMin: lo, yMax: hi, ticks,
        tickLabel: v => G.GRADES[v] || '', color: '#ff7a45',
      });
    }
    const gradeCard = card('Grado máximo por mes', 'Mejor bloque encadenado de cada mes', gradeChart);

    // ---- Pirámide ----
    const pyrSends = pyrPeriod === 'all' ? sends : sends90;
    let pyramid = noData('Sin bloques encadenados en este periodo.');
    if (pyrSends.length) {
      const counts = {};
      pyrSends.forEach(b => {
        const c = counts[b.grade] = counts[b.grade] || { encadenado: 0, flash: 0, avista: 0, total: 0 };
        c[b.result]++;
        c.total++;
      });
      const top = G.gradeIndex(G.maxGrade(pyrSends));
      const rows = [];
      for (let i = top; i >= 0 && i > top - 8; i--) rows.push(G.GRADES[i]);
      const maxCount = Math.max(...rows.map(g => (counts[g] ? counts[g].total : 0)));
      pyramid = `<div class="pyr">${rows.map(g => {
        const c = counts[g] || { total: 0 };
        const segs = ['encadenado', 'flash', 'avista']
          .filter(id => c[id])
          .map(id => `<i style="flex:${c[id]};background:${G.result(id).color}"></i>`).join('');
        return `
          <div class="pyr-row">
            <span class="pyr-g">${g}</span>
            <div class="pyr-track"><div class="pyr-bar" style="width:${c.total ? Math.max(4, (c.total / maxCount) * 100) : 0}%">${segs}</div></div>
            <span class="pyr-n">${c.total || ''}</span>
          </div>`;
      }).join('')}</div>`;
    }
    const pyrCard = card('Pirámide de grados', 'Bloques encadenados por grado', pyramid,
      segHTML('pyr', [['90', '90 días'], ['all', 'Todo']], pyrPeriod));

    // ---- Top 10 ----
    const since365 = G.addDays(t, -364);
    const rank = { avista: 0, flash: 1, encadenado: 2 };
    const top10 = sends.filter(b => b.date >= since365).sort((a, b) =>
      (G.gradeIndex(b.grade) - G.gradeIndex(a.grade)) || (rank[a.result] - rank[b.result]) || (a.date < b.date ? 1 : -1)
    ).slice(0, 10);
    const topCard = card('Top 10 · último año', '', top10.length
      ? `<ol class="top-list">${top10.map(b => `
          <li><b>${G.esc(b.grade)}</b><span style="color:${G.result(b.result).color}">${G.result(b.result).label}</span><span class="muted">${G.fmt.dayMonth(b.date)}</span></li>`).join('')}</ol>`
      : noData('Aquí aparecerán tus mejores encadenados.'));

    // ---- Fuerza ----
    const points = [];
    S.forEach(s => {
      const xs = s.exercises.filter(x => x.type === strengthType && x.load != null);
      if (!xs.length) return;
      const best = xs.reduce((a, x) => (x.load > a.load ? x : a));
      points.push({ date: s.date, load: best.load, edge: best.edge });
    });
    let strength = noData(strengthType === 'multipresa'
      ? 'Registra suspensiones en multipresa indicando el lastre para ver tu evolución.'
      : 'Registra dominadas indicando el lastre para ver tu evolución.');
    if (points.length) {
      const last = points.slice(-16);
      const vals = last.map(p => p.load);
      const { lo, hi, ticks } = niceTicks(Math.min(...vals), Math.max(...vals));
      const best = points.reduce((a, p) => (p.load > a.load ? p : a));
      strength = G.chart.line({
        labels: last.map(p => G.fmt.dayMonth(p.date)), values: vals, yMin: lo, yMax: hi, ticks,
        tickLabel: v => `${v > 0 ? '+' : ''}${G.fmt.num(v)}`, color: '#3ecf8e', pointLabels: last.length <= 8,
      }) + `<p class="cc-foot">Mejor marca: <b>${best.load > 0 ? '+' : ''}${G.fmt.num(best.load)} kg</b>${best.edge ? ` en ${G.fmt.num(best.edge)} mm` : ''} · ${G.fmt.dayMonth(best.date)}</p>`;
    }
    const strengthCard = card('Fuerza', 'Lastre máximo por sesión (kg)', strength,
      segHTML('str', [['multipresa', 'Multipresa'], ['dominadas', 'Dominadas']], strengthType));

    // ---- Constancia ----
    const start = G.addDays(G.mondayOf(t), -7 * 15);
    let hp = 0, hd = 0;
    const cells = Array.from({ length: 16 * 7 }, (_, i) => {
      const d = G.addDays(start, i);
      const plan = G.planFor(d);
      let cls = '';
      if (d > t) cls = plan ? 'fut' : 'empty';
      else if (byDate[d]) { cls = 'done'; if (plan) { hp++; hd++; } }
      else if (plan) { cls = 'miss'; hp++; }
      if (d === t) cls += ' is-today';
      return `<i class="${cls}" title="${G.fmt.dayMonth(d)}"></i>`;
    }).join('');
    const heatCard = card('Constancia', hp ? `Has cumplido ${hd} de ${hp} días planificados en las últimas 16 semanas (${Math.round((hd / hp) * 100)}%).` : 'Últimas 16 semanas', `
      <div class="heat-wrap">
        <div class="heat-days"><span>L</span><span></span><span>X</span><span></span><span>V</span><span></span><span>D</span></div>
        <div class="heat">${cells}</div>
      </div>
      <div class="legend">
        <span><i class="h done"></i>Entrenado</span>
        <span><i class="h miss"></i>Planificado sin registrar</span>
        <span><i class="h fut"></i>Próximo</span>
      </div>`);

    main.innerHTML = `
      <div class="stack-lg">
        ${S.length ? '' : `<div class="empty"><p><b>Aún no hay sesiones.</b></p><p class="muted">Registra tu primera sesión con el botón + y aquí verás tu evolución.</p></div>`}
        ${kpis}
        ${gradeCard}
        ${pyrCard}
        ${volume}
        ${load}
        ${strengthCard}
        ${topCard}
        ${heatCard}
      </div>`;

    main.firstElementChild.addEventListener('click', e => {
      const b = e.target.closest('[data-seg] [data-v]');
      if (!b) return;
      if (b.parentElement.dataset.seg === 'pyr') pyrPeriod = b.dataset.v;
      else strengthType = b.dataset.v;
      G.refresh();
    });
  }

  G.views = G.views || {};
  G.views.progreso = { title: 'Progreso', render };
})(window.G);
