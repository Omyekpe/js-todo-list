const fs = require("node:fs");
const path = require("node:path");
const webpush = require("web-push");

const keysPath = path.join(__dirname, "vapid-keys.json");

let keys;
if (fs.existsSync(keysPath)) {
  keys = JSON.parse(fs.readFileSync(keysPath, "utf8"));
} else {
  keys = webpush.generateVAPIDKeys();
  fs.writeFileSync(keysPath, JSON.stringify(keys, null, 2));
  console.log("Generated new VAPID keys at server/vapid-keys.json");
}

webpush.setVapidDetails("mailto:arcteggzz@gmail.com", keys.publicKey, keys.privateKey);

module.exports = {
  vapidPublicKey: keys.publicKey,
  webpush,
};
