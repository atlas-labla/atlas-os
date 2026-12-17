/* Atlas OS 4.2.3 — isolated diagnostics controller */
(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const launcher = $('#connection-status');
  const indicator = $('#connection-indicator');
  const dialog = $('#system-diagnostics');
  const runButton = $('#diagnostics-run');
  const closeButton = $('#diagnostics-close');
  if (!launcher || !dialog || !runButton) return;

  function updateNetworkIndicator() {
    const online = navigator.onLine === true;
    launcher.classList.toggle('online', online);
    launcher.classList.toggle('offline', !online);
    if (indicator) {
      indicator.classList.toggle('is-online', online);
      indicator.classList.toggle('is-offline', !online);
      indicator.title = online ? 'Онлайн' : 'Офлайн';
    }
    launcher.setAttribute('aria-label', online
      ? 'Проверка сети. Зелёный индикатор: онлайн. Открыть диагностику'
      : 'Проверка сети. Красный индикатор: офлайн. Открыть диагностику');
  }

  function openDiagnostics() {
    try {
      if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
      else dialog.setAttribute('open', '');
    } catch (error) {
      console.warn('Atlas OS: dialog fallback', error);
      dialog.setAttribute('open', '');
    }
  }
  function closeDiagnostics() {
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  function setResult(id, state, detail, kind) {
    const row = $('#diag-' + id);
    if (!row) return;
    row.classList.remove('is-ok', 'is-warn', 'is-error');
    if (kind) row.classList.add('is-' + kind);
    const small = row.querySelector('small');
    const status = row.querySelector('.diagnostic-state');
    if (small) small.textContent = detail;
    if (status) status.textContent = state;
  }

  async function checkInternet() {
    if (!navigator.onLine) throw new Error('Устройство сообщает, что нет подключения к сети.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('./?atlas-health-check=' + Date.now(), {
        method: 'GET', cache: 'no-store', credentials: 'same-origin', signal: controller.signal
      });
      if (!response.ok) throw new Error('Сайт ответил с кодом ' + response.status + '.');
      return 'Сайт Atlas OS доступен, ответ получен.';
    } finally { clearTimeout(timeout); }
  }

  async function checkStorage() {
    const key = 'atlas-os-health-check-temp-' + Date.now();
    const value = 'atlas-check-' + Math.random();
    try {
      localStorage.setItem(key, value);
      if (localStorage.getItem(key) !== value) throw new Error('Контрольная запись не совпала.');
      let detail = 'Тестовая запись успешно создана, прочитана и удалена.';
      try {
        if (navigator.storage && navigator.storage.estimate) {
          const estimate = await navigator.storage.estimate();
          if (Number.isFinite(estimate.quota) && Number.isFinite(estimate.usage)) {
            detail += ' Оценка свободного места: ' + (Math.max(0, estimate.quota - estimate.usage) / 1048576).toFixed(1) + ' МБ.';
          }
        }
      } catch (_) {}
      return detail;
    } finally { localStorage.removeItem(key); }
  }

  async function checkOffline() {
    if (!('serviceWorker' in navigator) || !('caches' in window)) throw new Error('Браузер не поддерживает Service Worker или Cache API.');
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration || !registration.active) throw new Error('Service Worker ещё не активирован. Откройте приложение онлайн и перезагрузите страницу.');
    const cached = await caches.match('./index.html');
    if (!cached) throw new Error('Главная страница пока не найдена в кэше.');
    return 'Service Worker активен, главная страница сохранена в кэше.';
  }

  async function runDiagnostics() {
    runButton.disabled = true;
    runButton.textContent = 'Проверяем…';
    setResult('network', 'Проверка…', 'Проверяем доступ к сайту Atlas OS.', null);
    setResult('storage', 'Проверка…', 'Проверяем чтение и запись без изменения пользовательских данных.', null);
    setResult('offline', 'Проверка…', 'Проверяем Service Worker и кэш приложения.', null);
    setResult('sync', 'Не настроена', 'Облачная синхронизация не подключена; данные остаются на устройстве.', null);
    const tasks = [checkInternet(), checkStorage(), checkOffline()];
    const ids = ['network', 'storage', 'offline'];
    const ok = ['Доступ есть', 'Работает', 'Готово'];
    const bad = ['Нет доступа', 'Ошибка', 'Не готово'];
    const results = await Promise.allSettled(tasks);
    let failed = 0;
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') setResult(ids[index], ok[index], result.value, 'ok');
      else {
        failed++;
        const message = result.reason && result.reason.name === 'AbortError'
          ? 'Время ожидания ответа истекло (8 секунд).' 
          : String((result.reason && result.reason.message) || 'Проверка не пройдена');
        setResult(ids[index], bad[index], message, index === 0 ? 'warn' : 'error');
      }
    });
    const updated = $('#diagnostics-updated');
    if (updated) updated.textContent = 'Последняя проверка: ' + new Date().toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'}) + '. ' + (failed ? failed + ' провер(ки) требуют внимания.' : 'Все доступные проверки пройдены.');
    runButton.disabled = false;
    runButton.textContent = 'Проверить ещё раз';
  }

  launcher.addEventListener('click', openDiagnostics);
  launcher.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDiagnostics(); }
  });
  closeButton && closeButton.addEventListener('click', closeDiagnostics);
  dialog.addEventListener('click', (event) => { if (event.target === dialog) closeDiagnostics(); });
  runButton.addEventListener('click', runDiagnostics);
  window.addEventListener('online', updateNetworkIndicator);
  window.addEventListener('offline', updateNetworkIndicator);
  updateNetworkIndicator();
})();
