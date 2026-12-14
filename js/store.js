'use strict';
window.G = window.G || {};

(function (G) {
  const KEY = 'gradear:data';
  const DRAFT_KEY = 'gradear:draft';
  const SCHEMA = 1;

  G.VERSION = '1.0.0';
  G.clone = o => JSON.parse(JSON.stringify(o));
  G.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- Fechas: siempre en hora local, formato YYYY-MM-DD ----------
  const pad = n => String(n).padStart(2, '0');
  G.iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  G.today = () => G.iso(new Date());
  G.parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  G.addDays = (s, n) => { const d = G.parse(s); d.setDate(d.getDate() + n); return G.iso(d); };
  G.weekday = s => G.parse(s).getDay();
  G.mondayOf = s => G.addDays(s, -((G.weekday(s) + 6) % 7));
  G.daysBetween = (a, b) => Math.round((G.parse(b) - G.parse(a)) / 86400000);

  const df = opts => new Intl.DateTimeFormat('es-ES', opts);
  const fDow = df({ weekday: 'short' });
  const fDayMonth = df({ day: 'numeric', month: 'short' });
  const fLong = df({ weekday: 'long', day: 'numeric', month: 'long' });
  const fMonth = df({ month: 'short' });
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const noDot = s => s.replace(/\./g, '');

  G.fmt = {
    dow: s => noDot(fDow.format(G.parse(s))),
    dayMonth: s => noDot(fDayMonth.format(G.parse(s))),
    long: s => cap(fLong.format(G.parse(s))),
    month: s => noDot(fMonth.format(G.parse(s))),
    duration: min => {
      if (min == null || min === '' || isNaN(min)) return '';
      min = Math.round(min);
      const h = Math.floor(min / 60), m = min % 60;
      if (!h) return `${m} min`;
      return m ? `${h} h ${pad(m)} min` : `${h} h`;
    },
    num: n => (Math.round(n * 10) / 10).toString().replace('.', ','),
  };

  // ---------- Catálogos ----------
  G.GRADES = ['3', '4', '4+', '5', '5+', '6A', '6A+', '6B', '6B+', '6C', '6C+', '7A', '7A+', '7B', '7B+',
    '7C', '7C+', '8A', '8A+', '8B', '8B+', '8C', '8C+', '9A'];
  G.gradeIndex = g => G.GRADES.indexOf(g);

  G.RESULTS = [
    { id: 'avista', label: 'A vista', short: 'AV', color: '#a78bfa' },
    { id: 'flash', label: 'Flash', short: 'FL', color: '#f5c84c' },
    { id: 'encadenado', label: 'Encadenado', short: 'EN', color: '#3ecf8e' },
    { id: 'proyecto', label: 'Proyecto', short: 'PR', color: '#6b7280' },
  ];
  G.result = id => G.RESULTS.find(r => r.id === id) || G.RESULTS[3];
  G.isSend = b => b.result !== 'proyecto';
  G.isFlash = b => b.result === 'flash' || b.result === 'avista';

  G.EXERCISES = [
    { id: 'multipresa', label: 'Multipresa', fields: ['sets', 'reps', 'secs', 'load', 'edge'] },
    { id: 'dominadas', label: 'Dominadas', fields: ['sets', 'reps', 'load'] },
    { id: 'campus', label: 'Campus', fields: ['sets', 'reps'] },
    { id: 'core', label: 'Core', fields: ['sets', 'reps', 'secs'] },
    { id: 'antagonistas', label: 'Antagonistas', fields: ['sets', 'reps', 'load'] },
    { id: 'otro', label: 'Otro', fields: ['sets', 'reps', 'secs', 'load'] },
  ];
  G.exercise = id => G.EXERCISES.find(x => x.id === id) || G.EXERCISES[G.EXERCISES.length - 1];

  G.TEMPLATE_COLORS = ['#ff7a45', '#3ecf8e', '#5b9dff', '#f5c84c', '#a78bfa', '#ef5d7a'];

  const DEFAULT_TEMPLATES = [
    {
      id: 't-fuerza', name: 'Bloque · Fuerza y límite', color: '#ff7a45', items: [
        'Calentamiento: 10 min de movilidad + 8–10 bloques fáciles subiendo de grado',
        'Multipresa: 6 suspensiones de 10 s en regleta de 20 mm, 3 min de descanso',
        'Bloque al límite: 4–6 bloques de tu grado máximo, 3–4 min de descanso entre pegues',
        'Dominadas: 4 series de 4–6 repeticiones',
        'Core: 3 × 30 s de hollow body + 3 × 8 elevaciones de piernas',
        'Vuelta a la calma: estiramientos de antebrazos y hombros',
      ],
    },
    {
      id: 't-volumen', name: 'Bloque · Volumen y resistencia', color: '#3ecf8e', items: [
        'Calentamiento: 10 min de movilidad + bloques fáciles progresivos',
        'Volumen técnico: 12–15 bloques 1–2 grados por debajo de tu máximo, cuidando los pies',
        '4×4: 4 bloques seguidos sin descanso × 4 series, 4 min de descanso entre series',
        'Antagonistas: 3 × 12 flexiones + 3 × 12 rotaciones externas con goma',
        'Vuelta a la calma: estiramientos',
      ],
    },
    {
      id: 't-casa', name: 'Dedos en casa (opcional)', color: '#5b9dff', items: [
        'Calentamiento: movilidad + suspensiones progresivas con los pies apoyados',
        'Multipresa: 5 suspensiones de 10 s en regleta de 20 mm, 3 min de descanso',
        'Dominadas: 3 series de 5',
        'Antagonistas: 3 × 12 flexiones',
      ],
    },
  ];

  G.itemTitle = s => s.split(':')[0].trim();
  G.itemRest = s => { const i = s.indexOf(':'); return i >= 0 ? s.slice(i + 1).trim() : ''; };

  // ---------- Estado ----------
  function defaults() {
    return {
      schema: SCHEMA,
      startDate: G.today(),
      templates: G.clone(DEFAULT_TEMPLATES),
      weekPlan: { 0: '', 1: 't-fuerza', 2: '', 3: '', 4: 't-volumen', 5: '', 6: '' },
      overrides: {},
      sessions: [],
      lastBackup: null,
    };
  }

  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

  function normalize(d) {
    const base = defaults();
    if (!isObj(d)) return base;
    const out = Object.assign(base, d);
    if (!Array.isArray(out.templates)) out.templates = base.templates;
    if (!isObj(out.weekPlan)) out.weekPlan = base.weekPlan;
    if (!isObj(out.overrides)) out.overrides = {};
    if (!Array.isArray(out.sessions)) out.sessions = [];
    if (typeof out.startDate !== 'string') out.startDate = G.today();
    out.templates.forEach(t => { if (!Array.isArray(t.items)) t.items = []; });
    out.sessions = out.sessions.filter(s => s && typeof s.date === 'string');
    out.sessions.forEach(s => {
      if (!s.id) s.id = G.uid();
      s.blocks = Array.isArray(s.blocks) ? s.blocks : [];
      s.exercises = Array.isArray(s.exercises) ? s.exercises : [];
      s.done = Array.isArray(s.done) ? s.done : [];
    });
    sortSessions(out.sessions);
    out.schema = SCHEMA;
    return out;
  }

  function sortSessions(arr) {
    arr.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0)));
  }

  G.load = () => {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) { raw = null; }
    G.data = normalize(raw);
    if (!raw) G.save();
  };

  G.save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(G.data));
      return true;
    } catch (e) {
      if (G.toast) G.toast('No se pudo guardar: el almacenamiento está lleno');
      return false;
    }
  };

  // ---------- Plantillas y plan ----------
  G.template = id => (id ? G.data.templates.find(t => t.id === id) : null) || null;

  G.basePlanFor = iso => {
    if (iso < G.data.startDate) return '';
    const id = G.data.weekPlan[G.weekday(iso)] || '';
    return G.template(id) ? id : '';
  };

  G.hasOverride = iso => Object.prototype.hasOwnProperty.call(G.data.overrides, iso);

  G.planFor = iso => {
    if (G.hasOverride(iso)) {
      const id = G.data.overrides[iso];
      return G.template(id) ? id : '';
    }
    return G.basePlanFor(iso);
  };

  G.setPlanForDay = (iso, id) => {
    if (id === G.basePlanFor(iso)) delete G.data.overrides[iso];
    else G.data.overrides[iso] = id;
    G.save();
  };

  // ---------- Sesiones ----------
  G.sessionsOn = iso => G.data.sessions.filter(s => s.date === iso);

  G.sessionsByDate = () => {
    const map = {};
    G.data.sessions.forEach(s => { (map[s.date] = map[s.date] || []).push(s); });
    return map;
  };

  G.upsertSession = s => {
    const arr = G.data.sessions;
    const i = arr.findIndex(x => x.id === s.id);
    if (i >= 0) arr[i] = s; else arr.push(s);
    sortSessions(arr);
    G.save();
  };

  G.deleteSession = id => {
    G.data.sessions = G.data.sessions.filter(s => s.id !== id);
    G.save();
  };

  G.sessionName = s => {
    const t = G.template(s.templateId);
    return t ? t.name : (s.templateName || 'Sesión libre');
  };

  G.sessionColor = s => {
    const t = G.template(s.templateId);
    return t ? t.color : (s.templateColor || '#9097a3');
  };

  G.maxGrade = blocks => {
    let best = -1;
    blocks.forEach(b => { const i = G.gradeIndex(b.grade); if (i > best) best = i; });
    return best >= 0 ? G.GRADES[best] : '';
  };

  G.sessionMeta = s => {
    const parts = [];
    if (s.duration) parts.push(G.fmt.duration(s.duration));
    if (s.rpe) parts.push(`RPE ${s.rpe}`);
    if (s.blocks.length) {
      parts.push(`${s.blocks.length} ${s.blocks.length === 1 ? 'bloque' : 'bloques'}`);
      const max = G.maxGrade(s.blocks.filter(G.isSend));
      if (max) parts.push(`máx ${max}`);
    }
    if (s.exercises.length) parts.push(`${s.exercises.length} ${s.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}`);
    return parts;
  };

  // ---------- Borrador de sesión (se guarda en cada cambio) ----------
  G.draft = {
    get() { try { return JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch (e) { return null; } },
    set(d) { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (e) { /* sin espacio */ } },
    clear() { localStorage.removeItem(DRAFT_KEY); },
  };

  // ---------- Copias de seguridad ----------
  G.exportData = () => JSON.stringify({
    app: 'gradear', schema: SCHEMA, exportedAt: new Date().toISOString(), data: G.data,
  }, null, 2);

  G.parseBackup = text => {
    let o;
    try { o = JSON.parse(text); } catch (e) { throw new Error('El archivo no es un JSON válido.'); }
    const d = o && o.app === 'gradear' ? o.data : null;
    if (!isObj(d) || !Array.isArray(d.sessions) || !Array.isArray(d.templates)) {
      throw new Error('El archivo no es una copia de Gradear.');
    }
    return normalize(d);
  };

  G.replaceData = d => { G.data = d; G.save(); };

  G.resetData = () => { G.data = defaults(); G.save(); G.draft.clear(); };

  const csvCell = v => {
    const s = v == null ? '' : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  G.blocksCSV = () => {
    const rows = [['fecha', 'sesion', 'grado', 'resultado', 'intentos', 'rpe_bloque', 'duracion_sesion_min', 'rpe_sesion']];
    G.data.sessions.forEach(s => s.blocks.forEach(b => rows.push([
      s.date, G.sessionName(s), b.grade, G.result(b.result).label, b.attempts, b.rpe, s.duration, s.rpe,
    ])));
    return '\ufeff' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
  };
})(window.G);
