(() => {
  "use strict";

  const FINANCE_KEY = "atlas-os-finance-v2";
  const HABITS_KEY = "atlas-os-habits-v2";
  const LEGACY_KEY = "atlas-os-v1";
  const FINANCE_UNDO_KEY = "atlas-os-finance-undo-v1";
  const $ = (id) => document.getElementById(id);
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  };
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const money = (n) => new Intl.NumberFormat("ru-RU",{style:"currency",currency:"RUB",maximumFractionDigits:0}).format(Number(n)||0);
  const notify = (message) => {
    const el = $("toast");
    if (el) {
      el.textContent = message;
      el.classList.add("show");
      clearTimeout(notify.timer);
      notify.timer = setTimeout(() => el.classList.remove("show"), 2400);
    }
  };
  const read = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.error("Atlas module read error:", key, err);
      return fallback;
    }
  };
  const write = (key, value) => {
    try {
      const payload = JSON.stringify(value);
      localStorage.setItem(key, payload);
      if (localStorage.getItem(key) !== payload) throw new Error("Storage verification failed");
      return true;
    } catch (err) {
      console.error("Atlas module write error:", key, err);
      notify("Не удалось сохранить. Проверь свободное место и настройки браузера.");
      return false;
    }
  };

  // One-time migration from the original shared store. Existing tasks/projects remain untouched.
  const legacy = read(LEGACY_KEY, {});
  if (!localStorage.getItem(FINANCE_KEY)) {
    write(FINANCE_KEY, {
      transactions: Array.isArray(legacy.transactions) ? legacy.transactions : [],
      goals: Array.isArray(legacy.financeGoals) ? legacy.financeGoals : [],
      budget: Number(legacy.monthlyBudget) || 0
    });
  }
  if (!localStorage.getItem(HABITS_KEY)) {
    write(HABITS_KEY, { habits: Array.isArray(legacy.habits) ? legacy.habits : [] });
  }

  let finance = read(FINANCE_KEY, {transactions:[], goals:[], budget:0});
  let habitsData = read(HABITS_KEY, {habits:[]});
  let financeUndo = read(FINANCE_UNDO_KEY, []);
  if (!Array.isArray(financeUndo)) financeUndo = [];
  if (!finance || !Array.isArray(finance.transactions) || !Array.isArray(finance.goals)) finance = {transactions:[],goals:[],budget:0};
  if (!habitsData || !Array.isArray(habitsData.habits)) habitsData = {habits:[]};
  let filter = "all";
  let monthCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const saveFinance = (message) => {
    if (write(FINANCE_KEY, finance)) {
      renderFinance();
      notify(message);
    }
  };
  // Apply finance changes atomically: persist first, then refresh the UI.
  // If storage fails, restore the in-memory snapshot so the screen stays consistent.
  const mutateFinance = (mutator, message) => {
    const before = JSON.stringify(finance);
    try {
      mutator(finance);
      if (!write(FINANCE_KEY, finance)) {
        finance = JSON.parse(before);
        return false;
      }
      renderFinance();
      notify(message);
      return true;
    } catch (err) {
      finance = JSON.parse(before);
      console.error("Atlas finance update failed:", err);
      notify("Не удалось изменить данные. Попробуй ещё раз.");
      return false;
    }
  };
  const saveHabits = (message) => {
    if (write(HABITS_KEY, habitsData)) {
      renderHabits();
      notify(message);
    }
  };
  const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
  const formatDate = (v) => v ? new Date(v+"T00:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"short"}) : "Без даты";

  function deleteTransaction(transaction) {
    const current = read(FINANCE_KEY, {transactions:[], goals:[], budget:0});
    const index = Array.isArray(current.transactions) ? current.transactions.findIndex(x => String(x.id) === String(transaction.id)) : -1;
    if (index < 0) { notify("Операция уже отсутствует. Обнови список."); return; }
    const removed = current.transactions[index];
    const nextUndo = [...financeUndo, {transaction: removed, index, deletedAt: Date.now()}].slice(-20);
    if (!write(FINANCE_UNDO_KEY, nextUndo)) return;
    financeUndo = nextUndo;
    finance = current;
    const ok = mutateFinance(d => {
      const at = d.transactions.findIndex(x => String(x.id) === String(removed.id));
      if (at >= 0) d.transactions.splice(at, 1);
    }, "Операция удалена. Её можно отменить");
    if (!ok) { financeUndo = financeUndo.slice(0, -1); write(FINANCE_UNDO_KEY, financeUndo); }
    renderFinance();
  }

  function undoLastTransactionDelete() {
    financeUndo = read(FINANCE_UNDO_KEY, []);
    if (!Array.isArray(financeUndo) || !financeUndo.length) { notify("Нет удалённых операций для восстановления"); renderFinance(); return; }
    const entry = financeUndo[financeUndo.length - 1];
    const current = read(FINANCE_KEY, {transactions:[], goals:[], budget:0});
    if (!Array.isArray(current.transactions)) current.transactions = [];
    if (current.transactions.some(x => String(x.id) === String(entry.transaction.id))) {
      financeUndo = financeUndo.slice(0, -1); write(FINANCE_UNDO_KEY, financeUndo); renderFinance(); notify("Эта операция уже восстановлена"); return;
    }
    const index = Math.max(0, Math.min(Number(entry.index) || 0, current.transactions.length));
    current.transactions.splice(index, 0, entry.transaction);
    if (!write(FINANCE_KEY, current)) return;
    finance = current;
    financeUndo = financeUndo.slice(0, -1);
    write(FINANCE_UNDO_KEY, financeUndo);
    renderFinance();
    notify("Удаление отменено. Операция восстановлена");
  }

  function renderFinance() {
    const undoButton = $("undo-transaction-delete");
    if (undoButton) {
      const lastUndo = financeUndo[financeUndo.length - 1];
      undoButton.hidden = !lastUndo;
      undoButton.disabled = !lastUndo;
      undoButton.textContent = lastUndo ? `↶ Отменить удаление: ${lastUndo.transaction.category} · ${money(lastUndo.transaction.amount)}` : "↶ Отменить удаление";
    }
    const month = monthKey(new Date());
    const monthTx = finance.transactions.filter(t => String(t.date||"").slice(0,7) === month);
    const income = monthTx.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0);
    const expense = monthTx.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
    if ($("finance-balance")) $("finance-balance").textContent = money(finance.transactions.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0)-finance.transactions.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0));
    if ($("finance-income")) $("finance-income").textContent = money(income);
    if ($("finance-expense")) $("finance-expense").textContent = money(expense);
    if ($("finance-month-label")) $("finance-month-label").textContent = new Date().toLocaleDateString("ru-RU",{month:"long",year:"numeric"});
    if ($("monthly-budget")) $("monthly-budget").value = finance.budget || "";
    if ($("budget-spent-label")) $("budget-spent-label").textContent = `Потрачено: ${money(expense)}`;
    const remaining = finance.budget - expense;
    if ($("budget-remaining")) $("budget-remaining").textContent = finance.budget ? `${remaining>=0?"Осталось":"Превышение"}: ${money(Math.abs(remaining))}` : "Лимит не задан";
    if ($("budget-progress")) $("budget-progress").style.width = finance.budget ? `${Math.min(100,expense/finance.budget*100)}%` : "0%";

    if ($("finance-goals")) $("finance-goals").replaceChildren(...finance.goals.map(g => {
      const card=document.createElement("article"); card.className="finance-goal-card";
      const head=document.createElement("div"); head.className="finance-goal-head";
      const name=document.createElement("strong"); name.textContent=g.name;
      const pct=document.createElement("b"); pct.textContent=`${Math.min(100,Math.round(g.saved/g.target*100))}%`;
      head.append(name,pct);
      const amounts=document.createElement("div"); amounts.className="finance-goal-amounts"; amounts.textContent=`${money(g.saved)} из ${money(g.target)}${g.deadline?" · до "+formatDate(g.deadline):""}`;
      const track=document.createElement("div"); track.className="project-progress-track";
      const fill=document.createElement("div"); fill.className="project-progress-fill"; fill.style.width=`${Math.min(100,g.saved/g.target*100)}%`; track.append(fill);
      const form=document.createElement("form"); form.className="goal-contribute";
      const input=document.createElement("input"); input.type="number"; input.min="1"; input.step="1"; input.placeholder="Внести, ₽"; input.required=true;
      const add=document.createElement("button"); add.type="submit"; add.className="secondary-button"; add.textContent="Пополнить";
      const del=document.createElement("button"); del.type="button"; del.className="delete-button"; del.textContent="Удалить";
      del.addEventListener("click",()=>mutateFinance(d=>{d.goals=d.goals.filter(x=>x.id!==g.id);},"Цель удалена"));
      form.append(input,add,del);
      form.addEventListener("submit",e=>{e.preventDefault();const amount=Number(input.value);if(!Number.isFinite(amount)||amount<=0){notify("Введи сумму больше нуля");return;}const ok=mutateFinance(d=>{const target=d.goals.find(x=>x.id===g.id);if(target)target.saved+=amount;},"Накопления обновлены");if(ok)input.value="";});
      card.append(head,amounts,track,form); return card;
    }));
    if ($("finance-goals-empty")) $("finance-goals-empty").hidden=finance.goals.length>0;

    const txs=[...finance.transactions].filter(t=>filter==="all"||t.type===filter).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
    if ($("transaction-list")) $("transaction-list").replaceChildren(...txs.map(t=>{
      const row=document.createElement("article");row.className="transaction-row";
      const info=document.createElement("div");info.className="transaction-info";
      const title=document.createElement("strong");title.textContent=t.category;
      const sub=document.createElement("small");sub.textContent=`${formatDate(t.date)}${t.note?" · "+t.note:""}`;
      info.append(title,sub);
      const amount=document.createElement("b");amount.className=t.type==="income"?"finance-positive":"finance-negative";amount.textContent=`${t.type==="income"?"+":"−"}${money(t.amount)}`;
      const del=document.createElement("button");del.type="button";del.className="delete-button";del.textContent="×";
      del.addEventListener("click",()=>deleteTransaction(t));
      row.append(info,amount,del);return row;
    }));
    if ($("transaction-empty")) { $("transaction-empty").hidden=txs.length>0; $("transaction-empty").textContent="Операций пока нет. Добавь первую."; }

    const selectedKey=monthKey(monthCursor);
    if ($("analytics-month-label")) $("analytics-month-label").textContent=monthCursor.toLocaleDateString("ru-RU",{month:"long",year:"numeric"});
    const selected=finance.transactions.filter(t=>(t.date||"").slice(0,7)===selectedKey);
    const mi=selected.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0);
    const me=selected.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
    if ($("analytics-income")) $("analytics-income").textContent=money(mi);
    if ($("analytics-expense")) $("analytics-expense").textContent=money(me);
    if ($("analytics-net")) $("analytics-net").textContent=money(mi-me);
    const cats={}; selected.filter(t=>t.type==="expense").forEach(t=>cats[t.category]=(cats[t.category]||0)+t.amount);
    const entries=Object.entries(cats).sort((a,b)=>b[1]-a[1]), max=Math.max(1,...entries.map(x=>x[1]));
    if ($("category-breakdown")) $("category-breakdown").replaceChildren(...entries.map(([label,value])=>{
      const row=document.createElement("div");row.className="category-row";
      const head=document.createElement("div");head.className="category-row-head";
      const n=document.createElement("span");n.textContent=label;const v=document.createElement("b");v.textContent=money(value);head.append(n,v);
      const track=document.createElement("div");track.className="category-track";const bar=document.createElement("div");bar.className="category-fill";bar.style.width=`${value/max*100}%`;track.append(bar);
      row.append(head,track);return row;
    }));
    if ($("category-empty")) $("category-empty").hidden=entries.length>0;
    if (window.refreshAtlasDashboard) window.refreshAtlasDashboard();
    const bars=[];
    for(let i=5;i>=0;i--){const d=new Date(monthCursor.getFullYear(),monthCursor.getMonth()-i,1),k=monthKey(d);bars.push({label:d.toLocaleDateString("ru-RU",{month:"short"}),value:finance.transactions.filter(t=>t.type==="expense"&&(t.date||"").slice(0,7)===k).reduce((s,t)=>s+t.amount,0)});}
    const maxBar=Math.max(1,...bars.map(x=>x.value));
    if ($("monthly-trend")) $("monthly-trend").replaceChildren(...bars.map(x=>{const col=document.createElement("div");col.className="trend-column";const val=document.createElement("small");val.textContent=money(x.value);const track=document.createElement("div");track.className="trend-track";const bar=document.createElement("div");bar.className="trend-bar";bar.style.height=`${Math.max(3,x.value/maxBar*100)}%`;track.append(bar);const label=document.createElement("span");label.textContent=x.label;col.append(val,track,label);return col;}));
  }

  function renderHabits() {
    const list=$("habit-list");
    if (!list) return;
    list.replaceChildren(...habitsData.habits.map(h=>{
      const card=document.createElement("article");card.className="habit-card";
      const head=document.createElement("div");head.className="habit-card-top";
      const name=document.createElement("strong");name.textContent=h.name;
      const meta=document.createElement("small");meta.textContent=`Цель: ${h.target} раз(а) в неделю`;
      const main=document.createElement("div");main.className="habit-main";main.append(name,meta);
      const del=document.createElement("button");del.type="button";del.className="icon-button";del.textContent="×";del.addEventListener("click",()=>{habitsData.habits=habitsData.habits.filter(x=>x.id!==h.id);saveHabits("Привычка удалена");});
      head.append(main,del);
      const done=h.logs.includes(today());
      const check=document.createElement("button");check.type="button";check.className=`habit-check ${done?"checked":""}`;check.textContent=done?"✓ Выполнено сегодня":"Отметить выполнение";
      check.addEventListener("click",()=>{const d=today();h.logs=done?h.logs.filter(x=>x!==d):[...h.logs,d];saveHabits(done?"Отметка отменена":"Привычка выполнена");});
      const stats=document.createElement("div");stats.className="habit-stats";
      const last7=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;});
      const count=last7.filter(d=>h.logs.includes(d)).length;
      [["7 дней",`${count}/7`],["Серия",`${h.logs.length} отметок`]].forEach(([a,b])=>{const box=document.createElement("div");const l=document.createElement("small");l.textContent=a;const v=document.createElement("b");v.textContent=b;box.append(l,v);stats.append(box);});
      card.append(head,check,stats);return card;
    }));
    if ($("habit-empty")) $("habit-empty").hidden=habitsData.habits.length>0;
    const done=habitsData.habits.filter(h=>h.logs.includes(today())).length;
    if ($("habit-today-summary")) $("habit-today-summary").textContent=`${done} из ${habitsData.habits.length} выполнено сегодня`;
    if ($("habit-week-total")) $("habit-week-total").textContent=habitsData.habits.reduce((n,h)=>n+h.logs.filter(d=>{const dt=new Date(d+"T00:00:00"),now=new Date();const diff=(new Date(now.getFullYear(),now.getMonth(),now.getDate())-dt)/86400000;return diff>=0&&diff<7;}).length,0);
    if ($("habit-month-total")) $("habit-month-total").textContent=habitsData.habits.reduce((n,h)=>n+h.logs.filter(d=>{const dt=new Date(d+"T00:00:00"),now=new Date();const diff=(new Date(now.getFullYear(),now.getMonth(),now.getDate())-dt)/86400000;return diff>=0&&diff<30;}).length,0);
    if ($("habit-week-rate")) {const target=habitsData.habits.reduce((n,h)=>n+h.target,0);const count=Number($("habit-week-total")?.textContent)||0;$("habit-week-rate").textContent=target?`${Math.min(100,Math.round(count/target*100))}%`:"—";}
    if (window.refreshAtlasDashboard) window.refreshAtlasDashboard();
  }

  $("transaction-form")?.addEventListener("submit",e=>{
    e.preventDefault();
    const amount=Number($("transaction-amount").value), date=$("transaction-date").value;
    if(!Number.isFinite(amount)||amount<=0||!date){notify("Проверь сумму и дату");return;}
    finance.transactions.unshift({id:id(),type:$("transaction-type").value==="income"?"income":"expense",amount,category:$("transaction-category").value,date,note:$("transaction-note").value.trim()});
    if(!write(FINANCE_KEY,finance)){finance.transactions.shift();return;}
    e.currentTarget.reset();$("transaction-date").value=today();renderFinance();notify("Операция сохранена");
  });
  $("budget-form")?.addEventListener("submit",e=>{e.preventDefault();const value=Number($("monthly-budget").value);finance.budget=Number.isFinite(value)&&value>0?value:0;saveFinance("Бюджет сохранён");});
  $("goal-form")?.addEventListener("submit",e=>{e.preventDefault();const name=$("goal-name").value.trim(),target=Number($("goal-target").value);if(!name||!Number.isFinite(target)||target<=0){notify("Проверь название и сумму цели");return;}finance.goals.unshift({id:id(),name,target,saved:0,deadline:$("goal-deadline").value});if(!write(FINANCE_KEY,finance)){finance.goals.shift();return;}e.currentTarget.reset();renderFinance();notify("Финансовая цель создана");});
  $("habit-form")?.addEventListener("submit",e=>{
    e.preventDefault();
    const name=$("habit-name").value.trim(),target=Number($("habit-target").value)||7;
    if(!name){notify("Введи название привычки");return;}
    const habit={id:id(),name,target:Math.min(7,Math.max(1,target)),logs:[],createdAt:Date.now()};
    habitsData.habits.unshift(habit);
    if(!write(HABITS_KEY,habitsData)){habitsData.habits.shift();return;}
    e.currentTarget.reset();$("habit-target").value="7";renderHabits();notify("Привычка создана");
  });
  $("undo-transaction-delete")?.addEventListener("click", undoLastTransactionDelete);
  window.addEventListener("storage", event => {
    if (event.key === FINANCE_KEY) {
      const fresh = read(FINANCE_KEY, {transactions:[], goals:[], budget:0});
      if (fresh && Array.isArray(fresh.transactions) && Array.isArray(fresh.goals)) finance = fresh;
      renderFinance();
    }
    if (event.key === FINANCE_UNDO_KEY) {
      financeUndo = read(FINANCE_UNDO_KEY, []);
      if (!Array.isArray(financeUndo)) financeUndo = [];
      renderFinance();
    }
  });

  document.querySelectorAll("[data-finance-filter]").forEach(b=>b.addEventListener("click",()=>{filter=b.dataset.financeFilter;document.querySelectorAll("[data-finance-filter]").forEach(x=>x.classList.toggle("selected",x===b));renderFinance();}));
  $("finance-month-prev")?.addEventListener("click",()=>{monthCursor=new Date(monthCursor.getFullYear(),monthCursor.getMonth()-1,1);renderFinance();});
  $("finance-month-next")?.addEventListener("click",()=>{monthCursor=new Date(monthCursor.getFullYear(),monthCursor.getMonth()+1,1);renderFinance();});

  window.refreshAtlasDashboard = function() {
    const app = read(LEGACY_KEY, {});
    const tasks = Array.isArray(app.tasks) ? app.tasks : [];
    const projects = Array.isArray(app.projects) ? app.projects : [];
    const todayKey = today();
    const overdue = tasks.filter(t=>!t.done&&t.dueDate&&t.dueDate<todayKey).length;
    const activeProjects = projects.filter(p=>!p.archived&&!p.done);
    const net = finance.transactions.filter(t=>(t.date||"").slice(0,7)===todayKey.slice(0,7))
      .reduce((sum,t)=>sum+(t.type==="income"?t.amount:-t.amount),0);
    const completedHabits = habitsData.habits.filter(h=>h.logs.includes(todayKey)).length;
    const set=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
    set("home-finance-net",money(net));
    set("home-finance-hint",`Операций за месяц: ${finance.transactions.filter(t=>(t.date||"").slice(0,7)===todayKey.slice(0,7)).length}`);
    set("home-habit-count",`${completedHabits}/${habitsData.habits.length}`);
    set("home-habit-hint",habitsData.habits.length?"Выполнено сегодня":"Добавь первую привычку");
    set("home-active-projects",String(activeProjects.length));
    set("home-project-hint",`${projects.filter(p=>p.archived).length} в архиве`);
    set("home-overdue-count",String(overdue));
    const summary=$("home-daily-summary");
    if(summary){
      const lines=[
        ["Задачи",`${tasks.filter(t=>t.done).length} из ${tasks.length} выполнено`],
        ["Привычки",`${completedHabits} из ${habitsData.habits.length} отмечено`],
        ["Финансовый результат",money(net)]
      ];
      summary.replaceChildren(...lines.map(([label,value])=>{const row=document.createElement("div");row.className="summary-line";const a=document.createElement("span");a.textContent=label;const b=document.createElement("strong");b.textContent=value;row.append(a,b);return row;}));
    }
    const deadlineList=$("home-project-deadlines");
    if(deadlineList){
      const upcoming=activeProjects.filter(p=>p.deadline&&p.deadline>=todayKey).sort((a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,4);
      deadlineList.replaceChildren(...upcoming.map(p=>{const row=document.createElement("div");row.className="dashboard-deadline";const info=document.createElement("div");const name=document.createElement("strong");name.textContent=p.name;const meta=document.createElement("small");meta.textContent="Дедлайн проекта";info.append(name,meta);const date=document.createElement("b");date.textContent=formatDate(p.deadline);row.append(info,date);return row;}));
      const empty=$("home-project-deadlines-empty");if(empty)empty.hidden=upcoming.length>0;
    }
  };

  // Ensure date field has a value and render once after the base application has initialized.
  if ($("transaction-date") && !$("transaction-date").value) $("transaction-date").value=today();
  renderFinance();
  renderHabits();
})();