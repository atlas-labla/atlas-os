const STORAGE_KEY = "atlas-os-v1";
const $ = s => document.querySelector(s);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

function loadData() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    return {
      tasks: Array.isArray(s.tasks) ? s.tasks.map(t => ({id:t.id||uid(),text:t.text||"",done:!!t.done,priority:t.priority||"normal",category:t.category||"Личное",dueDate:t.dueDate||""})) : [],
      notes: Array.isArray(s.notes) ? s.notes.map(n => ({id:n.id||uid(),text:n.text||"",createdAt:n.createdAt||Date.now()})) : [],
      settings: {name:s.settings?.name||""},
      projects: Array.isArray(s.projects) ? s.projects : [],
      events: Array.isArray(s.events) ? s.events : []
    };
  } catch { return {tasks:[],notes:[],settings:{name:""},projects:[],events:[]}; }
}
let data = loadData(), currentFilter = "all", editingNoteId = null;
let calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = new Date().toISOString().slice(0,10);
function toast(msg) {
  const el=$("#toast"); el.textContent=msg; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2200);
}
function save(msg) { localStorage.setItem(STORAGE_KEY,JSON.stringify(data)); render(); if(msg)toast(msg); }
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
  const card=document.createElement("article");card.className="project-card";
  const top=document.createElement("div");top.className="project-card-top";
  const main=document.createElement("div");main.className="project-main";
  const title=document.createElement("div");title.className="project-title";title.textContent=p.name;
  const desc=document.createElement("div");desc.className="project-description";desc.textContent=p.description||"Описание не добавлено.";
  main.append(title,desc);
  const status=document.createElement("button");status.className=`project-status ${p.done?"done":""}`;status.textContent=p.done?"Завершён":"В работе";
  status.addEventListener("click",()=>{p.done=!p.done;save("Статус проекта обновлён");});
  const del=document.createElement("button");del.className="icon-button";del.textContent="×";del.setAttribute("aria-label","Удалить проект");
  del.addEventListener("click",()=>{data.projects=data.projects.filter(x=>x.id!==p.id);save("Проект удалён");});
  top.append(main,status,del);card.append(top);return card;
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
  del.addEventListener("click",()=>{data.events=data.events.filter(x=>x.id!==e.id);save("Событие удалено");});
  top.append(main,del);card.append(top);return card;
}
function dateKey(year, month, day) {
  return `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
}
function renderCalendar() {
  const year=calendarCursor.getFullYear(), month=calendarCursor.getMonth();
  $("#calendar-month-label").textContent=calendarCursor.toLocaleDateString("ru-RU",{month:"long",year:"numeric"});
  const firstDay=new Date(year,month,1);
  const mondayOffset=(firstDay.getDay()+6)%7;
  const daysInMonth=new Date(year,month+1,0).getDate();
  const prevMonthDays=new Date(year,month,0).getDate();
  const todayKey=new Date().toISOString().slice(0,10);
  const eventDates=new Set(data.events.map(e=>e.date));
  const cells=[];
  for(let i=0;i<42;i++){
    let day, cellMonth=month, cellYear=year, outside=false;
    if(i<mondayOffset){day=prevMonthDays-mondayOffset+i+1;outside=true;cellMonth=month-1;if(cellMonth<0){cellMonth=11;cellYear--;}}
    else if(i>=mondayOffset+daysInMonth){day=i-(mondayOffset+daysInMonth)+1;outside=true;cellMonth=month+1;if(cellMonth>11){cellMonth=0;cellYear++;}}
    else day=i-mondayOffset+1;
    const key=dateKey(cellYear,cellMonth,day);
    const b=document.createElement("button");b.type="button";b.className="calendar-day";
    if(outside)b.classList.add("outside");
    if(key===todayKey)b.classList.add("today");
    if(key===selectedCalendarDate)b.classList.add("selected");
    if(eventDates.has(key))b.classList.add("has-event");
    b.textContent=day;b.setAttribute("aria-label",`${day} ${new Date(cellYear,cellMonth,day).toLocaleDateString("ru-RU",{month:"long"})}`);
    b.addEventListener("click",()=>{selectedCalendarDate=key;$("#event-date").value=key;renderCalendar();});
    cells.push(b);
  }
  $("#calendar-grid").replaceChildren(...cells);
  const selected=new Date(selectedCalendarDate+"T00:00:00");
  $("#selected-date-label").textContent=selected.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long"});
  const dayEvents=data.events.filter(e=>e.date===selectedCalendarDate).sort((a,b)=>(a.time||"").localeCompare(b.time||""));
  $("#selected-day-events").replaceChildren(...dayEvents.map(eventCard));
  $("#selected-day-empty").hidden=dayEvents.length>0;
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
  $("#project-list").replaceChildren(...data.projects.map(projectCard));$("#project-empty").hidden=data.projects.length>0;
  const events=[...data.events].sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||"")));
  $("#event-list").replaceChildren(...events.map(eventCard));$("#event-empty").hidden=events.length>0;
  renderCalendar();
}
function showScreen(name) {
  document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("active",s.id===`screen-${name}`));
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.screen===name));
  window.scrollTo({top:0,behavior:"smooth"});
}
function resetNote(){editingNoteId=null;$("#note-input").value="";$("#note-editor-label").firstChild.textContent="Новая заметка";$("#note-submit").textContent="Сохранить";$("#cancel-note-edit").hidden=true;}

$("#quick-task-form").addEventListener("submit",e=>{e.preventDefault();const i=$("#quick-task-input"),text=i.value.trim();if(!text)return;data.tasks.unshift({id:uid(),text,done:false,priority:"normal",category:"Личное",dueDate:""});i.value="";save("Задача добавлена");});
$("#task-form").addEventListener("submit",e=>{e.preventDefault();const text=$("#task-input").value.trim();if(!text)return;data.tasks.unshift({id:uid(),text,done:false,priority:$("#task-priority").value,category:$("#task-category").value,dueDate:$("#task-date").value});e.target.reset();save("Новая задача добавлена");});
$("#quick-note-form").addEventListener("submit",e=>{e.preventDefault();const i=$("#quick-note-input"),text=i.value.trim();if(!text)return;data.notes.unshift({id:uid(),text,createdAt:Date.now()});i.value="";save("Заметка сохранена");});
$("#note-form").addEventListener("submit",e=>{e.preventDefault();const text=$("#note-input").value.trim();if(!text)return;if(editingNoteId){const n=data.notes.find(x=>x.id===editingNoteId);if(n)n.text=text;resetNote();save("Изменения сохранены");}else{data.notes.unshift({id:uid(),text,createdAt:Date.now()});$("#note-input").value="";save("Заметка сохранена");}});
$("#cancel-note-edit").addEventListener("click",resetNote);
$("#note-search").addEventListener("input",render);
document.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>{currentFilter=b.dataset.filter;document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("selected",x===b));render();}));
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>showScreen(b.dataset.screen)));
$("#calendar-prev").addEventListener("click",()=>{calendarCursor=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()-1,1);renderCalendar();});
$("#calendar-next").addEventListener("click",()=>{calendarCursor=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()+1,1);renderCalendar();});
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>showScreen(b.dataset.go)));
$("#profile-shortcut").addEventListener("click",()=>showScreen("settings"));
$("#save-settings").addEventListener("click",()=>{data.settings.name=$("#user-name").value.trim();save("Настройки сохранены");updateGreeting();});
function updateGreeting(){$("#greeting").textContent=data.settings.name?`С возвращением, ${data.settings.name}.`:"Добро пожаловать.";}
$("#project-form").addEventListener("submit",e=>{e.preventDefault();const name=$("#project-name").value.trim();if(!name)return;data.projects.unshift({id:uid(),name,description:$("#project-description").value.trim(),done:false,createdAt:Date.now()});e.target.reset();save("Проект создан");});
$("#event-form").addEventListener("submit",e=>{e.preventDefault();const title=$("#event-title").value.trim(),date=$("#event-date").value;if(!title||!date)return;data.events.push({id:uid(),title,date,time:$("#event-time").value,description:$("#event-description").value.trim()});selectedCalendarDate=date;calendarCursor=new Date(date+"T00:00:00");e.target.reset();save("Событие добавлено");});
$("#export-data").addEventListener("click",()=>{
  const backup={format:"atlas-os-backup",version:1,exportedAt:new Date().toISOString(),data};
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`atlas-os-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);toast("Резервная копия подготовлена");
});
$("#import-data-button").addEventListener("click",()=>$("#import-data-input").click());
$("#import-data-input").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    const parsed=JSON.parse(await file.text());const incoming=parsed.data||parsed;
    if(!incoming||!Array.isArray(incoming.tasks)||!Array.isArray(incoming.notes))throw new Error("Некорректный формат резервной копии");
    if(!confirm("Восстановление заменит текущие задачи, заметки, проекты и события. Продолжить?")){e.target.value="";return;}
    data={
      tasks:incoming.tasks.map(t=>({id:t.id||uid(),text:String(t.text||""),done:!!t.done,priority:t.priority||"normal",category:t.category||"Личное",dueDate:t.dueDate||""})),
      notes:incoming.notes.map(n=>({id:n.id||uid(),text:String(n.text||""),createdAt:n.createdAt||Date.now()})),
      settings:{name:incoming.settings?.name||""},
      projects:Array.isArray(incoming.projects)?incoming.projects:[],
      events:Array.isArray(incoming.events)?incoming.events:[]
    };
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));$("#user-name").value=data.settings.name;updateGreeting();render();toast("Резервная копия восстановлена");
  }catch(err){alert("Не удалось восстановить файл: "+err.message);}
  e.target.value="";
});
const now=new Date();$("#today").textContent=now.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
$("#user-name").value=data.settings.name;updateGreeting();render();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(err=>console.log("SW:",err)));
