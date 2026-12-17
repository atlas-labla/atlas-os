const STORAGE_KEY = "atlas-os-v1";
const EVENTS_STORAGE_KEY = "atlas-os-events-v1";
const PROFILE_DB_NAME = "atlas-os-profile-v2";
const PROFILE_DB_STORE = "assets";
let profileAvatarObjectUrl = "";
function openProfileDB(){return new Promise((resolve,reject)=>{if(!("indexedDB" in window))return reject(new Error("Браузер не поддерживает хранилище фото"));const request=indexedDB.open(PROFILE_DB_NAME,1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(PROFILE_DB_STORE))request.result.createObjectStore(PROFILE_DB_STORE);};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("Не удалось открыть хранилище фото"));request.onblocked=()=>reject(new Error("Хранилище занято другой вкладкой Atlas OS"));});}
async function profileAsset(action,value){const db=await openProfileDB();return new Promise((resolve,reject)=>{let tx,request;try{tx=db.transaction(PROFILE_DB_STORE,"readwrite");const store=tx.objectStore(PROFILE_DB_STORE);request=action==="get"?store.get("avatar"):action==="delete"?store.delete("avatar"):store.put(value,"avatar");}catch(err){db.close();reject(err);return;}let result;if(request)request.onsuccess=()=>{result=request.result;};tx.oncomplete=()=>{db.close();resolve(result??true);};tx.onerror=()=>{const err=tx.error||new Error("Ошибка записи фото");db.close();reject(err);};tx.onabort=()=>{const err=tx.error||new Error("Операция с фото отменена");db.close();reject(err);};});}
const $ = s => document.querySelector(s);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

