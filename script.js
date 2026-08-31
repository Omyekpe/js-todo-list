const STORAGE_KEY = "todos";
const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024; // localStorage has a small total quota (~5-10MB); cap per file to leave room.

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const list = document.getElementById("todo-list");
const itemsLeft = document.getElementById("items-left");
const clearCompletedBtn = document.getElementById("clear-completed");
const filterButtons = document.querySelectorAll(".filter-btn");

let todos = loadTodos();
let currentFilter = "all";

function loadTodos() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return parsed.map((t) => ({ dueDate: null, attachments: [], ...t }));
  } catch {
    return [];
  }
}

// Returns false (instead of throwing) when storage is full, so callers can roll back in-memory
// changes rather than leaving the UI showing state that never actually got saved.
function saveTodos() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
    return true;
  } catch (err) {
    console.error("Failed to save todos", err);
    alert("Storage is full — couldn't save that change. Try removing an attachment first.");
    return false;
  }
}

function addTodo(text) {
  todos.push({ id: crypto.randomUUID(), text, completed: false, dueDate: null, attachments: [] });
  saveTodos();
  render();
}

function toggleTodo(id) {
  const todo = todos.find((t) => t.id === id);
  if (todo) {
    todo.completed = !todo.completed;
    saveTodos();
    render();
  }
}

function deleteTodo(id) {
  todos = todos.filter((t) => t.id !== id);
  saveTodos();
  render();
}

function editTodo(id, newText) {
  const trimmed = newText.trim();
  const todo = todos.find((t) => t.id === id);
  if (!todo) return;

  if (!trimmed) {
    deleteTodo(id);
    return;
  }

  todo.text = trimmed;
  saveTodos();
  render();
}

function setDueDate(id, dateStr) {
  const todo = todos.find((t) => t.id === id);
  if (!todo) return;
  todo.dueDate = dateStr || null;
  saveTodos();
  render();
}

function clearCompleted() {
  todos = todos.filter((t) => !t.completed);
  saveTodos();
  render();
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function addAttachments(id, fileList) {
  const todo = todos.find((t) => t.id === id);
  if (!todo) return;

  const files = Array.from(fileList);
  const oversized = files.filter((f) => f.size > MAX_ATTACHMENT_BYTES);
  const accepted = files.filter((f) => f.size <= MAX_ATTACHMENT_BYTES);

  if (oversized.length > 0) {
    alert(`Skipped ${oversized.length} file(s) over ${MAX_ATTACHMENT_BYTES / (1024 * 1024)}MB: ${oversized.map((f) => f.name).join(", ")}`);
  }

  for (const file of accepted) {
    const dataUrl = await fileToDataUrl(file);
    todo.attachments.push({
      id: crypto.randomUUID(),
      name: file.name,
      size: file.size,
      type: file.type,
      dataUrl,
    });
  }

  const saved = saveTodos();
  if (!saved) {
    // Roll back: the attachments we just pushed never made it to storage.
    todo.attachments = todo.attachments.slice(0, todo.attachments.length - accepted.length);
  }
  render();
}

function removeAttachment(todoId, attachmentId) {
  const todo = todos.find((t) => t.id === todoId);
  if (!todo) return;
  todo.attachments = todo.attachments.filter((a) => a.id !== attachmentId);
  saveTodos();
  render();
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

function getDueInfo(todo) {
  if (!todo.dueDate) return null;

  const due = new Date(`${todo.dueDate}T00:00:00`);
  const diffDays = Math.round((due - today()) / 86400000);

  if (todo.completed) return { label: formatDate(due), className: "due-neutral" };
  if (diffDays < 0) return { label: "Overdue", className: "due-overdue" };
  if (diffDays === 0) return { label: "Due today", className: "due-today" };
  if (diffDays === 1) return { label: "Due tomorrow", className: "due-soon" };
  return { label: formatDate(due), className: "due-neutral" };
}

function formatDate(date) {
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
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

  const deleteBtn = document.createElement("button");
  deleteBtn.className = "delete-btn";
  deleteBtn.textContent = "×";
  deleteBtn.setAttribute("aria-label", "Delete task");
  deleteBtn.addEventListener("click", () => deleteTodo(todo.id));

  row.append(checkbox, text, dateInput, deleteBtn);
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
  link.href = attachment.dataUrl;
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

render();
