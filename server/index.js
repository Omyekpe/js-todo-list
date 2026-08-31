const express = require("express");
const { uploadsDir, frontendDir } = require("./paths");
const todosRouter = require("./routes/todos");
const attachmentsRouter = require("./routes/attachments");
const pushRouter = require("./routes/push");
const { checkReminders, CHECK_INTERVAL_MS } = require("./scheduler");

const PORT = process.env.PORT || 3000;

const app = express();

app.use(express.json());
app.use("/uploads", express.static(uploadsDir));
app.use("/api/todos", todosRouter);
app.use("/api/attachments", attachmentsRouter);
app.use("/api/push", pushRouter);
app.use(express.static(frontendDir));

app.listen(PORT, () => {
  console.log(`To-Do List server running at http://localhost:${PORT}`);
});

checkReminders();
setInterval(checkReminders, CHECK_INTERVAL_MS);
