#!/usr/bin/env node
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const researchRoot = path.join(repoRoot, "series/open-source-review/research");
const args = parseArgs(process.argv.slice(2));
const endDate = args.date || formatDate(new Date());
const startDate = shiftDate(endDate, -6);
const weekDir = path.join(researchRoot, "weekly");
const outputPath = path.join(weekDir, `${startDate}_to_${endDate}.md`);
const htmlOutputPath = path.join(weekDir, `${startDate}_to_${endDate}.html`);

await mkdir(weekDir, { recursive: true });

const days = await loadDailyDocs(startDate, endDate);
const selectedRows = days
  .filter((day) => day.selected)
  .map((day) => ({
    date: day.date,
    fullName: day.selected.fullName,
    score: day.selected.totalScore,
    url: day.selected.url
  }));
const candidateCounts = new Map();
for (const day of days) {
  for (const candidate of day.candidates || []) {
    const key = candidate.fullName;
    const current = candidateCounts.get(key) || { fullName: key, count: 0, maxStars: 0, url: candidate.url };
    current.count += 1;
    current.maxStars = Math.max(current.maxStars, candidate.stars || 0);
    current.url = current.url || candidate.url;
    candidateCounts.set(key, current);
  }
}
const repeated = [...candidateCounts.values()]
  .sort((a, b) => b.count - a.count || b.maxStars - a.maxStars)
  .slice(0, 10);

const report = `# AI 开源项目周复盘

- 周期：${startDate} 至 ${endDate}
- 生成时间：${new Date().toISOString()}
- 状态：待人工补充发布表现

## 本周自动选题

${selectedRows.length ? selectedRows.map((row) => `- ${row.date}: [${row.fullName}](${row.url})，评分 ${row.score}/100`).join("\n") : "- 本周没有找到已生成的 selected.json。"}

## 候选池高频项目

${repeated.length ? repeated.map((item) => `- [${item.fullName}](${item.url || `https://github.com/${item.fullName}`})：出现 ${item.count} 次，最高 stars ${item.maxStars}`).join("\n") : "- 暂无候选数据。"}

## 小红书表现人工记录

| 日期 | 标题 | 播放 | 完播 | 收藏 | 评论关键词 | 下次调整 |
| --- | --- | ---: | ---: | ---: | --- | --- |
| 待填 | 待填 | 0 | 0% | 0 | 待填 | 待填 |

## 下周选题权重建议

- 如果“Codex 周边”收藏/评论更高，下周提高 \`codex\`、\`skills\`、\`plugin\` 相关 watchlist 权重。
- 如果“统一配置管理”更高，继续追踪 cc-switch、provider management、MCP 可视化工具。
- 如果“本地 Agent / CLI”更高，继续追踪 terminal coding agent、prompt cache、tool-use 类项目。
- 不引用中文讨论数据作为事实主证据；它只用于标题角度和用户痛点判断。
`;

await writeFile(outputPath, report, "utf8");
await writeFile(htmlOutputPath, renderWeeklyHtml({ startDate, endDate, selectedRows, repeated }), "utf8");
console.log(`Open source weekly review complete: ${path.relative(repoRoot, outputPath)}`);

async function loadDailyDocs(start, end) {
  const entries = await readdir(researchRoot, { withFileTypes: true });
  const dates = entries
    .filter((entry) => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(entry.name))
    .map((entry) => entry.name)
    .filter((date) => date >= start && date <= end)
    .sort();

  const docs = [];
  for (const date of dates) {
    const dayDir = path.join(researchRoot, date);
    docs.push({
      date,
      candidates: await readJsonIfExists(path.join(dayDir, "candidates.json"), "candidates"),
      selected: await readJsonIfExists(path.join(dayDir, "selected.json"), "selected")
    });
  }
  return docs;
}

async function readJsonIfExists(filePath, key) {
  try {
    const doc = JSON.parse(await readFile(filePath, "utf8"));
    return key ? doc[key] : doc;
  } catch {
    return key === "candidates" ? [] : null;
  }
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg.startsWith("--")) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      result[key] = argv[index + 1];
      index += 1;
    }
  }
  return result;
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

