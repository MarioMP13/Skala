'use strict';

(function (G) {
  const niceMax = v => {
    if (v <= 4) return Math.max(1, Math.ceil(v));
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return m * p;
  };
  const r1 = n => Math.round(n * 10) / 10;

  G.chart = {};

  // Barras (opcionalmente apiladas). series: [{ values: [], color }]
  G.chart.bars = ({ labels, series, w = 340, h = 160, fmt = v => v }) => {
    const padL = 32, padR = 6, padT = 10, padB = 22;
    const n = labels.length;
    const iw = w - padL - padR, ih = h - padT - padB;
    const totals = labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] || 0), 0));
    const max = niceMax(Math.max(1, ...totals));
    const y = v => padT + ih - (v / max) * ih;
    const cw = iw / n, bw = Math.min(20, cw * 0.62);
    let out = '';

    [0, max / 2, max].filter((t, i) => i !== 1 || Number.isInteger(t)).forEach(t => {
      out += `<line x1="${padL}" x2="${w - padR}" y1="${r1(y(t))}" y2="${r1(y(t))}" class="grid"/>`;
      out += `<text x="${padL - 6}" y="${r1(y(t) + 3.5)}" class="ax" text-anchor="end">${G.esc(fmt(t))}</text>`;
    });

    const every = Math.ceil(n / 6);
    labels.forEach((lab, i) => {
      const x = padL + cw * i + (cw - bw) / 2;
      let acc = 0;
      series.forEach(s => {
        const v = s.values[i] || 0;
        if (!v) return;
        const top = y(acc + v), bottom = y(acc);
        out += `<rect x="${r1(x)}" y="${r1(top)}" width="${r1(bw)}" height="${r1(Math.max(0.5, bottom - top))}" rx="2" style="fill:${s.color}"/>`;
        acc += v;
      });
      if ((n - 1 - i) % every === 0) {
        out += `<text x="${r1(x + bw / 2)}" y="${h - 6}" class="ax" text-anchor="middle">${G.esc(lab)}</text>`;
      }
    });
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img">${out}</svg>`;
  };

  // Línea. values puede contener null (sin dato).
  G.chart.line = ({ labels, values, w = 340, h = 170, yMin, yMax, ticks, tickLabel = v => v, color = '#ff7a45', pointLabels = false }) => {
    const padL = 36, padR = 12, padT = 14, padB = 22;
    const n = labels.length;
    const iw = w - padL - padR, ih = h - padT - padB;
    const span = (yMax - yMin) || 1;
    const x = i => padL + (n === 1 ? iw / 2 : (iw * i) / (n - 1));
    const y = v => padT + ih - ((v - yMin) / span) * ih;
    let out = '';

    ticks.forEach(t => {
      out += `<line x1="${padL}" x2="${w - padR}" y1="${r1(y(t))}" y2="${r1(y(t))}" class="grid"/>`;
      out += `<text x="${padL - 6}" y="${r1(y(t) + 3.5)}" class="ax" text-anchor="end">${G.esc(tickLabel(t))}</text>`;
    });

    const pts = values.map((v, i) => (v == null ? null : [x(i), y(v), v])).filter(Boolean);
    if (pts.length > 1) {
      out += `<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`).join(' ')}" style="fill:none;stroke:${color};stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round"/>`;
    }
    pts.forEach(p => {
      out += `<circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="3.4" style="fill:var(--bg);stroke:${color};stroke-width:2"/>`;
      if (pointLabels) out += `<text x="${r1(p[0])}" y="${r1(p[1] - 8)}" class="ax strong" text-anchor="middle">${G.esc(tickLabel(p[2]))}</text>`;
    });

    const every = Math.ceil(n / 6);
    labels.forEach((lab, i) => {
      if ((n - 1 - i) % every === 0) out += `<text x="${r1(x(i))}" y="${h - 6}" class="ax" text-anchor="middle">${G.esc(lab)}</text>`;
    });
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img">${out}</svg>`;
  };
})(window.G);
