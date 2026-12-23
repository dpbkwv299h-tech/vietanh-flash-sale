import { parseExcel, FormatError } from "./excel.js";
import { summaryText, detailText } from "./report.js";
import { renderPages } from "./render.js";
import { norm } from "./text.js";

const MENU = [
  "🤖 BOT BÁO CÁO DOANH THU", "",
  "/baocao – báo cáo mới nhất (tóm tắt + ảnh bảng)",
  "/tomtat – chỉ phần chữ",
  "/st <tên> – xem một siêu thị / QLTP, ví dụ: /st quang trung",
  "/id – lấy ID để cấp quyền", "",
  "Admin gửi file Excel vào đây, bot tự đọc và trả báo cáo."
].join("\n");
const text = t => ({ type: "text", text: t.slice(0, 5000) });

export class Bot {
  constructor({ store, line, publicUrl, adminIds = [], allowedIds = [], pushIds = [] }) {
    Object.assign(this, { store, line, publicUrl, adminIds, allowedIds, pushIds });
    this.seen = new Set();
  }

  async handle(event) {
    // LINE có thể gửi lại cùng một sự kiện.
    if (this.seen.has(event.webhookEventId)) return;
    this.seen.add(event.webhookEventId);
    if (this.seen.size > 1000) this.seen.delete(this.seen.values().next().value);
    if (event.type !== "message" || !event.replyToken) return;

    const s = event.source, chatId = s.groupId ?? s.roomId ?? s.userId;
    const isPrivate = s.type === "user", isAdmin = this.adminIds.includes(s.userId);
    const allowed = this.allowedIds.includes(chatId) || (isPrivate && isAdmin);
    const m = event.message;
    const reply = messages => this.line.reply(event.replyToken, messages);

    if (m.type === "text") {
      const [, cmd, arg] = m.text.trim().match(/^\/(\S+)\s*([\s\S]*)$/) ?? [];
      if (!cmd) return isPrivate && allowed ? reply([text(MENU)]) : undefined;
      const c = norm(cmd);
      if (c === "id") return reply([text(`ID cuộc trò chuyện: ${chatId}` + (isPrivate ? "" : `\nID của bạn: ${s.userId ?? "không lấy được"}`))]);
      if (!allowed) return;
      if (c === "menu" || c === "help") return reply([text(MENU)]);
      if (!["baocao", "tomtat", "st"].includes(c)) return;
      const entry = this.store.latest();
      if (!entry) return reply([text("Chưa có số liệu. Admin hãy gửi file Excel doanh thu.")]);
      if (c === "st") return reply([text(arg ? detailText(entry.report, arg) : "Gõ kèm tên, ví dụ: /st quang trung")]);
      if (c === "tomtat") return reply([text(summaryText(entry.report, entry.updatedAt))]);
      return reply(this.messages(entry));
    }

    if (m.type === "file" && isAdmin && allowed && /\.xlsx$/i.test(m.fileName ?? "")) {
      let entry;
      try { entry = this.store.add(await parseExcel(await this.line.download(m.id))); }
      catch (e) {
        if (!(e instanceof FormatError)) {
          await reply([text("Bot gặp lỗi khi đọc file, hãy gửi lại sau ít phút.")]);
          throw e;
        }
        // Trong nhóm, file Excel không liên quan thì bỏ qua, không làm phiền.
        return isPrivate ? reply([text(`⚠️ ${e.message}`)]) : undefined;
      }
      const messages = this.messages(entry);
      await reply(messages);
      if (!isPrivate) return;
      const failed = [];
      for (const id of this.pushIds) {
        try { await this.line.push(id, messages); }
        catch (e) { console.error(e); failed.push(id); }
      }
      if (failed.length) await this.line.push(chatId, [text(`⚠️ Không đẩy được báo cáo tới: ${failed.join(", ")}. Có thể đã hết hạn mức tin.`)]);
    }
  }

  // LINE cho tối đa 5 tin mỗi lần trả lời: 1 chữ + 4 ảnh.
  messages({ report, updatedAt }) {
    return [text(summaryText(report, updatedAt)), ...renderPages(report, updatedAt).map(png => {
      const url = `${this.publicUrl}/images/${this.store.saveImage(png)}`;
      return { type: "image", originalContentUrl: url, previewImageUrl: url };
    })];
  }
}
