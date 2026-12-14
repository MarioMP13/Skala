'use strict';

(function (G) {
  const FIELDS = {
    sets: 'Series',
    reps: 'Repeticiones',
    secs: 'Segundos',
    load: 'Lastre (kg)',
    edge: 'Regleta (mm)',
  };

  const parseNum = v => {
    if (v == null) return null;
    const s = String(v).trim().replace(',', '.');
    if (s === '') return null;
    const n = parseFloat(s);
    return isFinite(n) ? n : null;
  };

  G.exerciseSummary = x => {
    const p = [];
    const n = G.fmt.num;
    if (x.sets != null && (x.reps != null || x.secs != null)) {
      p.push(`${n(x.sets)} × ${x.reps != null ? `${n(x.reps)} reps` : `${n(x.secs)} s`}`);
      if (x.reps != null && x.secs != null) p.push(`${n(x.secs)} s`);
    } else {
      if (x.sets != null) p.push(`${n(x.sets)} series`);
      if (x.reps != null) p.push(`${n(x.reps)} reps`);
      if (x.secs != null) p.push(`${n(x.secs)} s`);
    }
    if (x.load != null) p.push(`${x.load > 0 ? '+' : ''}${n(x.load)} kg`);
    if (x.edge != null) p.push(`${n(x.edge)} mm`);
    if (x.note) p.push(x.note);
    return p.join(' · ');
  };

  function lastGradeUsed() {
    for (let i = G.data.sessions.length - 1; i >= 0; i--) {
      const b = G.data.sessions[i].blocks;
      if (b.length) return b[b.length - 1].grade;
    }
    return '6A';
  }

  function newDraft(opts) {
    const date = opts.date || G.today();
    const tid = opts.templateId !== undefined ? opts.templateId : G.planFor(date);
    return {
      isNew: true,
      startedAt: date === G.today() ? Date.now() : null,
      s: {
        id: G.uid(), date, templateId: tid || '', duration: null, rpe: null, notes: '',
        done: [], blocks: [], exercises: [], createdAt: Date.now(),
      },
    };
  }

  // opts: { resume } | { session } | { date, templateId }
  G.openSessionEditor = async (opts = {}) => {
    let draft = G.draft.get();

    if (opts.resume) {
      if (!draft) draft = newDraft({});
    } else if (draft && opts.session && draft.s.id === opts.session.id) {
      // Ya había cambios sin guardar de esta misma sesión: se retoman.
    } else {
      if (draft) {
        const n = draft.s.blocks.length;
        const ok = await G.confirm({
          title: 'Hay una sesión sin guardar',
          text: `Del ${G.fmt.long(draft.s.date).toLowerCase()}${n ? ` con ${n} ${n === 1 ? 'bloque' : 'bloques'}` : ''}. Si continúas, se descartará.`,
          ok: 'Descartar y continuar',
          danger: true,
        });
        if (!ok) return;
      }
      draft = opts.session
        ? { isNew: false, startedAt: null, s: G.clone(opts.session) }
        : newDraft(opts);
    }
    G.draft.set(draft);

    const s = draft.s;
    const persist = () => G.draft.set(draft);
    const ui = {
      grade: s.blocks.length ? s.blocks[s.blocks.length - 1].grade : lastGradeUsed(),
      result: 'flash',
      attempts: 1,
      brpe: '',
      editBlock: -1,
      showBlocks: s.blocks.length > 0,
      exType: 'multipresa',
      ex: {},
      editEx: -1,
      showEx: s.exercises.length > 0,
    };

    const sh = G.openSheet({ title: draft.isNew ? 'Nueva sesión' : 'Editar sesión' });
    sh.onClose = () => G.refresh();
    const $ = sel => sh.body.querySelector(sel);

    const tplOptions = () => {
      let html = '<option value="">Sesión libre</option>';
      html += G.data.templates.map(t => `<option value="${G.esc(t.id)}" ${t.id === s.templateId ? 'selected' : ''}>${G.esc(t.name)}</option>`).join('');
      if (s.templateId && !G.template(s.templateId)) {
        html += `<option value="${G.esc(s.templateId)}" selected>${G.esc(s.templateName || 'Plantilla eliminada')}</option>`;
      }
      return html;
    };

    sh.body.innerHTML = `
      <div class="form">
        <div class="row2">
          <label class="field"><span>Fecha</span><input type="date" id="f-date" value="${G.esc(s.date)}" required></label>
          <label class="field"><span>Entrenamiento</span><select id="f-tpl">${tplOptions()}</select></label>
        </div>
        <div id="f-check"></div>
        <div class="field">
          <span>Duración</span>
          <div class="dur-row">
            <div class="input-unit"><input type="text" inputmode="numeric" id="f-dur" placeholder="—" value="${s.duration != null ? s.duration : ''}"><i>min</i></div>
            <div class="chips">${[60, 90, 120].map(m => `<button type="button" class="chip" data-dur="${m}">${G.fmt.duration(m)}</button>`).join('')}</div>
          </div>
          <div id="f-elapsed-wrap"></div>
        </div>
        <div class="field">
          <span>Esfuerzo de la sesión (RPE)</span>
          <div class="seg seg-rpe" id="f-rpe"></div>
          <small class="hint">1 = muy suave · 10 = esfuerzo máximo</small>
        </div>
        <section class="sec" id="sec-blocks"></section>
        <section class="sec" id="sec-ex"></section>
        <label class="field"><span>Notas</span><textarea id="f-notes" rows="3" placeholder="Sensaciones, molestias, objetivos…">${G.esc(s.notes)}</textarea></label>
      </div>`;

    sh.foot.innerHTML = `
      ${draft.isNew ? '' : '<button type="button" class="btn danger" id="f-del">Eliminar</button>'}
      <button type="button" class="btn primary grow" id="f-save">Guardar sesión</button>`;

    // ---------- Partes de la hoja ----------
    function renderCheck() {
      const t = G.template(s.templateId);
      const el = $('#f-check');
      if (!t || !t.items.length) { el.innerHTML = ''; return; }
      el.innerHTML = `
        <div class="field">
          <span>Lo que toca</span>
          <div class="checklist">
            ${t.items.map((it, i) => `
              <label class="check">
                <input type="checkbox" data-check="${i}" ${s.done.includes(i) ? 'checked' : ''}>
                <span class="box">${G.icon.check}</span>
                <span class="txt"><b>${G.esc(G.itemTitle(it))}</b>${G.itemRest(it) ? ` ${G.esc(G.itemRest(it))}` : ''}</span>
              </label>`).join('')}
          </div>
        </div>`;
    }

    function renderElapsed() {
      const wrap = $('#f-elapsed-wrap');
      if (draft.startedAt && s.date === G.today()) {
        const min = Math.max(1, Math.round((Date.now() - draft.startedAt) / 60000));
        wrap.innerHTML = `<button type="button" class="link" id="f-elapsed">Usar el tiempo desde que empezaste: ${G.fmt.duration(min)}</button>`;
      } else {
        wrap.innerHTML = '';
      }
    }

    function renderRPE() {
      $('#f-rpe').innerHTML = Array.from({ length: 10 }, (_, i) => i + 1)
        .map(n => `<button type="button" data-rpe="${n}" class="${s.rpe === n ? 'on' : ''}">${n}</button>`).join('');
    }

    function blockRow(b, i) {
      const r = G.result(b.result);
      return `
        <div class="blk ${ui.editBlock === i ? 'sel' : ''}" data-bedit="${i}">
          <span class="blk-n">${i + 1}</span>
          <span class="blk-g">${G.esc(b.grade)}</span>
          <span class="blk-r" style="--rc:${r.color}">${r.label}</span>
          <span class="blk-m">${b.attempts} ${b.attempts === 1 ? 'intento' : 'intentos'}${b.rpe ? ` · RPE ${b.rpe}` : ''}</span>
          <button type="button" class="icon-btn sm" data-bdel="${i}" aria-label="Eliminar bloque">${G.icon.close}</button>
        </div>`;
    }

    function renderBlocks() {
      const el = $('#sec-blocks');
      if (!ui.showBlocks) {
        el.innerHTML = `<button type="button" class="btn ghost wide" id="b-open">${G.icon.plus}<span>Registrar bloques</span></button>`;
        return;
      }
      const sends = s.blocks.filter(G.isSend);
      const summary = s.blocks.length
        ? `${sends.length}/${s.blocks.length} encadenados${sends.length ? ` · máx ${G.maxGrade(sends)}` : ''}`
        : '';
      const editing = ui.editBlock >= 0;
      el.innerHTML = `
        <div class="sec-head"><h3>Bloques</h3><span class="muted">${summary}</span></div>
        <div class="list">${s.blocks.map(blockRow).join('') || '<p class="empty-sm">Añade los bloques según los vayas haciendo.</p>'}</div>
        <div class="add-box ${editing ? 'editing' : ''}">
          ${editing ? `<p class="hint">Editando el bloque ${ui.editBlock + 1}</p>` : ''}
          <div class="grade-scroll" id="b-grades">
            ${G.GRADES.map(g => `<button type="button" class="chip grade ${g === ui.grade ? 'on' : ''}" data-g="${g}">${g}</button>`).join('')}
          </div>
          <div class="seg seg-result" id="b-result">
            ${G.RESULTS.map(r => `<button type="button" data-r="${r.id}" class="${r.id === ui.result ? 'on' : ''}" style="--rc:${r.color}">${r.label}</button>`).join('')}
          </div>
          <div class="row-inline">
            <div class="stepper">
              <span>Intentos</span>
              <button type="button" data-step="-1" aria-label="Menos">−</button>
              <output id="b-att">${ui.attempts}</output>
              <button type="button" data-step="1" aria-label="Más">+</button>
            </div>
            <label class="mini-select"><span>RPE</span>
              <select id="b-rpe"><option value="">—</option>${Array.from({ length: 10 }, (_, i) => `<option ${String(i + 1) === String(ui.brpe) ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
            </label>
          </div>
          <div class="row-inline">
            ${editing ? '<button type="button" class="btn" id="b-cancel">Cancelar</button>' : ''}
            <button type="button" class="btn primary grow" id="b-add">${editing ? 'Actualizar bloque' : 'Añadir bloque'}</button>
          </div>
        </div>`;
      updateAttempts();
      centerGrade();
    }

    function centerGrade() {
      const box = $('#b-grades');
      const chip = box && box.querySelector('.on');
      if (chip) box.scrollLeft = chip.offsetLeft - box.clientWidth / 2 + chip.offsetWidth / 2;
    }

    function updateAttempts() {
      const out = $('#b-att');
      if (!out) return;
      out.textContent = ui.attempts;
      const locked = G.isFlash({ result: ui.result });
      sh.body.querySelectorAll('[data-step]').forEach(b => { b.disabled = locked; });
    }

    function setResult(id) {
      ui.result = id;
      if (G.isFlash({ result: id })) ui.attempts = 1;
      else if (id === 'encadenado' && ui.attempts < 2) ui.attempts = 2;
      sh.body.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('on', b.dataset.r === id));
      updateAttempts();
    }

    function addBlock() {
      const b = {
        id: ui.editBlock >= 0 ? s.blocks[ui.editBlock].id : G.uid(),
        grade: ui.grade,
        result: ui.result,
        attempts: ui.attempts,
        rpe: ui.brpe ? Number(ui.brpe) : null,
      };
      if (ui.editBlock >= 0) s.blocks[ui.editBlock] = b; else s.blocks.push(b);
      ui.editBlock = -1;
      ui.brpe = '';
      ui.attempts = ui.result === 'encadenado' ? 2 : 1;
      persist();
      renderBlocks();
    }

    function renderEx() {
      const el = $('#sec-ex');
      if (!ui.showEx) {
        el.innerHTML = `<button type="button" class="btn ghost wide" id="x-open">${G.icon.plus}<span>Registrar fuerza (multipresa, dominadas…)</span></button>`;
        return;
      }
      const def = G.exercise(ui.exType);
      const editing = ui.editEx >= 0;
      el.innerHTML = `
        <div class="sec-head"><h3>Fuerza</h3></div>
        <div class="list">
          ${s.exercises.map((x, i) => `
            <div class="row-item ${ui.editEx === i ? 'sel' : ''}" data-xedit="${i}">
              <span class="ri-main"><b>${G.esc(G.exercise(x.type).label)}</b><span>${G.esc(G.exerciseSummary(x))}</span></span>
              <button type="button" class="icon-btn sm" data-xdel="${i}" aria-label="Eliminar ejercicio">${G.icon.close}</button>
            </div>`).join('') || '<p class="empty-sm">Aún no hay ejercicios.</p>'}
        </div>
        <div class="add-box ${editing ? 'editing' : ''}">
          <div class="chips wrap">${G.EXERCISES.map(x => `<button type="button" class="chip ${x.id === ui.exType ? 'on' : ''}" data-xt="${x.id}">${x.label}</button>`).join('')}</div>
          <div class="grid-fields">
            ${def.fields.map(f => `<label class="field sm"><span>${FIELDS[f]}</span><input type="text" inputmode="decimal" data-xf="${f}" placeholder="—" value="${G.esc(ui.ex[f] != null ? ui.ex[f] : '')}"></label>`).join('')}
          </div>
          ${def.fields.includes('load') ? '<p class="hint">Lastre negativo = asistido (polea o goma).</p>' : ''}
          <input type="text" class="input" data-xf="note" placeholder="Nota (opcional): agarre, tipo de presa…" value="${G.esc(ui.ex.note || '')}">
          <div class="row-inline">
            ${editing ? '<button type="button" class="btn" id="x-cancel">Cancelar</button>' : ''}
            <button type="button" class="btn primary grow" id="x-add">${editing ? 'Actualizar ejercicio' : 'Añadir ejercicio'}</button>
          </div>
        </div>`;
    }

    function addEx() {
      const def = G.exercise(ui.exType);
      const editing = ui.editEx >= 0;
      const x = { id: editing ? s.exercises[ui.editEx].id : G.uid(), type: ui.exType };
      def.fields.forEach(f => { x[f] = parseNum(ui.ex[f]); });
      x.note = String(ui.ex.note || '').trim();
      if (def.fields.every(f => x[f] == null) && !x.note) { G.toast('Rellena al menos un dato'); return; }
      if (editing) { s.exercises[ui.editEx] = x; ui.ex = {}; } else { s.exercises.push(x); }
      ui.editEx = -1;
      persist();
      renderEx();
    }

    // ---------- Eventos ----------
    sh.body.addEventListener('input', e => {
      const t = e.target;
      if (t.id === 'f-dur') {
        const n = parseNum(t.value);
        s.duration = n == null ? null : Math.max(0, Math.round(n));
        persist();
      } else if (t.id === 'f-notes') {
        s.notes = t.value;
        persist();
      } else if (t.dataset.xf) {
        ui.ex[t.dataset.xf] = t.value;
      }
    });

    sh.body.addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'f-date') {
        if (t.value) { s.date = t.value; persist(); renderElapsed(); } else { t.value = s.date; }
      } else if (t.id === 'f-tpl') {
        s.templateId = t.value;
        s.done = [];
        persist();
        renderCheck();
      } else if (t.id === 'b-rpe') {
        ui.brpe = t.value;
      } else if (t.dataset.check != null) {
        s.done = [...sh.body.querySelectorAll('[data-check]')].filter(c => c.checked).map(c => Number(c.dataset.check));
        persist();
      }
    });

    sh.body.addEventListener('click', e => {
      const t = e.target;
      let el;
      if ((el = t.closest('[data-dur]'))) {
        s.duration = Number(el.dataset.dur);
        $('#f-dur').value = s.duration;
        persist();
      } else if (t.closest('#f-elapsed')) {
        s.duration = Math.max(1, Math.round((Date.now() - draft.startedAt) / 60000));
        $('#f-dur').value = s.duration;
        persist();
      } else if ((el = t.closest('[data-rpe]'))) {
        const n = Number(el.dataset.rpe);
        s.rpe = s.rpe === n ? null : n;
        persist();
        renderRPE();
      } else if (t.closest('#b-open')) {
        ui.showBlocks = true;
        renderBlocks();
      } else if ((el = t.closest('[data-g]'))) {
        ui.grade = el.dataset.g;
        sh.body.querySelectorAll('[data-g]').forEach(b => b.classList.toggle('on', b === el));
      } else if ((el = t.closest('[data-r]'))) {
        setResult(el.dataset.r);
      } else if ((el = t.closest('[data-step]'))) {
        ui.attempts = Math.min(99, Math.max(1, ui.attempts + Number(el.dataset.step)));
        updateAttempts();
      } else if (t.closest('#b-add')) {
        addBlock();
      } else if (t.closest('#b-cancel')) {
        ui.editBlock = -1;
        renderBlocks();
      } else if ((el = t.closest('[data-bdel]'))) {
        s.blocks.splice(Number(el.dataset.bdel), 1);
        ui.editBlock = -1;
        persist();
        renderBlocks();
      } else if ((el = t.closest('[data-bedit]'))) {
        const i = Number(el.dataset.bedit);
        const b = s.blocks[i];
        Object.assign(ui, { editBlock: i, grade: b.grade, result: b.result, attempts: b.attempts || 1, brpe: b.rpe || '' });
        renderBlocks();
        $('#b-add').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else if (t.closest('#x-open')) {
        ui.showEx = true;
        renderEx();
      } else if ((el = t.closest('[data-xt]'))) {
        ui.exType = el.dataset.xt;
        renderEx();
      } else if (t.closest('#x-add')) {
        addEx();
      } else if (t.closest('#x-cancel')) {
        ui.editEx = -1;
        ui.ex = {};
        renderEx();
      } else if ((el = t.closest('[data-xdel]'))) {
        s.exercises.splice(Number(el.dataset.xdel), 1);
        ui.editEx = -1;
        persist();
        renderEx();
      } else if ((el = t.closest('[data-xedit]'))) {
        const i = Number(el.dataset.xedit);
        const x = s.exercises[i];
        ui.editEx = i;
        ui.exType = x.type;
        ui.ex = { note: x.note || '' };
        G.exercise(x.type).fields.forEach(f => { ui.ex[f] = x[f] != null ? String(x[f]) : ''; });
        renderEx();
        $('#x-add').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });

    sh.foot.addEventListener('click', async e => {
      if (e.target.closest('#f-save')) {
        if (!s.date) { G.toast('Indica la fecha'); return; }
        const t = G.template(s.templateId);
        if (t) { s.templateName = t.name; s.templateColor = t.color; }
        if (!s.templateId) { s.templateName = ''; s.templateColor = ''; }
        s.updatedAt = Date.now();
        G.upsertSession(G.clone(s));
        G.draft.clear();
        await sh.close();
        G.toast('Sesión guardada');
      } else if (e.target.closest('#f-del')) {
        const ok = await G.confirm({ title: '¿Eliminar esta sesión?', text: 'No se puede deshacer.', ok: 'Eliminar', danger: true });
        if (!ok) return;
        G.deleteSession(s.id);
        G.draft.clear();
        await sh.close();
        G.toast('Sesión eliminada');
      }
    });

    renderCheck();
    renderElapsed();
    renderRPE();
    renderBlocks();
    renderEx();
  };
})(window.G);