function loadData() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    return {
      tasks: Array.isArray(s.tasks) ? s.tasks.map(t => ({id:t.id||uid(),text:t.text||"",done:!!t.done,priority:t.priority||"normal",category:t.category||"Личное",dueDate:t.dueDate||"",projectId:t.projectId||""})) : [],
      notes: Array.isArray(s.notes) ? s.notes.map(n => ({id:n.id||uid(),text:n.text||"",createdAt:n.createdAt||Date.now()})) : [],
      settings: {name:s.settings?.name||"",avatar:""},
      projects: Array.isArray(s.projects) ? s.projects.map(p => ({
        id:p.id||uid(), name:p.name||"Без названия", description:p.description||"",
        done:!!p.done, archived:!!p.archived, priority:p.priority||"normal",
        deadline:p.deadline||"", subtasks:Array.isArray(p.subtasks)?p.subtasks.map(st=>({id:st.id||uid(),text:st.text||"",done:!!st.done})):[],
        createdAt:p.createdAt||Date.now()
      })) : [],
      events: (()=>{ try { const saved=JSON.parse(localStorage.getItem(EVENTS_STORAGE_KEY)); if(Array.isArray(saved)) return saved; } catch {} return Array.isArray(s.events)?s.events:[]; })(),
      transactions: Array.isArray(s.transactions) ? s.transactions.map(t=>({
        id:t.id||uid(), type:t.type==="income"?"income":"expense",
        amount:Math.max(0,Number(t.amount)||0), category:String(t.category||"Другое"),
        date:t.date||new Date().toISOString().slice(0,10), note:String(t.note||"")
      })) : [],
      financeGoals: Array.isArray(s.financeGoals) ? s.financeGoals.map(g=>({
        id:g.id||uid(), name:String(g.name||"Цель"), target:Math.max(1,Number(g.target)||1),
        saved:Math.max(0,Number(g.saved)||0), deadline:g.deadline||"", createdAt:g.createdAt||Date.now()
      })) : [],
      monthlyBudget: Math.max(0,Number(s.monthlyBudget)||0),
      habits: Array.isArray(s.habits) ? s.habits.map(h=>({id:h.id||uid(),name:String(h.name||"Привычка"),target:Math.min(7,Math.max(1,Number(h.target)||7)),logs:Array.isArray(h.logs)?[...new Set(h.logs.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)))]:[],createdAt:h.createdAt||Date.now()})) : []
    };
   } catch { return {tasks:[],notes:[],settings:{name:"",avatar:""},projects:[],events:[],transactions:[],financeGoals:[],monthlyBudget:0,habits:[]}; }
}
let data = loadData(), currentFilter = "all", editingNoteId = null, currentProjectFilter = "active", currentFinanceFilter = "all";
let analyticsMonth = new Date(new Date().getFullYear(),new Date().getMonth(),1);
let calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = calendarKey(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());
function toast(msg) {
  const el=$("#toast"); el.textContent=msg; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2200);
}
function writeVerified(key,value) { const payload=JSON.stringify(value); localStorage.setItem(key,payload); if(localStorage.getItem(key)!==payload) throw new Error(`Storage verification failed: ${key}`); }
function persistEvents(events=data.events) { writeVerified(EVENTS_STORAGE_KEY,events); }
function save(msg) { try { const snapshot={...data,settings:{...data.settings,avatar:""},events:[]}; writeVerified(STORAGE_KEY,snapshot); render(); if(msg)toast(msg); return true; } catch(err) { console.error("Atlas OS save failed:",err); toast("Не удалось сохранить изменения. Создай резервную копию и проверь память браузера."); return false; } }
try { if(!localStorage.getItem(EVENTS_STORAGE_KEY)&&data.events.length) persistEvents(); } catch(err) { console.warn("Atlas OS event migration:",err); }
function formatDate(v) { if(!v)return "Без срока"; return new Date(v+"T00:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"short"}); }
function safeDate(v) { return v ? new Date(v+"T00:00:00") : null; }

function taskRow(t) {
  const li=document.createElement("li"); li.className=`task-item ${t.done?"done":""}`;
  const c=document.createElement("input"); c.type="checkbox"; c.checked=t.done; c.setAttribute("aria-label","Отметить задачу");
  c.addEventListener("change",()=>{t.done=c.checked;save("Статус задачи обновлён");});
  const s=document.createElement("span"); s.className="task-title"; s.textContent=t.text;
  const d=document.createElement("button"); d.className="delete-button"; d.textContent="×"; d.setAttribute("aria-label","Удалить задачу");
  d.addEventListener("click",()=>{data.tasks=data.tasks.filter(x=>x.id!==t.id);save("Задача удалена");});
  li.append(c,s,d); return li;
}
function taskCard(t) {
  const card=document.createElement("article"); card.className=`task-card ${t.done?"done":""}`;
  const top=document.createElement("div"); top.className="task-card-top";
  const c=document.createElement("input"); c.type="checkbox"; c.checked=t.done;
  c.addEventListener("change",()=>{t.done=c.checked;save("Статус задачи обновлён");});
  const main=document.createElement("div"); main.className="task-card-main";
  const title=document.createElement("div"); title.className="task-card-title"; title.textContent=t.text;
  const meta=document.createElement("div"); meta.className="task-meta";
  const p=document.createElement("span"); p.className=`priority ${t.priority}`; p.textContent=t.priority==="high"?"Высокий приоритет":t.priority==="low"?"Низкий приоритет":"Обычный";
  const cat=document.createElement("span"); cat.textContent=t.category;
  const due=document.createElement("span"); due.className="due"; due.textContent=formatDate(t.dueDate);
  if(t.dueDate&&!t.done&&t.dueDate<new Date().toISOString().slice(0,10)){due.classList.add("overdue");due.textContent+=" · просрочено";}
  meta.append(p,cat,due); main.append(title,meta);
  const del=document.createElement("button"); del.className="icon-button"; del.textContent="×"; del.setAttribute("aria-label","Удалить задачу");
  del.addEventListener("click",()=>{data.tasks=data.tasks.filter(x=>x.id!==t.id);save("Задача удалена");});
  top.append(c,main,del); card.append(top); return card;
}
function noteCard(n, compact=false) {
  const card=document.createElement("article"); card.className="note-card";
  const top=document.createElement("div"); top.className="note-card-top";
  const main=document.createElement("div"); main.className="note-card-main";
  const body=document.createElement("div"); body.className="note-card-body"; body.textContent=n.text;
  const time=document.createElement("time"); time.textContent=new Date(n.createdAt).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  main.append(body,time); top.append(main);
  if(!compact){
    const actions=document.createElement("div"); actions.className="note-card-actions";
    const edit=document.createElement("button"); edit.className="icon-button"; edit.textContent="✎"; edit.setAttribute("aria-label","Редактировать заметку");
    edit.addEventListener("click",()=>{editingNoteId=n.id;$("#note-input").value=n.text;$("#note-editor-label").firstChild.textContent="Редактирование заметки";$("#note-submit").textContent="Сохранить изменения";$("#cancel-note-edit").hidden=false;showScreen("notes");$("#note-input").focus();});
    const del=document.createElement("button"); del.className="icon-button"; del.textContent="×"; del.setAttribute("aria-label","Удалить заметку");
    del.addEventListener("click",()=>{data.notes=data.notes.filter(x=>x.id!==n.id);if(editingNoteId===n.id)resetNote();save("Заметка удалена");});
    actions.append(edit,del);top.append(actions);
  }
  card.append(top);return card;
}
function projectCard(p) {
  const card=document.createElement("article");card.className="project-card project-card-expanded";
  const top=document.createElement("div");top.className="project-card-top";
  const main=document.createElement("div");main.className="project-main";
  const title=document.createElement("div");title.className="project-title";title.textContent=p.name;
  const desc=document.createElement("div");desc.className="project-description";desc.textContent=p.description||"Описание не добавлено.";
  const meta=document.createElement("div");meta.className="project-meta";
  const priority=document.createElement("span");priority.className=`priority ${p.priority||"normal"}`;priority.textContent=p.priority==="high"?"Высокий приоритет":p.priority==="low"?"Низкий приоритет":"Обычный";
  const deadline=document.createElement("span");deadline.className="project-deadline";deadline.textContent=p.deadline?`Дедлайн: ${formatDate(p.deadline)}`:"Без дедлайна";
  meta.append(priority,deadline);main.append(title,desc,meta);
  const archive=document.createElement("button");archive.className=`project-status ${p.archived?"done":""}`;archive.textContent=p.archived?"В архиве":"В работе";
  archive.addEventListener("click",()=>{p.archived=!p.archived;save(p.archived?"Проект отправлен в архив":"Проект восстановлен");});
  const del=document.createElement("button");del.className="icon-button";del.textContent="×";del.setAttribute("aria-label","Удалить проект");
  del.addEventListener("click",()=>{if(!confirm("Удалить проект? Связанные задачи останутся, но потеряют связь с проектом."))return;data.projects=data.projects.filter(x=>x.id!==p.id);data.tasks.forEach(t=>{if(t.projectId===p.id)t.projectId="";});save("Проект удалён");});
  top.append(main,archive,del);card.append(top);

  const total=p.subtasks.length, done=p.subtasks.filter(st=>st.done).length, pct=total?Math.round(done/total*100):0;
  const progress=document.createElement("div");progress.className="project-progress-wrap";
  const progressHead=document.createElement("div");progressHead.className="project-progress-head";
  const progressLabel=document.createElement("span");progressLabel.textContent="Прогресс";
  const progressValue=document.createElement("b");progressValue.textContent=`${pct}%`;
  const track=document.createElement("div");track.className="project-progress-track";
  const fill=document.createElement("div");fill.className="project-progress-fill";fill.style.width=`${pct}%`;track.append(fill);
  progressHead.append(progressLabel,progressValue);progress.append(progressHead,track);card.append(progress);

  const subHead=document.createElement("div");subHead.className="subtask-heading";subHead.textContent=`Этапы и подзадачи (${done}/${total})`;card.append(subHead);
  const subList=document.createElement("div");subList.className="subtask-list";
  p.subtasks.forEach(st=>{
    const row=document.createElement("label");row.className=`subtask-row ${st.done?"done":""}`;
    const cb=document.createElement("input");cb.type="checkbox";cb.checked=st.done;cb.addEventListener("change",()=>{st.done=cb.checked;save("Прогресс проекта обновлён");});
    const txt=document.createElement("span");txt.textContent=st.text;
    const remove=document.createElement("button");remove.type="button";remove.className="delete-button";remove.textContent="×";remove.setAttribute("aria-label","Удалить подзадачу");
    remove.addEventListener("click",ev=>{ev.preventDefault();p.subtasks=p.subtasks.filter(x=>x.id!==st.id);save("Подзадача удалена");});
    row.append(cb,txt,remove);subList.append(row);
  });
  if(!total){const empty=document.createElement("p");empty.className="empty-state";empty.textContent="Добавь этапы, чтобы отслеживать прогресс.";subList.append(empty);}
  card.append(subList);
  const addForm=document.createElement("form");addForm.className="subtask-add";
  const input=document.createElement("input");input.type="text";input.maxLength=100;input.placeholder="Новая подзадача или этап";input.required=true;
  const add=document.createElement("button");add.type="submit";add.className="secondary-button";add.textContent="Добавить";
  addForm.append(input,add);
  addForm.addEventListener("submit",ev=>{ev.preventDefault();const text=input.value.trim();if(!text)return;p.subtasks.push({id:uid(),text,done:false});save("Этап добавлен");});
  card.append(addForm);
  const linked=data.tasks.filter(t=>t.projectId===p.id);
  if(linked.length){
    const linkedTitle=document.createElement("div");linkedTitle.className="subtask-heading";linkedTitle.textContent=`Связанные задачи (${linked.length})`;card.append(linkedTitle);
    linked.slice(0,4).forEach(t=>{const line=document.createElement("div");line.className="linked-task";line.textContent=`${t.done?"✓ ":""}${t.text}`;card.append(line);});
  }
  return card;
}
function renderProjectSelect(){
  const select=$("#task-project");if(!select)return;
  const current=select.value;
  select.replaceChildren(new Option("Без проекта",""));
  data.projects.filter(p=>!p.archived).forEach(p=>select.add(new Option(p.name,p.id)));
  if([...select.options].some(o=>o.value===current))select.value=current;
}
function refreshEventViews(){
  // Обновляем календарь независимо от остальных модулей: ошибка рендера
  // финансов или привычек не должна блокировать интерфейс событий.
  renderCalendar();
  const list=$("#event-list");
  if(list)list.replaceChildren(...[...data.events].sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||""))).map(eventCard));
  const empty=$("#event-empty"); if(empty)empty.hidden=data.events.length>0;
  const count=$("#home-event-count"); if(count)count.textContent=String(data.events.length);
}

