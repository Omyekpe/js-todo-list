const path = require("node:path");
const fs = require("node:fs");

const uploadsDir = path.join(__dirname, "uploads");
const frontendDir = path.join(__dirname, "..", "public");

fs.mkdirSync(uploadsDir, { recursive: true });

module.exports = { uploadsDir, frontendDir };
