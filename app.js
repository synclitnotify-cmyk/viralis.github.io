(() => {
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const DATA_URL = 'data/projects.json';
  const LS_KEY   = 'portfolio:projects';
  const GH_KEY   = 'portfolio:gh';
  const PW_B64   = 'MTg0NTQ='; // btoa('18454') — не является реальной защитой

  let projects = [];
  let filter = 'all';
  let editingId = null;

  /* ---------- загрузка ---------- */
  async function load() {
    let base = null;
    try {
      const r = await fetch(DATA_URL, { cache: 'no-store' });
      if (r.ok) base = await r.json();
    } catch (_) { /* file:// или офлайн */ }

    const saved = localStorage.getItem(LS_KEY);
    if (saved) {
      try { projects = JSON.parse(saved) || []; } catch { projects = []; }
    } else {
      projects = base?.projects || [];
    }

    if (!saved && !base) {
      $('#grid').innerHTML =
        '<p class="muted">Не удалось загрузить <code>data/projects.json</code>. ' +
        'Откройте сайт через локальный сервер (например, <code>python -m http.server</code>).</p>';
      return;
    }
    render();
  }

  /* ---------- публичная витрина ---------- */
  function render() {
    renderFilters();
    renderGrid();
  }

  function renderFilters() {
    const tags = [...new Set(projects.flatMap(p => p.tags || []))]
      .sort((a, b) => a.localeCompare(b, 'ru'));
    const box = $('#filters');
    box.innerHTML = '';
    const add = (label, value) => {
      const b = document.createElement('button');
      b.className = 'chip' + (filter === value ? ' active' : '');
      b.textContent = label;
      b.onclick = () => { filter = value; render(); };
      box.append(b);
    };
    add('Все', 'all');
    tags.forEach(t => add(t, t));
  }

  function renderGrid() {
    const list = projects.filter(p =>
      filter === 'all' || (p.tags || []).includes(filter));
    const grid = $('#grid');
    grid.innerHTML = '';
    if (!list.length) {
      grid.innerHTML = '<p class="muted">Пока нет проектов.</p>';
      return;
    }
    list.forEach(p => grid.append(card(p)));
  }

  function card(p) {
    const el = document.createElement('article');
    el.className = 'card';

    const top = document.createElement('div');
    top.className = 'card-top';
    const h = document.createElement('h3');
    h.textContent = p.title || 'Без названия';
    top.append(h);
    if (p.year) {
      const y = document.createElement('span');
      y.className = 'year';
      y.textContent = p.year;
      top.append(y);
    }
    el.append(top);

    if (p.desc) {
      const d = document.createElement('p');
      d.textContent = p.desc;
      el.append(d);
    }

    if (p.tags?.length) {
      const tags = document.createElement('div');
      tags.className = 'tags';
      p.tags.forEach(t => {
        const s = document.createElement('span');
        s.className = 'tag';
        s.textContent = t;
        tags.append(s);
      });
      el.append(tags);
    }

    const links = [];
    if (p.repo) links.push(['Репозиторий ↗', p.repo]);
    if (p.demo) links.push(['Демо ↗', p.demo]);
    if (links.length) {
      const box = document.createElement('div');
      box.className = 'links';
      links.forEach(([label, href]) => {
        const a = document.createElement('a');
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = label;
        box.append(a);
      });
      el.append(box);
    }
    return el;
  }

  /* ---------- админка ---------- */
  const overlay = $('#adminOverlay');

  function openAdmin() {
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    const ok = sessionStorage.getItem('admin:ok') === '1';
    $('#gate').hidden = ok;
    $('#panel').hidden = !ok;
    if (ok) renderAdminList();
    else $('#pw').focus();
  }

  function closeAdmin() {
    overlay.hidden = true;
    document.body.style.overflow = '';
    if (location.hash === '#admin') history.replaceState(null, '', location.pathname);
  }

  $('#logo').addEventListener('click', e => {
    // три клика по логотипу тоже открывают админку
    e.preventDefault();
    const now = Date.now();
    $('#logo')._clicks = (($('#logo')._clicks || 0) + 1);
    clearTimeout($('#logo')._t);
    $('#logo')._t = setTimeout(() => { $('#logo')._clicks = 0; }, 600);
    if ($('#logo')._clicks >= 3) { $('#logo')._clicks = 0; openAdmin(); }
    else location.hash = '';
  });

  $('#closeAdmin').onclick = closeAdmin;
  overlay.addEventListener('click', e => { if (e.target === overlay) closeAdmin(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !overlay.hidden) closeAdmin(); });

  // пароль
  $('#gateForm').addEventListener('submit', e => {
    e.preventDefault();
    const value = $('#pw').value;
    if (btoa(value) === PW_B64) {
      sessionStorage.setItem('admin:ok', '1');
      $('#gate').hidden = true;
      $('#panel').hidden = false;
      $('#gateErr').hidden = true;
      $('#pw').value = '';
      renderAdminList();
    } else {
      $('#gateErr').hidden = false;
    }
  });

  // форма проекта
  const form = $('#projForm');
  form.addEventListener('submit', e => {
    e.preventDefault();
    const item = {
      id: editingId || (crypto.randomUUID?.() ?? String(Date.now())),
      title: $('#f-title').value.trim(),
      year:  $('#f-year').value.trim(),
      desc:  $('#f-desc').value.trim(),
      tags:  $('#f-tags').value.split(',').map(s => s.trim()).filter(Boolean),
      repo:  $('#f-repo').value.trim(),
      demo:  $('#f-demo').value.trim(),
    };
    if (!item.title) return;

    if (editingId) {
      const i = projects.findIndex(p => p.id === editingId);
      if (i > -1) projects[i] = item;
      editingId = null;
    } else {
      projects.unshift(item);
    }
    persist();
    form.reset();
    $('#saveBtn').textContent = 'Добавить проект';
    $('#cancelEdit').hidden = true;
    renderAdminList();
    render();
  });

  $('#cancelEdit').onclick = () => {
    editingId = null;
    form.reset();
    $('#saveBtn').textContent = 'Добавить проект';
    $('#cancelEdit').hidden = true;
  };

  function editProject(id) {
    const p = projects.find(x => x.id === id);
    if (!p) return;
    editingId = id;
    $('#f-title').value = p.title || '';
    $('#f-year').value  = p.year  || '';
    $('#f-desc').value  = p.desc  || '';
    $('#f-tags').value  = (p.tags || []).join(', ');
    $('#f-repo').value  = p.repo  || '';
    $('#f-demo').value  = p.demo  || '';
    $('#saveBtn').textContent = 'Сохранить изменения';
    $('#cancelEdit').hidden = false;
    $('#f-title').focus();
    $('.dialog').scrollTop = 0;
  }

  function deleteProject(id) {
    if (!confirm('Удалить проект?')) return;
    projects = projects.filter(p => p.id !== id);
    persist();
    renderAdminList();
    render();
  }

  function renderAdminList() {
    const ul = $('#adminList');
    ul.innerHTML = '';
    if (!projects.length) {
      ul.innerHTML = '<li class="muted">Список пуст.</li>';
      return;
    }
    projects.forEach(p => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = p.title;
      const mini = document.createElement('span');
      mini.className = 'mini';

      const bEdit = document.createElement('button');
      bEdit.textContent = 'Изменить';
      bEdit.onclick = () => editProject(p.id);

      const bDel = document.createElement('button');
      bDel.textContent = 'Удалить';
      bDel.onclick = () => deleteProject(p.id);

      mini.append(bEdit, bDel);
      li.append(name, mini);
      ul.append(li);
    });
  }

  /* ---------- сохранение ---------- */
  function persist() {
    localStorage.setItem(LS_KEY, JSON.stringify(projects));
  }

  function jsonText() {
    return JSON.stringify({ projects }, null, 2) + '\n';
  }

  function flash(msg, bad = false) {
    const s = $('#status');
    s.textContent = msg;
    s.classList.toggle('bad', bad);
    s.hidden = false;
    clearTimeout(flash._t);
    flash._t = setTimeout(() => { s.hidden = true; }, 6000);
  }

  $('#exportBtn').onclick = () => {
    const blob = new Blob([jsonText()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'projects.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  $('#copyBtn').onclick = async () => {
    try {
      await navigator.clipboard.writeText(jsonText());
      flash('JSON скопирован в буфер обмена.');
    } catch { flash('Не удалось скопировать.', true); }
  };

  $('#resetBtn').onclick = async () => {
    if (!confirm('Сбросить локальные изменения и перечитать data/projects.json?')) return;
    localStorage.removeItem(LS_KEY);
    await load();
    renderAdminList();
    flash('Сброшено.');
  };

  /* ---------- GitHub API ---------- */
  const ghFields = ['owner', 'repo', 'branch', 'path', 'token'];

  function loadGh() {
    let cfg = {};
    try { cfg = JSON.parse(localStorage.getItem(GH_KEY)) || {}; } catch {}
    ghFields.forEach(f => { $('#gh-' + f).value = cfg[f] || (f === 'branch' ? 'main' : f === 'path' ? DATA_URL : ''); });
  }

  function saveGh() {
    const cfg = {};
    ghFields.forEach(f => cfg[f] = $('#gh-' + f).value.trim());
    localStorage.setItem(GH_KEY, JSON.stringify(cfg));
    return cfg;
  }

  $('#ghForget').onclick = () => {
    localStorage.removeItem(GH_KEY);
    loadGh();
    flash('Данные GitHub забыты.');
  };

  function b64utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach(b => bin += String.fromCharCode(b));
    return btoa(bin);
  }

  $('#ghSave').onclick = async () => {
    const cfg = saveGh();
    if (!cfg.owner || !cfg.repo || !cfg.token) {
      flash('Заполните владельца, репозиторий и токен.', true);
      return;
    }
    const api = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${cfg.path}`;
    const headers = {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
    };
    try {
      flash('Читаю текущий файл…');
      let sha;
      const r = await fetch(`${api}?ref=${encodeURIComponent(cfg.branch)}`, { headers });
      if (r.ok) sha = (await r.json()).sha;
      else if (r.status !== 404) throw new Error(`чтение: ${r.status}`);

      const body = {
        message: 'Обновление проектов из админки',
        content: b64utf8(jsonText()),
        branch: cfg.branch,
      };
      if (sha) body.sha = sha;

      const put = await fetch(api, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!put.ok) throw new Error(`запись: ${put.status} ${await put.text()}`);
      localStorage.removeItem(LS_KEY); // дальше читаем уже из репозитория
      flash('Готово: файл закоммичен. Обновление Pages — до минуты.');
    } catch (e) {
      flash('Ошибка GitHub: ' + e.message, true);
    }
  };

  /* ---------- init ---------- */
  $('#year').textContent = new Date().getFullYear();
  loadGh();
  load();

  if (location.hash === '#admin') openAdmin();
  addEventListener('hashchange', () => {
    if (location.hash === '#admin') openAdmin();
    else if (!overlay.hidden) closeAdmin();
  });
})();
