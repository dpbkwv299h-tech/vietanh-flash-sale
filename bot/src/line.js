import crypto from "node:crypto";

const MAX_FILE = 15 * 1024 * 1024;

export function validSignature(secret, rawBody, signature) {
  const want = crypto.createHmac("sha256", secret).update(rawBody).digest();
  const got = Buffer.from(String(signature ?? ""), "base64");
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

export class LineClient {
  constructor(token) { this.headers = { authorization: `Bearer ${token}` }; }

  async #post(kind, body) {
    const res = await fetch(`https://api.line.me/v2/bot/message/${kind}`, {
      method: "POST", headers: { ...this.headers, "content-type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) throw new Error(`LINE ${kind} ${res.status}: ${await res.text()}`);
  }
  reply(replyToken, messages) { return this.#post("reply", { replyToken, messages }); }
  push(to, messages) { return this.#post("push", { to, messages }); }

  async download(messageId) {
    const res = await fetch(`https://api-data.line.me/v2/bot/message/${messageId}/content`,
      { headers: this.headers, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`LINE content ${res.status}`);
    const chunks = []; let size = 0;
    for await (const c of res.body) {
      if ((size += c.length) > MAX_FILE) throw new Error("File vượt 15 MB");
      chunks.push(c);
    }
    return Buffer.concat(chunks);
  }
}
