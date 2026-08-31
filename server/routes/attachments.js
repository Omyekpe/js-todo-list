const path = require("node:path");
const fs = require("node:fs");
const express = require("express");
const db = require("../db");
const { uploadsDir } = require("../paths");

const router = express.Router();

router.delete("/:id", (req, res) => {
  const attachment = db.prepare("SELECT * FROM attachments WHERE id = ?").get(req.params.id);
  if (!attachment) return res.status(404).json({ error: "not found" });

  db.prepare("DELETE FROM attachments WHERE id = ?").run(req.params.id);
  fs.rm(path.join(uploadsDir, attachment.filename), { force: true }, () => {});

  res.status(204).end();
});

module.exports = router;
