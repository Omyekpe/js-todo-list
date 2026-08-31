const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const REFRESH_INTERVAL_MS = 20 * 1000;

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const list = document.getElementById("todo-list");
const itemsLeft = document.getElementById("items-left");
const clearCompletedBtn = document.getElementById("clear-completed");
const filterButtons = document.querySelectorAll(".filter-btn");
const enableNotificationsBtn = document.getElementById("enable-notifications");
const toastContainer = document.getElementById("toast-container");

let todos = [];
let currentFilter = "all";

async function api(path, options = {}) {
  const opts = { ...options };
  if (opts.body && !(opts.body instanceof FormData)) {
    opts.headers = { "Content-Type": "application/json", ...opts.headers };
    opts.body = JSON.stringify(opts.body);
  }

  const res = await fetch(path, opts);
  if (!res.ok) {
    const message = await res.text().catch(() => res.statusText);
    throw new Error(message || `Request failed: ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

function replaceTodo(updated) {
  const index = todos.findIndex((t) => t.id === updated.id);
  if (index === -1) todos.push(updated);
  else todos[index] = updated;
}

async function addTodo(text) {
  try {
    const created = await api("/api/todos", { method: "POST", body: { text } });
    todos.push(created);
    render();
  } catch (err) {
    alert("Failed to add task: " + err.message);
  }
}

async function toggleTodo(id) {
  const todo = todos.find((t) => t.id === id);
  if (!todo) return;
  try {
    const updated = await api(`/api/todos/${id}`, { method: "PATCH", body: { completed: !todo.completed } });
    replaceTodo(updated);
    render();
  } catch (err) {
    alert("Failed to update task: " + err.message);
  }
}

async function deleteTodo(id) {
  try {
    await api(`/api/todos/${id}`, { method: "DELETE" });
    todos = todos.filter((t) => t.id !== id);
    render();
  } catch (err) {
    alert("Failed to delete task: " + err.message);
  }
}

async function editTodo(id, newText) {
  const trimmed = newText.trim();
  if (!trimmed) {
    deleteTodo(id);
    return;
  }
  try {
    const updated = await api(`/api/todos/${id}`, { method: "PATCH", body: { text: trimmed } });
    replaceTodo(updated);
    render();
  } catch (err) {
    alert("Failed to save task: " + err.message);
    render();
  }
}

async function setDueDate(id, dateStr) {
  try {
    const updated = await api(`/api/todos/${id}`, { method: "PATCH", body: { dueDate: dateStr || null } });
    replaceTodo(updated);
    render();
  } catch (err) {
    alert("Failed to set due date: " + err.message);
  }
}

async function setDueTime(id, timeStr) {
  try {
    const updated = await api(`/api/todos/${id}`, { method: "PATCH", body: { dueTime: timeStr || null } });
    replaceTodo(updated);
    render();
  } catch (err) {
    alert("Failed to set reminder time: " + err.message);
  }
}

async function clearCompleted() {
  const completedIds = todos.filter((t) => t.completed).map((t) => t.id);
  if (completedIds.length === 0) return;
  try {
    await Promise.all(completedIds.map((id) => api(`/api/todos/${id}`, { method: "DELETE" })));
    todos = todos.filter((t) => !t.completed);
    render();
  } catch (err) {
    alert("Failed to clear completed tasks: " + err.message);
  }
}

async function addAttachments(id, fileList) {
  const files = Array.from(fileList);
  const oversized = files.filter((f) => f.size > MAX_ATTACHMENT_BYTES);
  const accepted = files.filter((f) => f.size <= MAX_ATTACHMENT_BYTES);

  if (oversized.length > 0) {
    alert(
      `Skipped ${oversized.length} file(s) over ${MAX_ATTACHMENT_BYTES / (1024 * 1024)}MB: ${oversized
        .map((f) => f.name)
        .join(", ")}`
    );
  }
  if (accepted.length === 0) return;

  const formData = new FormData();
  for (const file of accepted) formData.append("files", file);

  try {
    const updated = await api(`/api/todos/${id}/attachments`, { method: "POST", body: formData });
    replaceTodo(updated);
    render();
  } catch (err) {
    alert("Failed to upload attachment(s): " + err.message);
  }
}

async function removeAttachment(todoId, attachmentId) {
  try {
    await api(`/api/attachments/${attachmentId}`, { method: "DELETE" });
    const todo = todos.find((t) => t.id === todoId);
    if (todo) todo.attachments = todo.attachments.filter((a) => a.id !== attachmentId);
    render();
  } catch (err) {
    alert("Failed to remove attachment: " + err.message);
  }
}

function getFilteredTodos() {
  if (currentFilter === "active") return todos.filter((t) => !t.completed);
  if (currentFilter === "completed") return todos.filter((t) => t.completed);
  return todos;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function today() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function getDueDateTime(todo) {
  if (!todo.dueDate) return null;
  const time = todo.dueTime || "00:00";
  return new Date(`${todo.dueDate}T${time}:00`);
}

function getDueInfo(todo) {
  const due = getDueDateTime(todo);
  if (!due) return null;

  const diffDays = Math.round((new Date(due.getFullYear(), due.getMonth(), due.getDate()) - today()) / 86400000);
  const timeSuffix = todo.dueTime ? `, ${formatTime(due)}` : "";

  if (todo.completed) return { label: `${formatDate(due)}${timeSuffix}`, className: "due-neutral" };

  const isPast = todo.dueTime ? due.getTime() <= Date.now() : diffDays < 0;
  if (isPast) return { label: `Overdue${timeSuffix}`, className: "due-overdue" };
  if (diffDays === 0) return { label: `Due today${timeSuffix}`, className: "due-today" };
  if (diffDays === 1) return { label: `Due tomorrow${timeSuffix}`, className: "due-soon" };
  return { label: `${formatDate(due)}${timeSuffix}`, className: "due-neutral" };
}

function formatDate(date) {
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatTime(date) {
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 8000);
}

// Server owns the "reminded" flag (it fires the push). Diffing against the previous fetch lets us
// also show an in-page toast, which works even without notification permission granted.
function toastNewlyReminded(previousTodos, freshTodos) {
  const previousById = new Map(previousTodos.map((t) => [t.id, t]));
  for (const todo of freshTodos) {
    const previous = previousById.get(todo.id);
    if (todo.reminded && (!previous || !previous.reminded)) {
      showToast(`⏰ "${todo.text}" is due now`);
    }
  }
}

async function refreshFromServer() {
  if (list.contains(document.activeElement)) return; // don't clobber an in-progress edit

  try {
    const fresh = await api("/api/todos");
    toastNewlyReminded(todos, fresh);
    todos = fresh;
    render();
  } catch (err) {
    console.error("Failed to refresh todos", err);
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// Idempotent: safe to call on every load. Notification.permission can already be "granted" from
// an earlier attempt (or an older version of this app) with no push subscription actually behind
// it — this re-subscribes (or confirms the existing one) and re-registers it with the server so
// the two never drift apart silently.
async function ensureSubscribed() {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;

  try {
    const registration = await navigator.serviceWorker.ready;
    const { publicKey } = await api("/api/push/vapid-public-key");

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    await api("/api/push/subscribe", { method: "POST", body: subscription.toJSON() });
    return true;
  } catch (err) {
    console.error("Failed to ensure push subscription", err);
    return false;
  }
}

async function enableReminders() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    alert("Push notifications aren't supported in this browser.");
    return;
  }

  const permission = await Notification.requestPermission();
  if (permission === "granted") {
    const ok = await ensureSubscribed();
    if (!ok) alert("Failed to enable background reminders — check that the server is reachable and try again.");
  }

  updateNotificationButton();
}

function updateNotificationButton() {
  if (typeof Notification === "undefined") {
    enableNotificationsBtn.textContent = "🔕 Notifications unsupported";
    enableNotificationsBtn.disabled = true;
    return;
  }

  if (Notification.permission === "granted") {
    enableNotificationsBtn.textContent = "🔔 Reminders enabled";
    enableNotificationsBtn.classList.add("enabled");
    enableNotificationsBtn.disabled = true;
  } else if (Notification.permission === "denied") {
    enableNotificationsBtn.textContent = "🔕 Notifications blocked";
    enableNotificationsBtn.disabled = true;
  } else {
    enableNotificationsBtn.textContent = "🔔 Enable reminders";
    enableNotificationsBtn.disabled = false;
  }
}

function render() {
  list.innerHTML = "";
  const filtered = getFilteredTodos();

  if (filtered.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = todos.length === 0 ? "No tasks yet — add one above." : "Nothing here.";
    list.appendChild(empty);
  }

  for (const todo of filtered) {
    list.appendChild(renderTodoItem(todo));
  }

  const remaining = todos.filter((t) => !t.completed).length;
  itemsLeft.textContent = `${remaining} item${remaining === 1 ? "" : "s"} left`;
}

function renderTodoItem(todo) {
  const li = document.createElement("li");
  li.className = "todo-item" + (todo.completed ? " completed" : "");

  li.appendChild(renderMainRow(todo));
  li.appendChild(renderMetaRow(todo));

  return li;
}

function renderMainRow(todo) {
  const row = document.createElement("div");
  row.className = "todo-main";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = todo.completed;
  checkbox.addEventListener("change", () => toggleTodo(todo.id));

  const text = document.createElement("span");
  text.className = "todo-text";
  text.textContent = todo.text;
  text.contentEditable = "true";
  text.spellcheck = false;
  text.addEventListener("blur", () => editTodo(todo.id, text.textContent));
  text.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      text.blur();
    }
  });

  const dateInput = document.createElement("input");
  dateInput.type = "date";
  dateInput.className = "due-date-input";
  dateInput.value = todo.dueDate || "";
  dateInput.title = "Due date";
  dateInput.addEventListener("change", () => setDueDate(todo.id, dateInput.value));

  const timeInput = document.createElement("input");
  timeInput.type = "time";
  timeInput.className = "due-time-input";
  timeInput.value = todo.dueTime || "";
  timeInput.title = "Reminder time";
  timeInput.disabled = !todo.dueDate;
  timeInput.addEventListener("change", () => setDueTime(todo.id, timeInput.value));

  const deleteBtn = document.createElement("button");
  deleteBtn.className = "delete-btn";
  deleteBtn.textContent = "×";
  deleteBtn.setAttribute("aria-label", "Delete task");
  deleteBtn.addEventListener("click", () => deleteTodo(todo.id));

  row.append(checkbox, text, dateInput, timeInput, deleteBtn);
  return row;
}

function renderMetaRow(todo) {
  const row = document.createElement("div");
  row.className = "todo-meta";

  const dueInfo = getDueInfo(todo);
  if (dueInfo) {
    const badge = document.createElement("span");
    badge.className = `due-badge ${dueInfo.className}`;
    badge.textContent = dueInfo.label;
    row.appendChild(badge);
  }

  const attachments = document.createElement("div");
  attachments.className = "attachments";

  for (const attachment of todo.attachments) {
    attachments.appendChild(renderAttachmentChip(todo.id, attachment));
  }

  const attachBtn = document.createElement("button");
  attachBtn.type = "button";
  attachBtn.className = "attach-btn";
  attachBtn.textContent = "📎 Add file";

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.multiple = true;
  fileInput.hidden = true;
  fileInput.addEventListener("change", () => {
    if (fileInput.files.length > 0) {
      addAttachments(todo.id, fileInput.files);
    }
    fileInput.value = "";
  });

  attachBtn.addEventListener("click", () => fileInput.click());

  attachments.append(attachBtn, fileInput);
  row.appendChild(attachments);

  return row;
}

function renderAttachmentChip(todoId, attachment) {
  const chip = document.createElement("span");
  chip.className = "attachment-chip";

  const link = document.createElement("a");
  link.href = attachment.url;
  link.download = attachment.name;
  link.textContent = attachment.name;
  link.title = `${attachment.name} (${formatBytes(attachment.size)})`;

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "remove-attachment-btn";
  removeBtn.textContent = "×";
  removeBtn.setAttribute("aria-label", `Remove ${attachment.name}`);
  removeBtn.addEventListener("click", () => removeAttachment(todoId, attachment.id));

  chip.append(link, removeBtn);
  return chip;
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  addTodo(text);
  input.value = "";
  input.focus();
});

clearCompletedBtn.addEventListener("click", clearCompleted);

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    render();
  });
});

enableNotificationsBtn.addEventListener("click", enableReminders);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((err) => console.error("Service worker registration failed", err));
}

updateNotificationButton();
ensureSubscribed().then(updateNotificationButton);
refreshFromServer();
setInterval(refreshFromServer, REFRESH_INTERVAL_MS);
