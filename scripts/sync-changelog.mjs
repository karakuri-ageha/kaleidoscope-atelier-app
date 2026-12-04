// 公開履歴の正本 docs/CHANGELOG.md から、アプリ内の表だけを同期する。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const markdown = readFileSync(resolve(root, "docs/CHANGELOG.md"), "utf8");
const appPath = resolve(root, "apps/kaleidoscope/index.html");
const app = readFileSync(appPath, "utf8");
const entries = markdown.split(/\r?\n/).filter(line => /^\| v\d+\.\d+\.\d+ \|/.test(line)).map(line => {
  const cells = line.split("|").slice(1, -1).map(cell => cell.trim());
  if (cells.length !== 3) throw new Error("更新履歴の列はバージョン・公開日・主な変更の3列です。");
  const [version, date, changes] = cells;
  const match = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(date);
  if (!match) throw new Error("公開日は年月日で指定してください: " + version);
  const iso = `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
  if (new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) !== iso) throw new Error("公開日が不正です: " + version);
  const items = changes.split(/<br\s*\/?\s*>/i).map(value => value.trim()).filter(Boolean);
  if (!items.length) throw new Error("変更内容が空です: " + version);
  return { version, date, iso, items };
});
if (!entries.length || new Set(entries.map(entry => entry.version)).size !== entries.length) throw new Error("更新履歴が空か、バージョンが重複しています。");
for (let i = 1; i < entries.length; i++) {
  if (entries[i].iso > entries[i - 1].iso) throw new Error("更新履歴は新しい順に記載してください。");
}
const escape = value => value.replace(/[&<>\"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const indent = "          ";
const rows = entries.map(entry => `${indent}    <tr><th scope="row">${escape(entry.version)}</th><td><time datetime="${entry.iso}">${escape(entry.date)}</time></td><td><ul>${entry.items.map(item => `<li>${escape(item)}</li>`).join("")}</ul></td></tr>`).join("\n");
const generated = [
  `${indent}<!-- RELEASE_HISTORY_START -->`,
  `${indent}<p class="changelog-current">現在のバージョン：<strong id="currentReleaseVersion">${escape(entries[0].version)}</strong></p>`,
  `${indent}<p class="changelog-scroll-note">表は左右にスクロールできます。</p>`,
  `${indent}<div class="changelog-table-wrap" role="region" aria-label="バージョンごとの更新履歴" tabindex="0">`,
  `${indent}  <table class="changelog-table">`,
  `${indent}    <caption>頌織象成の公開履歴（新しい順）</caption>`,
  `${indent}    <colgroup><col style="width:16%"><col style="width:23%"><col style="width:61%"></colgroup>`,
  `${indent}    <thead><tr><th scope="col">バージョン</th><th scope="col">公開日</th><th scope="col">主な変更</th></tr></thead>`,
  `${indent}    <tbody>`, rows,
  `${indent}    </tbody>`, `${indent}  </table>`, `${indent}</div>`,
  `${indent}<!-- RELEASE_HISTORY_END -->`
].join("\n");
const marker = /^          <!-- RELEASE_HISTORY_START -->[\s\S]*?^          <!-- RELEASE_HISTORY_END -->/gm;
if ((app.match(marker) || []).length !== 1) throw new Error("アプリ内の更新履歴マーカーが一意ではありません。");
const updated = app.replace(marker, () => generated);
if (process.argv.includes("--check")) {
  if (updated !== app) throw new Error("更新履歴が未同期です。node scripts/sync-changelog.mjs を実行してください。");
  console.log("更新履歴は一致しています: " + entries[0].version);
} else {
  if (updated !== app) writeFileSync(appPath, updated);
  console.log("更新履歴を同期しました: " + entries[0].version);
}