function eventCard(e) {
  const card=document.createElement("article");card.className="event-card";
  const top=document.createElement("div");top.className="event-card-top";
  const main=document.createElement("div");main.className="event-main";
  const title=document.createElement("div");title.className="event-title";title.textContent=e.title;
  const date=document.createElement("div");date.className="event-date-label";date.textContent=`${formatDate(e.date)}${e.time?" · "+e.time:""}`;
  const desc=document.createElement("div");desc.className="project-description";desc.textContent=e.description||"";
  main.append(title,date);if(e.description)main.append(desc);
  const del=document.createElement("button");del.className="icon-button";del.textContent="×";del.setAttribute("aria-label","Удалить событие");
  del.addEventListener("click",(ev)=>{
    ev.preventDefault(); ev.stopPropagation();
    const previous=data.events;
    const next=previous.filter(x=>x.id!==e.id);
    if(next.length===previous.length)return;
    // Сначала отдельно подтверждаем запись. Ошибка отрисовки не должна
    // маскироваться под ошибку хранилища или откатывать уже записанные данные.
    try {
      persistEvents(next);
    } catch(err) {
      console.error("Atlas OS event delete storage failure:",err);
      toast("Не удалось удалить событие: браузер не подтвердил запись.");
      return;
    }
    data.events=next;
    try { refreshEventViews(); }
    catch(err) {
      console.error("Atlas OS event delete view refresh failure:",err);
      try { renderCalendar(); } catch(renderErr) { console.error("Calendar redraw failed:",renderErr); }
      const list=$("#event-list");
      if(list) list.replaceChildren(...data.events.slice().sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||""))).map(eventCard));
    }
    toast("Событие удалено");
  });
  top.append(main,del);card.append(top);return card;
}
function calendarKey(year, month, day) {
  return `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
}
function renderCalendar() {
  const year=calendarCursor.getFullYear(), month=calendarCursor.getMonth();
  const monthStart=calendarKey(year,month,1);
  const daysInMonth=new Date(year,month+1,0).getDate();
  const monthEnd=calendarKey(year,month,daysInMonth);
  const monthLabel=calendarCursor.toLocaleDateString("ru-RU",{month:"long",year:"numeric"});
  $("#calendar-month-label").textContent=monthLabel;
  const firstDay=new Date(year,month,1);
  const mondayOffset=(firstDay.getDay()+6)%7;
  const now=new Date();
  const todayKey=calendarKey(now.getFullYear(),now.getMonth(),now.getDate());
  const eventCounts=new Map(), taskCounts=new Map();
  data.events.filter(e=>e.date).forEach(e=>eventCounts.set(e.date,(eventCounts.get(e.date)||0)+1));
  // Показываем все задачи с дедлайном, включая уже выполненные: это полный обзор месяца.
  data.tasks.filter(t=>t.dueDate).forEach(t=>taskCounts.set(t.dueDate,(taskCounts.get(t.dueDate)||0)+1));
  const cells=[];
  for(let day=1;day<=daysInMonth;day++){
    const key=calendarKey(year,month,day);
    const b=document.createElement("button");b.type="button";b.className="calendar-day";
    if(key===todayKey)b.classList.add("today");
    if(key===selectedCalendarDate)b.classList.add("selected");
    const number=document.createElement("span");number.className="calendar-day-number";number.textContent=day;
    const markers=document.createElement("span");markers.className="calendar-day-markers";
    const eventCount=eventCounts.get(key)||0, taskCount=taskCounts.get(key)||0;
    if(eventCount){const marker=document.createElement("span");marker.className="calendar-marker-label event-marker";marker.innerHTML=`<i></i><small>${eventCount}</small>`;markers.append(marker);}
    if(taskCount){const marker=document.createElement("span");marker.className="calendar-marker-label task-marker";marker.innerHTML=`<i></i><small>${taskCount}</small>`;markers.append(marker);}
    if(!eventCount&&!taskCount){const blank=document.createElement("span");blank.className="calendar-no-marker";blank.textContent="·";markers.append(blank);}
    b.append(number,markers);
    b.setAttribute("aria-label",`${day} ${new Date(year,month,day).toLocaleDateString("ru-RU",{month:"long"})}. Событий: ${eventCount}, задач: ${taskCount}`);
    b.addEventListener("click",()=>{selectedCalendarDate=key;$("#event-date").value=key;renderCalendar();});
    cells.push(b);
  }
  // Ровно столько пустых ячеек, сколько нужно для выравнивания первого дня недели.
  for(let i=0;i<mondayOffset;i++){const blank=document.createElement("span");blank.className="calendar-day calendar-blank";blank.setAttribute("aria-hidden","true");cells.unshift(blank);}
  $("#calendar-grid").replaceChildren(...cells);

  const monthItems=[
    ...data.events.filter(e=>e.date>=monthStart&&e.date<=monthEnd).map(e=>({date:e.date,time:e.time||"",kind:"event",node:eventCard(e)})),
    ...data.tasks.filter(t=>t.dueDate&&t.dueDate>=monthStart&&t.dueDate<=monthEnd).map(t=>({date:t.dueDate,time:"",kind:"task",node:taskCard(t)})),
    ...data.tasks.filter(t=>!t.dueDate).map(t=>({date:"9999-12-31",time:"",kind:"undated",node:taskCard(t)}))
  ].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  const agenda=$("#month-agenda");
  if(agenda){
    const groups=[];let lastDate="";
    monthItems.forEach(item=>{
      if(item.date!==lastDate){
        const heading=document.createElement("h4");heading.className="month-agenda-date";
        heading.textContent=item.kind==="undated"?"Задачи без срока":new Date(item.date+"T00:00:00").toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long"});
        groups.push(heading);lastDate=item.date;
      }
      groups.push(item.node);
    });
    if(!monthItems.length){const empty=document.createElement("p");empty.className="empty-state";empty.textContent="В этом месяце пока нет событий и задач с дедлайнами.";groups.push(empty);}
    agenda.replaceChildren(...groups);
    const count=$("#month-agenda-count");if(count)count.textContent=String(monthItems.length);
  }
  const selected=selectedCalendarDate;
  const selectedDate=new Date(selected+"T00:00:00");
  $("#selected-date-label").textContent=selectedDate.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long"});
  const dayEvents=data.events.filter(e=>e.date===selected).sort((a,b)=>(a.time||"").localeCompare(b.time||""));
  const dayTasks=data.tasks.filter(t=>t.dueDate===selected);
  const agendaItems=[...dayEvents.map(eventCard),...dayTasks.map(taskCard)];
  $("#selected-day-events").replaceChildren(...agendaItems);
  $("#selected-day-empty").hidden=agendaItems.length>0;
  $("#selected-day-empty").textContent="На эту дату событий и задач нет.";
}

function rubles(value) {
  return new Intl.NumberFormat("ru-RU",{style:"currency",currency:"RUB",maximumFractionDigits:0}).format(Number(value)||0);
}
function currentMonthKey() {
  const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
}
function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`;
}
function renderAnalytics() {
  const key=monthKey(analyticsMonth);
  const label=analyticsMonth.toLocaleDateString("ru-RU",{month:"long",year:"numeric"});
  $("#analytics-month-label").textContent=label.charAt(0).toUpperCase()+label.slice(1);
  const monthTx=data.transactions.filter(t=>(t.date||"").slice(0,7)===key);
  const income=monthTx.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0);
  const expense=monthTx.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
  $("#analytics-income").textContent=rubles(income);
  $("#analytics-expense").textContent=rubles(expense);
  const net=$("#analytics-net");net.textContent=(income-expense>=0?"+":"−")+rubles(Math.abs(income-expense));net.className=income-expense>=0?"finance-positive":"finance-negative";

  const byCategory={};
  monthTx.filter(t=>t.type==="expense").forEach(t=>byCategory[t.category]=(byCategory[t.category]||0)+t.amount);
  const entries=Object.entries(byCategory).sort((a,b)=>b[1]-a[1]);
  const max=entries[0]?.[1]||1;
  $("#category-breakdown").replaceChildren(...entries.map(([name,value])=>{
    const row=document.createElement("div");row.className="category-row";
    const head=document.createElement("div");head.className="category-row-head";
    const title=document.createElement("span");title.textContent=name;
    const amount=document.createElement("b");amount.textContent=rubles(value);
    head.append(title,amount);
    const track=document.createElement("div");track.className="category-track";
    const fill=document.createElement("div");fill.className="category-fill";fill.style.width=`${value/max*100}%`;track.append(fill);
    const share=document.createElement("small");share.textContent=expense?`${Math.round(value/expense*100)}% расходов`:"";
    row.append(head,track,share);return row;
  }));
  $("#category-empty").hidden=entries.length>0;

  const months=[];
  for(let i=5;i>=0;i--){
    const d=new Date(analyticsMonth.getFullYear(),analyticsMonth.getMonth()-i,1);
    const k=monthKey(d);
    const amount=data.transactions.filter(t=>t.type==="expense"&&(t.date||"").slice(0,7)===k).reduce((s,t)=>s+t.amount,0);
    months.push({label:d.toLocaleDateString("ru-RU",{month:"short"}).replace(".",""),amount});
  }
  const maxExpense=Math.max(1,...months.map(m=>m.amount));
  $("#monthly-trend").replaceChildren(...months.map(m=>{
    const col=document.createElement("div");col.className="trend-column";
    const val=document.createElement("small");val.textContent=m.amount?new Intl.NumberFormat("ru-RU",{notation:"compact",maximumFractionDigits:1}).format(m.amount):"0";
    const track=document.createElement("div");track.className="trend-track";
    const bar=document.createElement("div");bar.className="trend-bar";bar.style.height=`${Math.max(3,m.amount/maxExpense*100)}%`;track.append(bar);
    const month=document.createElement("span");month.textContent=m.label;
    col.append(val,track,month);return col;
  }));
}
function renderFinance() {
  const month=currentMonthKey();
  const monthTransactions=data.transactions.filter(t=>String(t.date||"").slice(0,7)===month);
  const totalIncome=data.transactions.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0);
  const totalExpense=data.transactions.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
  const monthIncome=monthTransactions.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0);
  const monthExpense=monthTransactions.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
  $("#finance-balance").textContent=rubles(totalIncome-totalExpense);
  $("#finance-income").textContent=rubles(monthIncome);
  $("#finance-expense").textContent=rubles(monthExpense);
  $("#finance-month-label").textContent=new Date().toLocaleDateString("ru-RU",{month:"long",year:"numeric"});
  $("#monthly-budget").value=data.monthlyBudget||"";
  $("#budget-spent-label").textContent=`Потрачено: ${rubles(monthExpense)}`;
  const remaining=data.monthlyBudget-monthExpense;
  $("#budget-remaining").textContent=data.monthlyBudget?`${remaining>=0?"Осталось":"Превышение"}: ${rubles(Math.abs(remaining))}`:"Лимит не задан";
  $("#budget-progress").style.width=data.monthlyBudget?`${Math.min(100,monthExpense/data.monthlyBudget*100)}%`:"0%";
  $("#budget-progress").style.background=monthExpense>data.monthlyBudget&&data.monthlyBudget?"linear-gradient(90deg,#d66b78,#ed9b9b)":"linear-gradient(90deg,#8060d1,#c4adff)";

  const goals=data.financeGoals;
  $("#finance-goals").replaceChildren(...goals.map(g=>{
    const card=document.createElement("article");card.className="finance-goal-card";
    const head=document.createElement("div");head.className="finance-goal-head";
    const name=document.createElement("strong");name.textContent=g.name;
    const pct=document.createElement("b");pct.textContent=`${Math.min(100,Math.round(g.saved/g.target*100))}%`;
    head.append(name,pct);
    const amounts=document.createElement("div");amounts.className="finance-goal-amounts";amounts.textContent=`${rubles(g.saved)} из ${rubles(g.target)}${g.deadline?" · до "+formatDate(g.deadline):""}`;
    const track=document.createElement("div");track.className="project-progress-track";
    const fill=document.createElement("div");fill.className="project-progress-fill";fill.style.width=`${Math.min(100,g.saved/g.target*100)}%`;track.append(fill);
    const actions=document.createElement("form");actions.className="goal-contribute";
    const input=document.createElement("input");input.type="number";input.min="1";input.step="1";input.placeholder="Внести, ₽";input.inputMode="numeric";input.required=true;
    const add=document.createElement("button");add.type="submit";add.className="secondary-button";add.textContent="Пополнить";
    const del=document.createElement("button");del.type="button";del.className="delete-button";del.textContent="Удалить";del.addEventListener("click",()=>{if(confirm("Удалить финансовую цель?")){data.financeGoals=data.financeGoals.filter(x=>x.id!==g.id);save("Цель удалена");}});
    actions.append(input,add,del);
    actions.addEventListener("submit",e=>{e.preventDefault();const amount=Number(input.value);if(!Number.isFinite(amount)||amount<=0)return;g.saved+=amount;save("Накопления обновлены");});
    card.append(head,amounts,track,actions);return card;
  }));
  $("#finance-goals-empty").hidden=goals.length>0;

  const txs=[...data.transactions].filter(t=>currentFinanceFilter==="all"||t.type===currentFinanceFilter)
    .sort((a,b)=>(b.date||"").localeCompare(a.date||"")||b.id.localeCompare(a.id));
  $("#transaction-list").replaceChildren(...txs.map(t=>{
    const row=document.createElement("article");row.className="transaction-row";
    const info=document.createElement("div");info.className="transaction-info";
    const title=document.createElement("strong");title.textContent=t.category;
    const sub=document.createElement("small");sub.textContent=`${formatDate(t.date)}${t.note?" · "+t.note:""}`;
    info.append(title,sub);
    const amount=document.createElement("b");amount.className=t.type==="income"?"finance-positive":"finance-negative";
    amount.textContent=`${t.type==="income"?"+":"−"}${rubles(t.amount)}`;
    const del=document.createElement("button");del.type="button";del.className="delete-button";del.textContent="×";del.setAttribute("aria-label","Удалить операцию");
    del.addEventListener("click",()=>{if(confirm("Удалить эту операцию?")){data.transactions=data.transactions.filter(x=>x.id!==t.id);save("Операция удалена");}});
    row.append(info,amount,del);return row;
  }));
  $("#transaction-empty").hidden=txs.length>0;
  $("#transaction-empty").textContent=currentFinanceFilter==="all"?"Операций пока нет. Добавь первую.":"Операций в этой категории пока нет.";
  renderAnalytics();
}

