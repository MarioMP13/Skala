'use strict';

(function (G) {
  const DAYS = [[1, 'Lunes'], [2, 'Martes'], [3, 'Miércoles'], [4, 'Jueves'], [5, 'Viernes'], [6, 'Sábado'], [0, 'Domingo']];

  function backupInfo() {
    if (!G.data.lastBackup) return G.data.sessions.length ? 'Nunca has hecho una copia.' : 'Todavía no hay datos que copiar.';
    const days = G.daysBetween(G.data.lastBackup.slice(0, 10), G.today());
    const when = days <= 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`;
    return `Última copia: ${when}.`;
  }

  function render(main) {
    const standalone = window.matchMedia('(display-mode: standalone)').matches;
    const needsBackup = G.data.sessions.length && (!G.data.lastBackup || G.daysBetween(G.data.lastBackup.slice(0, 10), G.today()) > 30);

    main.innerHTML = `
      <div class="stack-lg settings">
        <section>
          <h3 class="sec-title">Plan semanal</h3>
          <div class="card list-card">
            ${DAYS.map(([d, name]) => `
              <label class="set-row">
                <span>${name}</span>
                <select data-wd="${d}">
                  <option value="">Descanso</option>
                  ${G.data.templates.map(t => `<option value="${G.esc(t.id)}" ${G.data.weekPlan[d] === t.id ? 'selected' : ''}>${G.esc(t.name)}</option>`).join('')}
                </select>
              </label>`).join('')}
          </div>
          <p class="hint">Para cambiar un día concreto (por ejemplo, pasar el lunes al martes), tócalo en el calendario.</p>
        </section>

        <section>
          <h3 class="sec-title">Entrenamientos</h3>
          <div class="card list-card">
            ${G.data.templates.map(t => `
              <button type="button" class="set-row link-row" data-tpl="${G.esc(t.id)}">
                <span class="dot" style="background:${G.esc(t.color)}"></span>
                <span class="grow">${G.esc(t.name)}<small>${t.items.length} ${t.items.length === 1 ? 'ejercicio' : 'ejercicios'}</small></span>
                ${G.icon.chevron}
              </button>`).join('')}
            <button type="button" class="set-row link-row accent" id="s-newtpl">${G.icon.plus}<span class="grow">Nuevo entrenamiento</span></button>
          </div>
          <p class="hint">Son plantillas orientativas: ajusta series, cargas y descansos a tu nivel.</p>
        </section>

        <section>
          <h3 class="sec-title">Copia de seguridad</h3>
          <div class="card pad">
            <p class="${needsBackup ? 'warn' : 'muted'}">${backupInfo()} Tus datos solo están en este móvil: si borras los datos del navegador o cambias de teléfono, necesitarás una copia.</p>
            <div class="btn-grid">
              <button type="button" class="btn" id="s-export">${G.icon.download}<span>Descargar copia</span></button>
              ${navigator.canShare ? `<button type="button" class="btn" id="s-share">${G.icon.share}<span>Compartir copia</span></button>` : ''}
              <button type="button" class="btn" id="s-import">${G.icon.upload}<span>Restaurar copia</span></button>
              <button type="button" class="btn" id="s-csv">${G.icon.download}<span>Bloques en CSV</span></button>
            </div>
            <input type="file" id="s-file" accept=".json,application/json" hidden>
          </div>
        </section>

        <section>
          <h3 class="sec-title">Aplicación</h3>
          <div class="card list-card">
            ${G.installPrompt && !standalone ? `<button type="button" class="set-row link-row accent" id="s-install">${G.icon.download}<span class="grow">Instalar Gradear en este móvil</span></button>` : ''}
            <div class="set-row"><span>Instalada</span><span class="muted">${standalone ? 'Sí' : 'No (abierta en el navegador)'}</span></div>
            <div class="set-row"><span>Almacenamiento protegido</span><span class="muted" id="s-persist">…</span></div>
            <div class="set-row"><span>Versión</span><span class="muted">${G.VERSION}</span></div>
            <button type="button" class="set-row link-row danger" id="s-reset"><span class="grow">Borrar todos los datos</span></button>
          </div>
        </section>
      </div>`;

    const persistEl = main.querySelector('#s-persist');
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(p => { persistEl.textContent = p ? 'Sí' : 'No'; }).catch(() => { persistEl.textContent = '—'; });
    } else {
      persistEl.textContent = '—';
    }

    const root = main.firstElementChild;

    root.addEventListener('change', e => {
      const sel = e.target.closest('[data-wd]');
      if (sel) {
        G.data.weekPlan[sel.dataset.wd] = sel.value;
        G.save();
        G.views.calendario.reset();
        G.toast('Plan semanal actualizado');
      }
      if (e.target.id === 's-file') importFile(e.target);
    });

    root.addEventListener('click', async e => {
      const t = e.target;
      const tpl = t.closest('[data-tpl]');
      if (tpl) { editTemplate(G.template(tpl.dataset.tpl)); return; }
      if (t.closest('#s-newtpl')) { editTemplate(null); return; }
      if (t.closest('#s-export')) { exportBackup(false); return; }
      if (t.closest('#s-share')) { exportBackup(true); return; }
      if (t.closest('#s-import')) { root.querySelector('#s-file').click(); return; }
      if (t.closest('#s-csv')) {
        G.download(`gradear-bloques-${G.today()}.csv`, G.blocksCSV(), 'text/csv;charset=utf-8');
        return;
      }
      if (t.closest('#s-install') && G.installPrompt) {
        G.installPrompt.prompt();
        await G.installPrompt.userChoice.catch(() => null);
        G.installPrompt = null;
        G.refresh();
        return;
      }
      if (t.closest('#s-reset')) {
        const ok = await G.confirm({
          title: '¿Borrar todos los datos?',
          text: 'Se eliminarán todas tus sesiones, bloques y plantillas de este móvil. Haz antes una copia si quieres conservarlos.',
          ok: 'Borrar todo',
          danger: true,
        });
        if (!ok) return;
        G.resetData();
        G.views.calendario.reset();
        G.refresh();
        G.toast('Datos borrados');
      }
    });
  }

  async function exportBackup(share) {
    const name = `gradear-copia-${G.today()}.json`;
    const prev = G.data.lastBackup;
    G.data.lastBackup = new Date().toISOString();
    const text = G.exportData();

    if (share) {
      const file = new File([text], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Copia de Gradear' });
          G.save();
          G.refresh();
        } catch (err) {
          G.data.lastBackup = prev;
          if (err.name !== 'AbortError') G.toast('No se pudo compartir');
        }
        return;
      }
    }
    G.download(name, text, 'application/json');
    G.save();
    G.refresh();
    G.toast('Copia descargada');
  }

  function importFile(input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      let data;
      try { data = G.parseBackup(String(reader.result)); } catch (err) { G.toast(err.message); return; }
      const ok = await G.confirm({
        title: '¿Restaurar esta copia?',
        text: `La copia tiene ${data.sessions.length} sesiones. Sustituirá a los datos actuales (${G.data.sessions.length} sesiones).`,
        ok: 'Restaurar',
      });
      if (!ok) return;
      G.replaceData(data);
      G.draft.clear();
      G.views.calendario.reset();
      G.refresh();
      G.toast('Copia restaurada');
    };
    reader.onerror = () => G.toast('No se pudo leer el archivo');
    reader.readAsText(file);
  }

  function editTemplate(t) {
    const isNew = !t;
    const tpl = t ? G.clone(t) : {
      id: `t-${G.uid()}`, name: '', color: G.TEMPLATE_COLORS[G.data.templates.length % G.TEMPLATE_COLORS.length], items: [],
    };
    const sh = G.openSheet({ title: isNew ? 'Nuevo entrenamiento' : 'Editar entrenamiento', auto: true });
    sh.onClose = () => G.refresh();

    sh.body.innerHTML = `
      <div class="form">
        <label class="field"><span>Nombre</span><input type="text" class="input" id="t-name" maxlength="60" value="${G.esc(tpl.name)}" placeholder="Ej.: Bloque · Fuerza y límite"></label>
        <div class="field"><span>Color</span>
          <div class="swatches">${G.TEMPLATE_COLORS.map(c => `<button type="button" class="swatch ${c === tpl.color ? 'on' : ''}" data-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}</div>
        </div>
        <label class="field"><span>Ejercicios (uno por línea)</span>
          <textarea id="t-items" rows="9" placeholder="Calentamiento: 10 min de movilidad&#10;Multipresa: 6 × 10 s en 20 mm">${G.esc(tpl.items.join('\n'))}</textarea>
        </label>
        <p class="hint">Lo que escribas antes de «:» aparecerá como etiqueta en el calendario.</p>
      </div>`;
    sh.foot.innerHTML = `
      ${isNew ? '' : '<button type="button" class="btn danger" id="t-del">Eliminar</button>'}
      <button type="button" class="btn primary grow" id="t-save">Guardar</button>`;

    sh.body.addEventListener('click', e => {
      const sw = e.target.closest('[data-color]');
      if (!sw) return;
      tpl.color = sw.dataset.color;
      sh.body.querySelectorAll('[data-color]').forEach(b => b.classList.toggle('on', b === sw));
    });

    sh.foot.addEventListener('click', async e => {
      if (e.target.closest('#t-save')) {
        tpl.name = sh.body.querySelector('#t-name').value.trim();
        tpl.items = sh.body.querySelector('#t-items').value.split('\n').map(l => l.trim()).filter(Boolean);
        if (!tpl.name) { G.toast('Ponle un nombre'); return; }
        const i = G.data.templates.findIndex(x => x.id === tpl.id);
        if (i >= 0) G.data.templates[i] = tpl; else G.data.templates.push(tpl);
        G.save();
        await sh.close();
        G.toast('Entrenamiento guardado');
      } else if (e.target.closest('#t-del')) {
        const ok = await G.confirm({
          title: `¿Eliminar «${tpl.name}»?`,
          text: 'Los días del plan que lo usen pasarán a descanso. Las sesiones ya registradas se conservan.',
          ok: 'Eliminar',
          danger: true,
        });
        if (!ok) return;
        G.data.templates = G.data.templates.filter(x => x.id !== tpl.id);
        Object.keys(G.data.weekPlan).forEach(k => { if (G.data.weekPlan[k] === tpl.id) G.data.weekPlan[k] = ''; });
        Object.keys(G.data.overrides).forEach(k => { if (G.data.overrides[k] === tpl.id) delete G.data.overrides[k]; });
        G.save();
        await sh.close();
        G.toast('Entrenamiento eliminado');
      }
    });
  }

  G.views = G.views || {};
  G.views.ajustes = { title: 'Ajustes', render };
})(window.G);
