const STORAGE_KEY = "atlas-os-v1";

const loadData = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { tasks: [], notes: [] };
  } catch {
    return { tasks: [], notes: [] };
  }
};

let data = loadData();

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  render();
}

function render() {
  const taskList = document.querySelector("#task-list");
  const noteList = document.querySelector("#note-list");
  taskList.innerHTML = "";
  noteList.innerHTML = "";

  data.tasks.forEach(task => {
    const item = document.createElement("li");
    item.className = `task-item ${task.done ? "done" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.done;
    checkbox.setAttribute("aria-label", "Отметить задачу выполненной");
    checkbox.addEventListener("change", () => {
      task.done = checkbox.checked;
      saveData();
    });

    const label = document.createElement("span");
    label.textContent = task.text;

    const remove = document.createElement("button");
    remove.className = "delete-button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", "Удалить задачу");
    remove.addEventListener("click", () => {
      data.tasks = data.tasks.filter(item => item.id !== task.id);
      saveData();
    });

    item.append(checkbox, label, remove);
    taskList.append(item);
  });

  data.notes.forEach(note => {
    const card = document.createElement("article");
    card.className = "note-card";
    const body = document.createElement("div");
    body.textContent = note.text;
    const time = document.createElement("time");
    time.textContent = new Date(note.createdAt).toLocaleString("ru-RU", {
      day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
    });
    card.append(body, time);
    noteList.append(card);
  });

  const completed = data.tasks.filter(task => task.done).length;
  document.querySelector("#task-count").textContent = `${completed}/${data.tasks.length}`;
  document.querySelector("#task-hint").textContent = data.tasks.length
    ? `Выполнено: ${completed}` : "Добавь первую задачу";
  document.querySelector("#note-count").textContent = data.notes.length;
  document.querySelector("#empty-tasks").hidden = data.tasks.length > 0;
  document.querySelector("#empty-notes").hidden = data.notes.length > 0;
}

document.querySelector("#task-form").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.querySelector("#task-input");
  const text = input.value.trim();
  if (!text) return;
  data.tasks.unshift({ id: crypto.randomUUID(), text, done: false });
  input.value = "";
  saveData();
});

document.querySelector("#note-form").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.querySelector("#note-input");
  const text = input.value.trim();
  if (!text) return;
  data.notes.unshift({ id: crypto.randomUUID(), text, createdAt: Date.now() });
  input.value = "";
  saveData();
});

const now = new Date();
document.querySelector("#today").textContent = now.toLocaleDateString("ru-RU", {
  weekday: "long", day: "numeric", month: "long", year: "numeric"
});
render();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.log("Service worker registration failed:", error);
    });
  });
}