function dateKey(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
function dayShift(key,delta){const d=new Date(key+"T00:00:00");d.setDate(d.getDate()+delta);return dateKey(d);}
function habitStats(h){
  const today=dateKey(),last7=Array.from({length:7},(_,i)=>dayShift(today,-6+i)),last30=Array.from({length:30},(_,i)=>dayShift(today,-29+i));
  const count7=last7.filter(x=>h.logs.includes(x)).length,count30=last30.filter(x=>h.logs.includes(x)).length;
  let streak=0, cursor=h.logs.includes(today)?today:dayShift(today,-1);
  while(h.logs.includes(cursor)&&streak<3650){streak++;cursor=dayShift(cursor,-1);}
  return {count7,count30,streak,pct7:Math.round(count7/7*100),pct30:Math.round(count30/30*100)};
}
function habitCard(h){
  const card=document.createElement("article");card.className="habit-card";
  const top=document.createElement("div");top.className="habit-card-top";
  const main=document.createElement("div");main.className="habit-main";
  const name=document.createElement("strong");name.textContent=h.name;
  const meta=document.createElement("small");meta.textContent=`Цель: ${h.target} ${h.target===1?"раз":"раза"} в неделю`;
  main.append(name,meta);
  const del=document.createElement("button");del.type="button";del.className="icon-button";del.textContent="×";del.setAttribute("aria-label","Удалить привычку");del.addEventListener("click",()=>{if(confirm(`Удалить привычку «${h.name}» и её историю?`)){data.habits=data.habits.filter(x=>x.id!==h.id);save("Привычка удалена");}});
  top.append(main,del);
  const today=dateKey(),done=h.logs.includes(today);
  const check=document.createElement("button");check.type="button";check.className=`habit-check ${done?"checked":""}`;check.textContent=done?"✓ Выполнено сегодня":"Отметить выполнение";
  check.addEventListener("click",()=>{h.logs=done?h.logs.filter(x=>x!==today):[...h.logs,today];save(done?"Отметка отменена":"Привычка выполнена");});
  const st=habitStats(h);const stats=document.createElement("div");stats.className="habit-stats";
  [["Серия",`${st.streak} дн.`],["7 дней",`${st.count7}/7`],["30 дней",`${st.count30}/30`]].forEach(([a,b])=>{const box=document.createElement("div");const l=document.createElement("small");l.textContent=a;const v=document.createElement("b");v.textContent=b;box.append(l,v);stats.append(box);});
  const week=document.createElement("div");week.className="habit-week";const labels=["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];const mondayOffset=(new Date(today+"T00:00:00").getDay()+6)%7;const monday=dayShift(today,-mondayOffset);
  labels.forEach((label,i)=>{const cell=document.createElement("div");cell.className="habit-day"+(h.logs.includes(dayShift(monday,i))?" done":"")+(dayShift(monday,i)===today?" current":"");const dot=document.createElement("span");dot.textContent=h.logs.includes(dayShift(monday,i))?"✓":"·";const txt=document.createElement("small");txt.textContent=label;cell.append(dot,txt);week.append(cell);});
  card.append(top,check,stats,week);return card;
}
function renderHabits(){
 const habits=data.habits;$("#habit-list").replaceChildren(...habits.map(habitCard));$("#habit-empty").hidden=habits.length>0;
 const total=habits.length,done=habits.filter(h=>h.logs.includes(dateKey())).length;$("#habit-today-summary").textContent=`${done} из ${total} выполнено сегодня`;
 const s7=habits.reduce((n,h)=>n+habitStats(h).count7,0),s30=habits.reduce((n,h)=>n+habitStats(h).count30,0);
 $("#habit-week-total").textContent=s7;$("#habit-month-total").textContent=s30;
 const weeklyTarget=habits.reduce((n,h)=>n+h.target,0);$("#habit-week-rate").textContent=weeklyTarget?`${Math.min(100,Math.round(s7/weeklyTarget*100))}%`:"—";
}

function render() {
  const done=data.tasks.filter(t=>t.done).length;
  $("#home-task-count").textContent=`${done}/${data.tasks.length}`;
  $("#home-task-hint").textContent=data.tasks.length?`Осталось: ${data.tasks.length-done}`:"Начни с небольшой цели";
  $("#home-note-count").textContent=data.notes.length;
  $("#home-task-list").replaceChildren(...data.tasks.slice(0,3).map(taskRow));
  $("#home-note-list").replaceChildren(...data.notes.slice(0,2).map(n=>noteCard(n,true)));
  $("#home-empty-tasks").hidden=data.tasks.length>0;$("#home-empty-notes").hidden=data.notes.length>0;

  const tasks=data.tasks.filter(t=>currentFilter==="all"||(currentFilter==="active"?!t.done:t.done));
  $("#task-screen-list").replaceChildren(...tasks.map(taskCard));$("#task-screen-empty").hidden=tasks.length>0;

  const q=$("#note-search").value.trim().toLowerCase();
  const notes=data.notes.filter(n=>n.text.toLowerCase().includes(q));
  $("#note-screen-list").replaceChildren(...notes.map(n=>noteCard(n)));
  $("#note-screen-empty").hidden=notes.length>0;
  $("#note-screen-empty").textContent=q?"По запросу ничего не найдено.":"Заметок пока нет.";

  const upcoming=data.tasks.filter(t=>!t.done&&t.dueDate).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,3);
  $("#upcoming-tasks").replaceChildren(...upcoming.map(t=>{
    const card=document.createElement("div");card.className="upcoming-card";
    const dt=safeDate(t.dueDate);const date=document.createElement("div");date.className="date-block";
    const day=document.createElement("strong");day.textContent=dt.toLocaleDateString("ru-RU",{day:"2-digit"});
    const month=document.createElement("small");month.textContent=dt.toLocaleDateString("ru-RU",{month:"short"});date.append(day,month);
    const main=document.createElement("div");main.style.flex="1";main.style.minWidth="0";
    const title=document.createElement("div");title.className="upcoming-title";title.textContent=t.text;
    const sub=document.createElement("div");sub.className="upcoming-sub";sub.textContent=`${t.category} · ${t.priority==="high"?"Высокий приоритет":t.priority==="low"?"Низкий приоритет":"Обычный"}`;
    main.append(title,sub);card.append(date,main);return card;
  }));
  $("#upcoming-empty").hidden=upcoming.length>0;
  $("#home-project-count").textContent=`${data.projects.length} проектов`;
  $("#home-event-count").textContent=`${data.events.length} событий`;
  const visibleProjects=data.projects.filter(p=>currentProjectFilter==="all"||(currentProjectFilter==="archived"?p.archived:!p.archived));
  $("#project-list").replaceChildren(...visibleProjects.map(projectCard));$("#project-empty").hidden=visibleProjects.length>0;
  $("#project-empty").textContent=currentProjectFilter==="archived"?"Архив проектов пуст.":"Проектов пока нет. Создай первый.";
  renderProjectSelect();
  const events=[...data.events].sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||"")));
  $("#event-list").replaceChildren(...events.map(eventCard));$("#event-empty").hidden=events.length>0;
  renderCalendar();
  if (window.refreshAtlasDashboard) window.refreshAtlasDashboard();

}
function showScreen(name) {
  document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("active",s.id===`screen-${name}`));
  const workScreens=["tasks","projects","notes"];
  const isWork=workScreens.includes(name);
  const navScreen=(name==="projects"||name==="notes")?"tasks":name;
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.bottomScreen===navScreen));
  const workTabs=document.querySelector("#work-tabs");
  workTabs.hidden=!isWork;
  document.querySelectorAll(".work-tab").forEach(b=>b.classList.toggle("active",b.dataset.workScreen===name));
  // The monthly calendar is always fully expanded whenever its tab is opened.
  if(name==="calendar") renderCalendar();
  window.scrollTo({top:0,behavior:"smooth"});
}
function resetNote(){editingNoteId=null;$("#note-input").value="";$("#note-editor-label").firstChild.textContent="Новая заметка";$("#note-submit").textContent="Сохранить";$("#cancel-note-edit").hidden=true;}

