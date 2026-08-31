const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const express = require("express");
const multer = require("multer");
const db = require("../db");
const { uploadsDir } = require("../paths");

const router = express.Router();

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}-${file.originalname}`),
});
const upload = multer({ storage, limits: { fileSize: MAX_ATTACHMENT_BYTES } });

function getAttachmentsByTodo() {
  const rows = db.prepare("SELECT * FROM attachments").all();
  const byTodo = {};
  for (const row of rows) {
    (byTodo[row.todo_id] ||= []).push({
      id: row.id,
      name: row.name,
      type: row.type,
      size: row.size,
      url: `/uploads/${row.filename}`,
    });
  }
  return byTodo;
}

function toTodo(row, attachmentsByTodo) {
  return {
    id: row.id,
    text: row.text,
    completed: !!row.completed,
    dueDate: row.due_date,
    dueTime: row.due_time,
    reminded: !!row.reminded,
    attachments: attachmentsByTodo[row.id] || [],
  };
}

router.get("/", (req, res) => {
  const rows = db.prepare("SELECT * FROM todos ORDER BY created_at ASC").all();
  const attachmentsByTodo = getAttachmentsByTodo();
  res.json(rows.map((row) => toTodo(row, attachmentsByTodo)));
});

router.post("/", (req, res) => {
  const text = (req.body.text || "").trim();
  if (!text) return res.status(400).json({ error: "text is required" });

  const id = crypto.randomUUID();
  db.prepare(
    "INSERT INTO todos (id, text, completed, due_date, due_time, reminded, created_at) VALUES (?, ?, 0, NULL, NULL, 0, ?)"
  ).run(id, text, new Date().toISOString());

  const row = db.prepare("SELECT * FROM todos WHERE id = ?").get(id);
  res.status(201).json(toTodo(row, {}));
});

router.patch("/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM todos WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "not found" });

  const text = req.body.text !== undefined ? String(req.body.text).trim() : existing.text;
  if (!text) return res.status(400).json({ error: "text cannot be empty" });

  const completed = req.body.completed !== undefined ? (req.body.completed ? 1 : 0) : existing.completed;

  const dueChanged = req.body.dueDate !== undefined || req.body.dueTime !== undefined;
  const dueDate = req.body.dueDate !== undefined ? req.body.dueDate || null : existing.due_date;
  const dueTime = req.body.dueTime !== undefined ? req.body.dueTime || null : existing.due_time;
  const reminded = dueChanged ? 0 : existing.reminded;

  db.prepare("UPDATE todos SET text = ?, completed = ?, due_date = ?, due_time = ?, reminded = ? WHERE id = ?").run(
    text,
    completed,
    dueDate,
    dueTime,
    reminded,
    req.params.id
  );

  const row = db.prepare("SELECT * FROM todos WHERE id = ?").get(req.params.id);
  res.json(toTodo(row, getAttachmentsByTodo()));
});

router.delete("/:id", (req, res) => {
  const attachments = db.prepare("SELECT * FROM attachments WHERE todo_id = ?").all(req.params.id);
  const result = db.prepare("DELETE FROM todos WHERE id = ?").run(req.params.id);

  if (result.changes === 0) return res.status(404).json({ error: "not found" });

  for (const attachment of attachments) {
    fs.rm(path.join(uploadsDir, attachment.filename), { force: true }, () => {});
  }

  res.status(204).end();
});

router.post("/:id/attachments", upload.array("files", 10), (req, res) => {
  const todo = db.prepare("SELECT id FROM todos WHERE id = ?").get(req.params.id);
  if (!todo) return res.status(404).json({ error: "not found" });

  const insert = db.prepare(
    "INSERT INTO attachments (id, todo_id, name, type, size, filename) VALUES (?, ?, ?, ?, ?, ?)"
  );
  for (const file of req.files) {
    insert.run(crypto.randomUUID(), req.params.id, file.originalname, file.mimetype, file.size, file.filename);
  }

  const row = db.prepare("SELECT * FROM todos WHERE id = ?").get(req.params.id);
  res.status(201).json(toTodo(row, getAttachmentsByTodo()));
});

module.exports = router;
