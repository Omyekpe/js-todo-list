const express = require("express");
const db = require("../db");
const { vapidPublicKey } = require("../push");

const router = express.Router();

router.get("/vapid-public-key", (req, res) => {
  res.json({ publicKey: vapidPublicKey });
});

router.post("/subscribe", (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    return res.status(400).json({ error: "invalid subscription" });
  }

  db.prepare("INSERT OR REPLACE INTO push_subscriptions (endpoint, p256dh, auth) VALUES (?, ?, ?)").run(
    endpoint,
    keys.p256dh,
    keys.auth
  );

  res.status(201).end();
});

router.post("/unsubscribe", (req, res) => {
  const { endpoint } = req.body || {};
  if (endpoint) {
    db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(endpoint);
  }
  res.status(204).end();
});

module.exports = router;