function shiftDate(dateText, days) {
  const date = new Date(`${dateText}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function renderWeeklyHtml({ startDate, endDate, selectedRows, repeated }) {
  const selectedCount = selectedRows.length;
  const repeatedMax = repeated[0]?.count || 0;
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>AI 开源项目周复盘 - ${escapeHtml(startDate)} 至 ${escapeHtml(endDate)}</title>
  <style>
    :root {
      color-scheme: light;
      --ink: #172033;
      --muted: #667085;
      --line: #d8e0ee;
      --bg: #f6f8fb;
      --panel: #ffffff;
      --green: #16835f;
      --amber: #b26a00;
      --red: #c24132;
      --blue: #2563eb;
      --violet: #7c3aed;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.55;
    }
    main { max-width: 1180px; margin: 0 auto; padding: 28px 20px 42px; }
    h1 { margin: 0 0 8px; font-size: clamp(30px, 4vw, 48px); line-height: 1.08; letter-spacing: 0; }
    h2 { margin: 0 0 14px; font-size: 20px; }
    h3 { margin: 0 0 7px; font-size: 16px; }
    p { margin: 0; }
    header { margin-bottom: 22px; }
    .sub { color: var(--muted); max-width: 760px; }
    .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 18px 0; }
    .metric, section, .item {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      box-shadow: 0 10px 24px rgba(16, 24, 40, 0.04);
    }
    .metric { padding: 14px; }
    .metric .label { color: var(--muted); font-size: 13px; }
    .metric .value { display: block; margin-top: 4px; font-size: 26px; font-weight: 760; }
    .grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 16px; }
    section { padding: 18px; }
    .span-7 { grid-column: span 7; }
    .span-5 { grid-column: span 5; }
    .span-12 { grid-column: span 12; }
    .timeline { width: 100%; height: auto; display: block; }
    .list { display: grid; gap: 10px; }
    .item { padding: 13px; }
    .row { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
    .score { color: var(--blue); font-size: 20px; font-weight: 760; }
    .muted { color: var(--muted); font-size: 13px; }
    ol { margin: 0; padding-left: 22px; }
    li + li { margin-top: 7px; }
    code { background: #eef2f7; padding: 1px 5px; border-radius: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    a { color: var(--blue); text-decoration: none; }
    a:hover { text-decoration: underline; }
    @media (max-width: 860px) {
      .span-7, .span-5 { grid-column: span 12; }
      .metrics { grid-template-columns: repeat(2, 1fr); }
    }
    @media (max-width: 560px) {
      main { padding: 20px 14px 34px; }
      .metrics { grid-template-columns: 1fr; }
      .row { display: block; }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>AI 开源项目周复盘</h1>
      <p class="sub">${escapeHtml(startDate)} 至 ${escapeHtml(endDate)}。这页给用户快速看懂：本周选了什么、候选池反复出现什么、哪些数据还需要人工补。</p>
    </header>

    <div class="metrics">
      <div class="metric"><span class="label">本周自动选题</span><span class="value">${selectedCount}</span></div>
      <div class="metric"><span class="label">高频候选</span><span class="value">${repeated.length}</span></div>
      <div class="metric"><span class="label">最高出现次数</span><span class="value">${repeatedMax}</span></div>
      <div class="metric"><span class="label">人工待补</span><span class="value">4</span></div>
    </div>

    <div class="grid">
      <section class="span-7">
        <h2>一周关系图</h2>
        ${renderWeeklySvg(selectedCount, repeated.length)}
      </section>

      <section class="span-5">
        <h2>下一步</h2>
        <ol>
          <li>从小红书后台补播放、完播、收藏、评论关键词。</li>
          <li>把高收藏/高评论方向反馈到 <code>config.json</code> 的关键词和 watchlist。</li>
          <li>下周继续用 GitHub/README/release/license 做事实主证据，中文讨论只做角度参考。</li>
        </ol>
      </section>

      <section class="span-7">
        <h2>本周自动选题</h2>
        <div class="list">
          ${selectedRows.length ? selectedRows.map(renderSelectedRow).join("") : `<p class="muted">本周没有找到已生成的 <code>selected.json</code>。</p>`}
        </div>
      </section>

      <section class="span-5">
        <h2>候选池高频项目</h2>
        <div class="list">
          ${repeated.length ? repeated.map(renderRepeatedRow).join("") : `<p class="muted">暂无候选数据。</p>`}
        </div>
      </section>

      <section class="span-12">
        <h2>文件分工</h2>
        <div class="list">
          <div class="item"><strong>给 AI / 归档：</strong><code>${escapeHtml(path.basename(outputPath))}</code> 保留 Markdown 周报，方便 diff 和后续自动读取。</div>
          <div class="item"><strong>给用户：</strong><code>${escapeHtml(path.basename(htmlOutputPath))}</code> 用指标、关系图和清单快速说明本周结论。</div>
        </div>
      </section>
    </div>
  </main>
</body>
</html>
`;
}

function renderSelectedRow(row) {
  return `<div class="item">
    <div class="row">
      <h3>${escapeHtml(row.date)} · <a href="${escapeHtml(row.url)}">${escapeHtml(row.fullName)}</a></h3>
      <span class="score">${escapeHtml(String(row.score))}/100</span>
    </div>
  </div>`;
}

function renderRepeatedRow(item) {
  return `<div class="item">
    <div class="row">
      <h3><a href="${escapeHtml(item.url || `https://github.com/${item.fullName}`)}">${escapeHtml(item.fullName)}</a></h3>
      <span class="score">${escapeHtml(String(item.count))} 次</span>
    </div>
    <p class="muted">最高 stars ${escapeHtml(String(item.maxStars || 0))}</p>
  </div>`;
}

function renderWeeklySvg(selectedCount, repeatedCount) {
  return `<svg class="timeline" viewBox="0 0 720 210" role="img" aria-label="从每日候选到本周选题再到下周权重调整的关系图">
    <defs>
      <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
        <path d="M0,0 L0,6 L7,3 z" fill="#64748b"/>
      </marker>
    </defs>
    <rect x="28" y="48" width="170" height="96" rx="8" fill="#eff6ff" stroke="#2563eb" stroke-width="2"/>
    <text x="48" y="84" fill="#1d4ed8" font-size="18" font-weight="700">每日候选池</text>
    <text x="48" y="114" fill="#475569" font-size="13">GitHub / README / release</text>
    <text x="48" y="134" fill="#1d4ed8" font-size="13" font-weight="700">高频 ${escapeHtml(String(repeatedCount))} 个</text>

    <path d="M208 96 L282 96" stroke="#64748b" stroke-width="2" marker-end="url(#arrow)"/>
    <rect x="292" y="48" width="170" height="96" rx="8" fill="#ecfdf5" stroke="#16835f" stroke-width="2"/>
    <text x="312" y="84" fill="#106247" font-size="18" font-weight="700">本周选题</text>
    <text x="312" y="114" fill="#475569" font-size="13">selected.json 汇总</text>
    <text x="312" y="134" fill="#106247" font-size="13" font-weight="700">已选 ${escapeHtml(String(selectedCount))} 个</text>

    <path d="M472 96 L546 96" stroke="#64748b" stroke-width="2" marker-end="url(#arrow)"/>
    <rect x="556" y="48" width="140" height="96" rx="8" fill="#fff7ed" stroke="#b26a00" stroke-width="2"/>
    <text x="576" y="84" fill="#92400e" font-size="18" font-weight="700">下周调整</text>
    <text x="576" y="114" fill="#475569" font-size="13">人工指标回填</text>
    <text x="576" y="134" fill="#92400e" font-size="13" font-weight="700">更新权重</text>
  </svg>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