$("#quick-task-form").addEventListener("submit",e=>{e.preventDefault();const i=$("#quick-task-input"),text=i.value.trim();if(!text)return;data.tasks.unshift({id:uid(),text,done:false,priority:"normal",category:"Личное",dueDate:""});i.value="";save("Задача добавлена");});
$("#task-form").addEventListener("submit",e=>{e.preventDefault();const text=$("#task-input").value.trim();if(!text)return;data.tasks.unshift({id:uid(),text,done:false,priority:$("#task-priority").value,category:$("#task-category").value,dueDate:$("#task-date").value,projectId:$("#task-project").value});e.target.reset();save("Новая задача добавлена");});
$("#quick-note-form").addEventListener("submit",e=>{e.preventDefault();const i=$("#quick-note-input"),text=i.value.trim();if(!text)return;data.notes.unshift({id:uid(),text,createdAt:Date.now()});i.value="";save("Заметка сохранена");});
$("#note-form").addEventListener("submit",e=>{e.preventDefault();const text=$("#note-input").value.trim();if(!text)return;if(editingNoteId){const n=data.notes.find(x=>x.id===editingNoteId);if(n)n.text=text;resetNote();save("Изменения сохранены");}else{data.notes.unshift({id:uid(),text,createdAt:Date.now()});$("#note-input").value="";save("Заметка сохранена");}});
$("#cancel-note-edit").addEventListener("click",resetNote);
$("#note-search").addEventListener("input",render);
document.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>{currentFilter=b.dataset.filter;document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("selected",x===b));render();}));
document.querySelectorAll("[data-project-filter]").forEach(b=>b.addEventListener("click",()=>{currentProjectFilter=b.dataset.projectFilter;document.querySelectorAll("[data-project-filter]").forEach(x=>x.classList.toggle("selected",x===b));render();}));
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>showScreen(b.dataset.bottomScreen)));
document.querySelectorAll(".work-tab").forEach(b=>b.addEventListener("click",()=>showScreen(b.dataset.workScreen)));
$("#calendar-prev").addEventListener("click",()=>{calendarCursor=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()-1,1);renderCalendar();});
$("#calendar-next").addEventListener("click",()=>{calendarCursor=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()+1,1);renderCalendar();});
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>showScreen(b.dataset.go)));
$("#profile-shortcut").addEventListener("click",()=>showScreen("settings"));
$("#save-settings").addEventListener("click",()=>{data.settings.name=$("#user-name").value.trim();if(save("Настройки сохранены")){updateGreeting();updateProfileVisuals();}});
function updateGreeting(){$("#greeting").textContent=data.settings.name?`С возвращением, ${data.settings.name}.`:"Добро пожаловать.";}
function updateProfileVisuals(){
  const name=String(data.settings.name||"").trim(),initial=Array.from(name)[0]||"A",avatar=data.settings.avatar||"";
  $("#profile-initial").textContent=initial.toLocaleUpperCase("ru-RU");
  $("#profile-initial").hidden=!!avatar;$("#profile-avatar-image").hidden=!avatar;$("#welcome-avatar-image").hidden=!avatar;$("#profile-photo-preview-image").hidden=!avatar;$("#profile-photo-placeholder").hidden=!!avatar;
  if(profileAvatarObjectUrl){URL.revokeObjectURL(profileAvatarObjectUrl);profileAvatarObjectUrl="";}
  if(avatar){profileAvatarObjectUrl=avatar instanceof Blob?URL.createObjectURL(avatar):String(avatar);["#profile-avatar-image","#welcome-avatar-image","#profile-photo-preview-image"].forEach(sel=>$(sel).src=profileAvatarObjectUrl);}
  else ["#profile-avatar-image","#welcome-avatar-image","#profile-photo-preview-image"].forEach(sel=>$(sel).removeAttribute("src"));
  $("#remove-profile-photo").hidden=!avatar;
}
async function compressProfileImage(file){
  if(!file||!file.type.startsWith("image/"))throw new Error("Выбери файл изображения");
  if(file.size>30*1024*1024)throw new Error("Размер исходного фото больше 30 МБ");
  let image;try{image=await createImageBitmap(file);}catch{throw new Error("Не удалось открыть изображение. Попробуй JPG или PNG");}
  const max=256,scale=Math.min(1,max/Math.max(image.width,image.height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext("2d");if(!ctx){image.close?.();throw new Error("Не удалось обработать изображение");}ctx.drawImage(image,0,0,canvas.width,canvas.height);image.close?.();
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(new Error("Не удалось сжать фото")),"image/jpeg",0.58));if(!blob?.size)throw new Error("Получился пустой файл фото");return blob;
}
async function restoreProfilePhoto(){
  try{let photo=await profileAsset("get");if(!photo){const raw=localStorage.getItem(STORAGE_KEY),old=raw?JSON.parse(raw):null,legacy=old?.settings?.avatar;if(typeof legacy==="string"&&legacy.startsWith("data:")){photo=await(await fetch(legacy)).blob();await profileAsset("put",photo);old.settings.avatar="";writeVerified(STORAGE_KEY,old);}}data.settings.avatar=photo||"";updateProfileVisuals();}
  catch(err){console.error("Profile photo load failed",err);toast("Не удалось загрузить фото: "+(err.message||"ошибка хранилища"));}
}
$("#profile-photo-input").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{const image=await compressProfileImage(file);await profileAsset("put",image);data.settings.avatar=image;updateProfileVisuals();toast("Фото профиля сохранено");}catch(err){console.error("Profile image error",err);toast("Не удалось сохранить фото: "+(err?.name==="QuotaExceededError"?"Недостаточно места в браузере":err.message||"ошибка хранилища"));}finally{e.target.value="";}});
$("#remove-profile-photo").addEventListener("click",async()=>{try{await profileAsset("delete");data.settings.avatar="";updateProfileVisuals();toast("Фото профиля удалено");}catch(err){console.error("Profile photo delete failed",err);toast("Не удалось удалить фото: "+(err.message||"ошибка хранилища"));}});

