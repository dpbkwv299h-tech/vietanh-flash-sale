// Xem thử không cần LINE: npm run preview -- file1.xlsx [file2.xlsx ...]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseExcel } from "./excel.js";
import { Store } from "./store.js";
import { summaryText } from "./report.js";
import { renderPages } from "./render.js";

const files = process.argv.slice(2);
if (!files.length) { console.error("Cách dùng: npm run preview -- file.xlsx"); process.exit(1); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bot-"));
try {
  const store = new Store(dir);
  let entry;
  for (const f of files) entry = store.add(await parseExcel(fs.readFileSync(f)));
  console.log(summaryText(entry.report, entry.updatedAt));
  fs.mkdirSync("preview", { recursive: true });
  renderPages(entry.report, entry.updatedAt).forEach((png, i) => {
    fs.writeFileSync(`preview/trang-${i + 1}.png`, png);
    console.log(`→ preview/trang-${i + 1}.png`);
  });
} finally { fs.rmSync(dir, { recursive: true }); }
