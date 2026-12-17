/* Atlas AI client. Configure the Cloudflare Worker URL in the AI panel. */
(() => {
  const STORE = 'atlas-os-ai-settings-v1';
  const HISTORY = 'atlas-os-ai-history-v1';
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const settings = read(STORE, { endpoint: '' });
  let history = read(HISTORY, []);
  const main = document.querySelector('main');
  if (!main || document.getElementById('screen-ai')) return;
  const screen = document.createElement('section');
  screen.className = 'screen'; screen.id = 'screen-ai'; screen.innerHTML = `
    <div class="section-head ai-section-head"><div><p class="eyebrow">PERSONAL INTELLIGENCE</p><h2>Atlas AI</h2><p class="muted">Твой интеллектуальный помощник</p></div><button class="secondary-button" id="atlas-ai-settings">Подключение</button></div>
    <section class="panel module ai-panel"><div class="ai-welcome"><span class="ai-mark">✦</span><div><h3>Чем могу помочь?</h3><p class="muted">Планирование, идеи, анализ и организация дел.</p></div></div>
    <div class="ai-suggestions"><button type="button" data-ai-prompt="Помоги составить план на сегодня.">Мой день</button><button type="button" data-ai-prompt="Помоги расставить приоритеты в задачах.">Приоритеты</button><button type="button" data-ai-prompt="Предложи структуру для достижения моей цели.">Мои цели</button></div>
    <div id="atlas-ai-chat" class="ai-chat" aria-live="polite"></div>
    <form id="atlas-ai-form" class="ai-compose"><textarea id="atlas-ai-input" rows="2" maxlength="4000" placeholder="Напиши сообщение Atlas AI…" required></textarea><button type="submit" aria-label="Отправить">↑</button></form>
    <p class="tiny-warning">Ответы ИИ могут содержать ошибки. Пока ассистент не изменяет данные приложения: действия с задачами, финансами и календарём будут добавлены только с отдельным подтверждением.</p></section>`;
  main.appendChild(screen);
  const fab = document.createElement('button'); fab.type='button'; fab.className='atlas-ai-fab'; fab.id='atlas-ai-fab'; fab.setAttribute('aria-label','Открыть Atlas AI'); fab.textContent='✦'; document.body.appendChild(fab);
  const chat = screen.querySelector('#atlas-ai-chat');
  const render = () => { chat.innerHTML = history.map(m=>`<article class="ai-message ${m.role==='user'?'user':'assistant'}"><div>${esc(m.text).replace(/\n/g,'<br>')}</div></article>`).join(''); chat.scrollTop=chat.scrollHeight; };
  const open = () => { document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active')); screen.classList.add('active'); document.querySelectorAll('.nav-item').forEach(b=>b.classList.remove('active')); document.querySelectorAll('.nav-item').forEach(b=>{if(b.dataset.bottomScreen==='ai')b.classList.add('active')}); document.getElementById('atlas-ai-input').focus(); };
  fab.addEventListener('click', open);
  const nav = document.querySelector('.bottom-nav'); if(nav && !nav.querySelector('[data-bottom-screen="ai"]')) { const b=document.createElement('button'); b.className='nav-item'; b.dataset.bottomScreen='ai'; b.innerHTML='<span>✦</span><small>Atlas AI</small>'; nav.appendChild(b); b.addEventListener('click',open); }
  screen.querySelectorAll('[data-ai-prompt]').forEach(b=>b.addEventListener('click',()=>{screen.querySelector('#atlas-ai-input').value=b.dataset.aiPrompt;screen.querySelector('#atlas-ai-input').focus();}));
  screen.querySelector('#atlas-ai-settings').addEventListener('click',()=>{const value=prompt('Вставь URL своего Atlas AI Worker (например, https://atlas-ai.ТВОЙ-АККАУНТ.workers.dev). API-ключ сюда не вводи.',settings.endpoint||'');if(value===null)return;settings.endpoint=value.trim().replace(/\/$/,'');save(STORE,settings);alert(settings.endpoint?'Адрес сервера сохранён на этом устройстве.':'Адрес сервера очищен.');});
  screen.querySelector('#atlas-ai-form').addEventListener('submit',async e=>{e.preventDefault();const input=screen.querySelector('#atlas-ai-input');const text=input.value.trim();if(!text)return;if(!settings.endpoint){alert('Сначала подключи сервер Atlas AI через кнопку «Подключение». API-ключ OpenAI хранится только на сервере.');return;} history.push({role:'user',text});history=history.slice(-30);save(HISTORY,history);render();input.value='';const wait={role:'assistant',text:'Думаю…'};history.push(wait);render();try{const response=await fetch(settings.endpoint+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text,history:history.filter(x=>x!==wait).slice(-12)})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Ошибка сервера');history.pop();history.push({role:'assistant',text:data.reply||'Не удалось получить ответ.'});}catch(err){history.pop();history.push({role:'assistant',text:'Не удалось связаться с Atlas AI: '+err.message});}history=history.slice(-30);save(HISTORY,history);render();});
  render();
})();
