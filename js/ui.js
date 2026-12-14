'use strict';

(function (G) {
  G.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  G.icon = {
    calendar: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    mountain: svg('<path d="M2.5 19.5 9 9l4 6 2.5-3.5 6 8z"/>'),
    chart: svg('<path d="M3.5 20h17M6.5 16.5v-5M11.5 16.5V6M16.5 16.5V9.5"/>'),
    sliders: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    close: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    chevron: svg('<path d="M9.5 6l6 6-6 6"/>'),
    download: svg('<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>'),
    upload: svg('<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>'),
    share: svg('<circle cx="6" cy="12" r="2.5"/><circle cx="17.5" cy="6" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="M8.3 10.8l7-3.6M8.3 13.2l7 3.6"/>'),
    today: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>'),
  };

  G.fillIcons = root => {
    root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = G.icon[el.dataset.icon] || ''; });
  };

  // ---------- Toast ----------
  let toastTimer = null;
  G.toast = msg => {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  };

  // ---------- Hojas (paneles inferiores) integradas con el botón Atrás de Android ----------
  const stack = [];

  G.openSheet = ({ title = '', auto = false } = {}) => {
    const root = document.createElement('div');
    root.className = 'sheet-backdrop';
    root.innerHTML = `
      <section class="sheet ${auto ? 'auto' : ''}" role="dialog" aria-modal="true">
        <header class="sheet-head">
          <h2></h2>
          <button type="button" class="icon-btn" data-sheet-close aria-label="Cerrar">${G.icon.close}</button>
        </header>
        <div class="sheet-body"></div>
        <footer class="sheet-foot"></footer>
      </section>`;
    root.querySelector('h2').textContent = title;
    document.body.appendChild(root);
    document.body.classList.add('locked');

    const sheet = {
      root,
      body: root.querySelector('.sheet-body'),
      foot: root.querySelector('.sheet-foot'),
      onClose: null,
      closing: false,
      resolvers: [],
    };
    sheet.setTitle = t => { root.querySelector('h2').textContent = t; };
    sheet.close = () => new Promise(resolve => {
      if (!stack.includes(sheet)) { resolve(); return; }
      sheet.resolvers.push(resolve);
      if (!sheet.closing) { sheet.closing = true; history.back(); }
    });

    root.addEventListener('click', e => {
      if (e.target === root || e.target.closest('[data-sheet-close]')) sheet.close();
    });

    stack.push(sheet);
    history.pushState({ gradearSheet: stack.length }, '');
    return sheet;
  };

  window.addEventListener('popstate', () => {
    const sheet = stack.pop();
    if (!sheet) return;
    sheet.root.classList.add('closing');
    setTimeout(() => sheet.root.remove(), 180);
    if (!stack.length) document.body.classList.remove('locked');
    if (sheet.onClose) sheet.onClose();
    sheet.resolvers.forEach(r => r());
  });

  // ---------- Diálogo de confirmación ----------
  G.confirm = ({ title, text = '', ok = 'Aceptar', cancel = 'Cancelar', danger = false }) => new Promise(resolve => {
    const el = document.createElement('div');
    el.className = 'dialog-backdrop';
    el.innerHTML = `
      <div class="dialog" role="alertdialog" aria-modal="true">
        <h3>${G.esc(title)}</h3>
        ${text ? `<p>${G.esc(text)}</p>` : ''}
        <div class="dialog-actions">
          <button type="button" class="btn" data-a="0">${G.esc(cancel)}</button>
          <button type="button" class="btn ${danger ? 'danger-fill' : 'primary'}" data-a="1">${G.esc(ok)}</button>
        </div>
      </div>`;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      if (!b && e.target !== el) return;
      el.remove();
      resolve(!!b && b.dataset.a === '1');
    });
    document.body.appendChild(el);
  });

  // ---------- Descargas ----------
  G.download = (filename, text, mime) => {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  G.sessionCardHTML = s => {
    const meta = G.sessionMeta(s);
    return `
      <div class="card sess-card" data-sess="${G.esc(s.id)}" style="--c:${G.esc(G.sessionColor(s))}">
        <div class="card-top">
          <span class="card-name">${G.esc(G.sessionName(s))}</span>
          <span class="ok-badge" title="Registrado">${G.icon.check}</span>
        </div>
        ${meta.length ? `<div class="card-meta">${meta.map(G.esc).join(' · ')}</div>` : ''}
      </div>`;
  };
})(window.G);
