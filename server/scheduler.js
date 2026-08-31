const db = require("./db");
const { webpush } = require("./push");

const CHECK_INTERVAL_MS = 15 * 1000;

function checkReminders() {
  const candidates = db
    .prepare(
      "SELECT * FROM todos WHERE completed = 0 AND reminded = 0 AND due_date IS NOT NULL AND due_time IS NOT NULL"
    )
    .all();

  const due = candidates.filter((row) => {
    const dueAt = new Date(`${row.due_date}T${row.due_time}:00`);
    return dueAt.getTime() <= Date.now();
  });

  if (due.length === 0) return;

  const subscriptions = db.prepare("SELECT * FROM push_subscriptions").all();
  const markReminded = db.prepare("UPDATE todos SET reminded = 1 WHERE id = ?");
  const deleteSubscription = db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?");

  for (const todo of due) {
    markReminded.run(todo.id);

    const payload = JSON.stringify({ title: "Task due", body: todo.text });

    for (const sub of subscriptions) {
      const pushSubscription = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
      webpush.sendNotification(pushSubscription, payload).catch((err) => {
        if (err.statusCode === 404 || err.statusCode === 410) {
          deleteSubscription.run(sub.endpoint);
        } else {
          console.error("Push failed:", err.statusCode, err.body);
        }
      });
    }
  }
}

module.exports = { checkReminders, CHECK_INTERVAL_MS };
