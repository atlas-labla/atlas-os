/* Atlas OS command center — isolated controls, independent from app.js initialization. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const modal = byId('atlas-command');
  const search = byId('atlas-global-search');
  const form = byId('atlas-global-search-form');
  const results = byId('atlas-search-results');
  if (!modal || !search || !form || !results) return;

  const open = () => {
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => search.focus());
  };
  const close = () => {
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
  };
  window.AtlasCommand = { open, close };

  // Capture-phase delegation keeps the controls alive even if another module fails.
  document.addEventListener('click', event => {
    const trigger = event.target.closest('#global-add-button, #global-search-shortcut');
    if (trigger) { event.preventDefault(); event.stopPropagation(); open(); return; }
    if (event.target.closest('[data-command-close]')) { event.preventDefault(); close(); return; }
    const quick = event.target.closest('#atlas-command [data-quick]');
    if (quick) { event.preventDefault(); event.stopPropagation(); runQuickAction(quick.dataset.quick); }
  }, true);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) close();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault(); open();
    }
  });

  function navigate(screen, target, revealEvent = false) {
    const section = byId(`screen-${screen}`);
    if (!section) { showMessage('Раздел временно недоступен.'); return; }
    document.querySelectorAll('.screen').forEach(node => node.classList.toggle('active', node === section));
    const isWork = ['tasks', 'projects', 'notes'].includes(screen);
    const tabs = byId('work-tabs');
    if (tabs) tabs.hidden = !isWork;
    const navScreen = ['projects', 'notes'].includes(screen) ? 'tasks' : screen;
    document.querySelectorAll('.nav-item').forEach(node => node.classList.toggle('active', node.dataset.bottomScreen === navScreen));
    document.querySelectorAll('.work-tab').forEach(node => node.classList.toggle('active', node.dataset.workScreen === screen));
    close();
    if (revealEvent) {
      const eventForm = byId('event-form');
      if (eventForm) eventForm.hidden = false;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => {
      const field = target ? byId(target) : null;
      if (field) { field.scrollIntoView({ behavior: 'smooth', block: 'center' }); field.focus({ preventScroll: true }); }
    }, 100);
  }

  const actions = {
    task: ['tasks', 'task-input', false],
    event: ['calendar', 'event-title', true],
    note: ['notes', 'note-input', false],
    project: ['projects', 'project-name', false],
    transaction: ['finance', 'transaction-amount', false],
    goal: ['finance', 'goal-name', false],
    habit: ['habits', 'habit-name', false]
  };
  function runQuickAction(key) {
    const action = actions[key];
    if (!action) return;
    navigate(action[0], action[1], action[2]);
  }

  function showMessage(message) {
    results.replaceChildren();
    const p = document.createElement('p'); p.className = 'muted'; p.textContent = message; results.append(p);
  }
  function read(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key) || 'null'); return value ?? fallback; }
    catch (_) { return fallback; }
  }
  function addResult(type, title, detail, screen, target) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'atlas-search-result';
    const strong = document.createElement('strong'); strong.textContent = String(title || 'Без названия');
    const small = document.createElement('small'); small.textContent = String(detail || '');
    const tag = document.createElement('span'); tag.textContent = type;
    button.append(strong, small, tag);
    button.addEventListener('click', () => navigate(screen, target));
    results.append(button);
  }
  function runSearch() {
    const query = search.value.trim().toLocaleLowerCase('ru-RU');
    results.replaceChildren();
    if (!query) { showMessage('Введи слово или фразу для поиска.'); search.focus(); return; }
    const core = read('atlas-os-v1', {});
    const finance = read('atlas-os-finance-v2', {});
    const habits = read('atlas-os-habits-v2', {});
    const events = read('atlas-os-events-v1', Array.isArray(core.events) ? core.events : []);
    const collections = [
      ['ЗАДАЧА', Array.isArray(core.tasks) ? core.tasks : [], x => x.text, x => `${x.done ? 'Выполнена' : 'Активна'} · ${x.category || 'Личное'}`, 'tasks', 'task-input'],
      ['ЗАМЕТКА', Array.isArray(core.notes) ? core.notes : [], x => x.text, x => 'Личная заметка', 'notes', 'note-input'],
      ['ПРОЕКТ', Array.isArray(core.projects) ? core.projects : [], x => `${x.name || ''} ${x.description || ''}`, x => x.archived ? 'В архиве' : 'В работе', 'projects', 'project-name'],
      ['СОБЫТИЕ', Array.isArray(events) ? events : [], x => `${x.title || ''} ${x.description || ''}`, x => `${x.date || ''} ${x.time || ''}`, 'calendar', 'event-title'],
      ['ФИНАНСЫ', Array.isArray(finance.transactions) ? finance.transactions : [], x => `${x.category || ''} ${x.note || ''} ${x.amount || ''} ${x.date || ''}`, x => `${x.date || ''} ${x.note || ''}`, 'finance', 'transaction-amount'],
      ['ФИНАНСОВАЯ ЦЕЛЬ', Array.isArray(finance.goals) ? finance.goals : [], x => `${x.name || ''} ${x.target || ''} ${x.saved || ''}`, x => `${x.saved || 0} из ${x.target || 0}`, 'finance', 'goal-name'],
      ['ПРИВЫЧКА', Array.isArray(habits.habits) ? habits.habits : [], x => x.name, () => 'Отслеживание привычки', 'habits', 'habit-name']
    ];
    let count = 0;
    for (const [type, items, searchable, detail, screen, target] of collections) {
      for (const item of items) {
        if (count >= 60) break;
        if (String(searchable(item) ?? '').toLocaleLowerCase('ru-RU').includes(query)) {
          const title = type === 'ФИНАНСЫ' ? `${item.type === 'income' ? '+' : '−'}${item.amount || 0} ₽ · ${item.category || 'Другое'}` : (item.text || item.name || item.title || searchable(item));
          addResult(type, title, detail(item), screen, target); count++;
        }
      }
    }
    if (!count) showMessage('Ничего не найдено. Попробуй другой запрос.');
  }
  form.addEventListener('submit', event => { event.preventDefault(); runSearch(); });
  search.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); runSearch(); } });
})();