$("#transaction-date").value=calendarKey(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());
$("#event-date").value=calendarKey(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());
$("#project-form").addEventListener("submit",e=>{e.preventDefault();const name=$("#project-name").value.trim();if(!name)return;data.projects.unshift({id:uid(),name,description:$("#project-description").value.trim(),done:false,archived:false,priority:$("#project-priority").value,deadline:$("#project-deadline").value,subtasks:[],createdAt:Date.now()});e.target.reset();save("Проект создан");});
$("#show-event-form").addEventListener("click",()=>{const form=$("#event-form");form.hidden=false;$("#event-date").value=selectedCalendarDate||calendarKey(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());$("#event-title").focus();});
$("#cancel-event-form").addEventListener("click",()=>{$("#event-form").reset();$("#event-form").hidden=true;});
$("#event-form").addEventListener("submit",e=>{
  e.preventDefault();
  const title=$("#event-title").value.trim(),date=$("#event-date").value;
  if(!title||!date){toast("Укажи название и дату события");return;}
  const event={id:uid(),title,date,time:$("#event-time").value||"",description:$("#event-description").value.trim()};
  const next=[...data.events,event];
  // Проверяем только запись в localStorage. Рендер интерфейса выполняется
  // отдельно: его сбой не должен выдавать ложное сообщение о потере данных.
  try{
    persistEvents(next);
  }catch(err){
    console.error("Atlas OS event save storage failure:",err);
    toast("Браузер не подтвердил сохранение события. Данные формы оставлены.");
    return;
  }
  data.events=next;
  selectedCalendarDate=date;calendarCursor=new Date(date+"T00:00:00");
  e.target.reset();e.target.hidden=true;
  try { refreshEventViews(); }
  catch(err) {
    console.error("Atlas OS event save view refresh failure:",err);
    try { renderCalendar(); } catch(renderErr) { console.error("Calendar redraw failed:",renderErr); }
    const list=$("#event-list");
    if(list) list.replaceChildren(...data.events.slice().sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||""))).map(eventCard));
  }
  toast("Событие сохранено");
});
function blobToDataUrl(blob){return new Promise((resolve,reject)=>{if(!blob)return resolve(null);const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||new Error("Не удалось прочитать фото профиля"));reader.readAsDataURL(blob);});}
function dataUrlToBlob(value){if(!value)return null;const parts=String(value).split(","),match=parts[0].match(/data:([^;]+);base64/);if(!match)throw new Error("Повреждён файл фото профиля");const bytes=atob(parts[1]),array=new Uint8Array(bytes.length);for(let i=0;i<bytes.length;i++)array[i]=bytes.charCodeAt(i);return new Blob([array],{type:match[1]});}
function downloadBackupFile(backup,prefix="atlas-os-backup"){
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=`${prefix}-${new Date().toISOString().slice(0,10)}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function buildBackup(){
  const stores={};
  for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key||!key.startsWith("atlas-os-"))continue;const raw=localStorage.getItem(key);if(raw!==null){JSON.parse(raw);stores[key]=raw;}}
  const avatar=await profileAsset("get");
  return {format:"atlas-os-backup",version:4,appVersion:"4.2.1",exportedAt:new Date().toISOString(),stores,profileAvatar:avatar?await blobToDataUrl(avatar):null};
}
$("#export-data").addEventListener("click",async()=>{
  const button=$("#export-data");button.disabled=true;
  try{const backup=await buildBackup();downloadBackupFile(backup);toast("Резервная копия создана и проверена");}
  catch(err){console.error("Backup export failed",err);alert("Не удалось создать копию: "+(err.message||"ошибка"));}
  finally{button.disabled=false;}
});
$("#import-data-button").addEventListener("click",()=>$("#import-data-input").click());
$("#import-data-input").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  let beforeStores={},beforeAvatar=null,backup,rollbackReady=false;
  try{
    backup=JSON.parse(await file.text());
    if(backup.format!=="atlas-os-backup"||!backup.stores||typeof backup.stores!=="object"||Array.isArray(backup.stores))throw new Error("Неверный формат резервной копии Atlas OS");
    if(typeof backup.stores[STORAGE_KEY]!=="string")throw new Error("В копии отсутствуют основные данные приложения");
    for(const [key,raw] of Object.entries(backup.stores)){if(!key.startsWith("atlas-os-")||typeof raw!=="string")throw new Error("В копии обнаружена некорректная запись");JSON.parse(raw);}
    if(backup.profileAvatar!==null&&backup.profileAvatar!==undefined)dataUrlToBlob(backup.profileAvatar);
    if(!confirm("Восстановить резервную копию от "+(backup.exportedAt||"неизвестной даты")+"? Текущие данные будут заменены. Перед восстановлением приложение автоматически скачает страховочную копию.")){e.target.value="";return;}
    // Snapshot current data first; never start a restore without a recoverable rollback file.
    beforeStores={};for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith("atlas-os-"))beforeStores[key]=localStorage.getItem(key);}
    beforeAvatar=await profileAsset("get");
    rollbackReady=true;
    const safety={format:"atlas-os-backup",version:4,appVersion:"4.2.1",exportedAt:new Date().toISOString(),stores:beforeStores,profileAvatar:beforeAvatar?await blobToDataUrl(beforeAvatar):null};
    downloadBackupFile(safety,"atlas-os-safety-before-restore");
    const currentKeys=Object.keys(beforeStores),incomingKeys=Object.keys(backup.stores);
    for(const key of currentKeys){if(!(key in backup.stores))localStorage.removeItem(key);}
    for(const [key,raw] of Object.entries(backup.stores)){localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw new Error("Браузер не подтвердил запись: "+key);}
    if(Object.prototype.hasOwnProperty.call(backup,"profileAvatar")){if(backup.profileAvatar)await profileAsset("put",dataUrlToBlob(backup.profileAvatar));else await profileAsset("delete");}
    alert("Данные восстановлены. Приложение перезагрузится.");location.reload();
  }catch(err){
    if(rollbackReady){try{
      for(let i=localStorage.length-1;i>=0;i--){const key=localStorage.key(i);if(key?.startsWith("atlas-os-"))localStorage.removeItem(key);}
      for(const [key,raw] of Object.entries(beforeStores)){if(raw!==null&&raw!==undefined)localStorage.setItem(key,raw);}
      if(beforeAvatar)await profileAsset("put",beforeAvatar);else await profileAsset("delete");
    }catch(rollback){console.error("Atlas OS restore rollback failed",rollback);}}
    console.error("Import failed",err);alert("Восстановление отменено: "+(err.message||"ошибка").toString()+". Текущие данные восстановлены, если браузер разрешил запись.");
  }finally{e.target.value="";}
});
$("#check-storage").addEventListener("click",async()=>{
  const status=$("#storage-status"),key="atlas-os-health-check-temp";
  status.textContent="Проверяем локальное хранилище…";
  try{
    const test=JSON.stringify({checkedAt:Date.now(),test:true});localStorage.setItem(key,test);
    if(localStorage.getItem(key)!==test)throw new Error("Проверочная запись не совпала");localStorage.removeItem(key);
    let detail="Локальное хранилище доступно, тестовая запись прошла.";
    if(navigator.storage?.estimate){const estimate=await navigator.storage.estimate();if(estimate.quota&&estimate.usage!==undefined){const free=Math.max(0,estimate.quota-estimate.usage);detail+=` Свободно примерно ${(free/1048576).toFixed(1)} МБ.`;}}
    status.textContent=detail;status.classList.add("storage-ok");status.classList.remove("storage-error");
  }catch(err){try{localStorage.removeItem(key);}catch{}status.textContent="Проверка не пройдена: "+(err.message||"ошибка записи");status.classList.add("storage-error");status.classList.remove("storage-ok");}
});
const now=new Date();$("#today").textContent=now.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
$("#user-name").value=data.settings.name;updateGreeting();updateProfileVisuals();restoreProfilePhoto();renderProjectSelect();render();
function updateConnectionStatus(){
  const el=$("#connection-status");
  if(!el)return;
  const online=navigator.onLine;
  el.textContent=online?"ОНЛАЙН":"ОФЛАЙН";
  el.classList.toggle("online",online);
  el.classList.toggle("offline",!online);
  el.setAttribute("aria-label",online?"Сеть заявлена доступной. Нажмите для диагностики":"Браузер сообщает об отсутствии сети. Нажмите для диагностики");
}
const diagnosticsDialog=$("#system-diagnostics");
const diagnosticsButton=$("#connection-status");
const diagnosticsRun=$("#diagnostics-run");
function setDiagnostic(id,state,detail,kind="neutral"){
  const row=$("#diag-"+id);if(!row)return;
  row.classList.remove("is-ok","is-warn","is-error");
  if(kind!=="neutral")row.classList.add("is-"+kind);
  row.querySelector("small").textContent=detail;
  row.querySelector(".diagnostic-state").textContent=state;
}
async function runSystemDiagnostics(){
  if(!diagnosticsRun)return;
  diagnosticsRun.disabled=true;diagnosticsRun.textContent="Проверяем…";
  setDiagnostic("network","Проверка…","Проверяем доступ к сайту Atlas OS");
  setDiagnostic("storage","Проверка…","Проверяем безопасную тестовую запись");
  setDiagnostic("offline","Проверка…","Проверяем Service Worker и локальный кэш");
  setDiagnostic("sync","Не настроена","Облачная синхронизация пока не подключена","neutral");
  const checks=await Promise.allSettled([
    (async()=>{const response=await fetch("./?atlas-health-check="+Date.now(),{method:"GET",cache:"no-store",credentials:"same-origin"});if(!response.ok)throw new Error("Сервер ответил: "+response.status);return "Сайт доступен, ответ получен."})(),
    (async()=>{const key="atlas-os-health-check-temp";const value=JSON.stringify({checkedAt:Date.now(),test:true});try{localStorage.setItem(key,value);if(localStorage.getItem(key)!==value)throw new Error("Тестовая запись не совпала");return "Чтение и запись работают.";}finally{localStorage.removeItem(key);}})(),
    (async()=>{if(!("serviceWorker" in navigator)||!("caches" in window))throw new Error("Браузер не поддерживает Service Worker или Cache API");const registration=await navigator.serviceWorker.getRegistration();if(!registration?.active)throw new Error("Service Worker ещё не активирован. Откройте приложение онлайн и обновите страницу.");const cached=await caches.match("./index.html");if(!cached)throw new Error("Главная страница не найдена в кэше приложения");return "Service Worker активен, главная страница есть в кэше."})()
  ]);
  const labels=["network","storage","offline"];
  const success=["Доступ есть","Доступно","Готово"];
  const failure=["Нет доступа","Ошибка","Не готово"];
  checks.forEach((result,index)=>{
    const id=labels[index];
    if(result.status==="fulfilled")setDiagnostic(id,success[index],result.value,"ok");
    else setDiagnostic(id,failure[index],(result.reason?.message||"Проверка не пройдена").toString(),index===0?"warn":"error");
  });
  try{if(navigator.storage?.estimate){const estimate=await navigator.storage.estimate();if(estimate.quota&&estimate.usage!==undefined){const free=Math.max(0,estimate.quota-estimate.usage);const row=$("#diag-storage");row.querySelector("small").textContent+=" Примерно свободно: "+(free/1048576).toFixed(1)+" МБ.";}}}catch{}
  const failed=checks.filter(x=>x.status==="rejected").length;
  const updated=$("#diagnostics-updated");if(updated)updated.textContent="Последняя проверка: "+new Date().toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})+". "+(failed===0?"Все доступные проверки пройдены.":failed+" провер(ки) требуют внимания.");
  diagnosticsRun.disabled=false;diagnosticsRun.textContent="Проверить ещё раз";
}
if(diagnosticsButton&&diagnosticsDialog){
  diagnosticsButton.addEventListener("click",()=>{if(typeof diagnosticsDialog.showModal==="function")diagnosticsDialog.showModal();else diagnosticsDialog.setAttribute("open","");});
  $("#diagnostics-close")?.addEventListener("click",()=>diagnosticsDialog.close?.());
  diagnosticsDialog.addEventListener("click",event=>{if(event.target===diagnosticsDialog)diagnosticsDialog.close?.();});
  diagnosticsRun?.addEventListener("click",runSystemDiagnostics);
}
window.addEventListener("online",updateConnectionStatus);
window.addEventListener("offline",updateConnectionStatus);
updateConnectionStatus();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(err=>console.log("SW:",err)));

