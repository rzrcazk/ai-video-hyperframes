#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { Buffer } from "node:buffer";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const defaultConfigPath = path.join(repoRoot, "series/open-source-review/research/config.json");
let tokenCache;

const args = parseArgs(process.argv.slice(2));
const stage = args.stage || "all";
const configPath = path.resolve(repoRoot, args.config || defaultConfigPath);
const config = JSON.parse(await readFile(configPath, "utf8"));
const today = args.date || formatDate(new Date());
const outDir = path.join(repoRoot, "series/open-source-review/research", today);
const cutoffDate = shiftDate(today, -config.recentDays);

try {
  await main();
} catch (error) {
  try {
    await writeDailyHtmlReport({ status: "failed", error });
  } catch (reportError) {
    console.error(`Daily HTML report failed: ${reportError.message}`);
  }
  console.error(`Open source daily ${stage} failed: ${error.message}`);
  process.exitCode = 1;
}

async function main() {
  await mkdir(outDir, { recursive: true });

  if (stage === "all" || stage === "candidates") {
    const candidates = await collectCandidates(config);
    await writeJson("candidates.json", {
      generatedAt: new Date().toISOString(),
      date: today,
      cutoffDate,
      sourcePolicy: "GitHub API 为主；中文讨论只作为人工视频角度参考，不作为事实主证据。",
      candidates
    });
  }

  if (stage === "all" || stage === "score") {
    const candidateDoc = await readJson("candidates.json");
    const scored = scoreCandidates(candidateDoc.candidates, config).sort((a, b) => b.totalScore - a.totalScore);
    const topCount = Number(args.top || config.topCount || 3);
    await writeJson("scores.json", {
      generatedAt: new Date().toISOString(),
      date: today,
      weights: config.weights,
      topCount,
      top: scored.slice(0, topCount),
      all: scored
    });
  }

  if (stage === "all" || stage === "draft") {
    const scoresDoc = await readJson("scores.json");
    const selected = selectCandidate(scoresDoc);
    if (!selected) {
      throw new Error("没有可用于生成草稿的候选项目。");
    }
    await writeJson("selected.json", {
      generatedAt: new Date().toISOString(),
      status: "待人审",
      selected
    });
    await writeDrafts(selected, scoresDoc.top, config);
  }

  await writeDailyHtmlReport({ status: "success" });
  console.log(`Open source daily ${stage} complete: ${path.relative(repoRoot, outDir)}`);
}

function selectCandidate(scoresDoc) {
  const candidates = [...(scoresDoc.top || []), ...(scoresDoc.all || [])]
    .filter((candidate, index, all) => all.findIndex((item) => item.fullName === candidate.fullName) === index);
  if (args.select) {
    const needle = args.select.toLowerCase();
    const manual = candidates.find((candidate) => {
      const values = [candidate.fullName, candidate.name, candidate.url].filter(Boolean).map((value) => value.toLowerCase());
      return values.some((value) => value === needle || value.includes(needle));
    });
    if (!manual) throw new Error(`没有找到手动指定的候选项目：${args.select}`);
    if (manual.error || manual.totalScore <= 0) throw new Error(`手动指定的候选项目不可用：${args.select}`);
    return manual;
  }
  return candidates.find((candidate) => candidate.totalScore > 0 && !candidate.error);
}

async function collectCandidates(cfg) {
  const repos = new Map();

  for (const fullName of cfg.watchlist || []) {
    const repo = await fetchRepo(fullName, "watchlist");
    if (repo) repos.set(repo.fullName.toLowerCase(), repo);
  }

  if (!args.watchlistOnly) {
    for (const query of cfg.searchQueries || []) {
      const results = await searchRepos(query, cfg.maxSearchResultsPerQuery || 4);
      for (const item of results) {
        if (repos.size >= (cfg.maxCandidates || 24)) break;
        const repo = await fetchRepo(item.full_name, `search:${query}`);
        if (repo) repos.set(repo.fullName.toLowerCase(), repo);
      }
    }
  }

  return [...repos.values()]
    .filter((repo) => repo.error || !repo.archived)
    .filter((repo) => repo.error || daysSince(repo.pushedAt) <= cfg.recentDays)
    .sort((a, b) => b.stars - a.stars);
}

async function fetchRepo(fullName, discoveredBy) {
  try {
    const repo = await github(`/repos/${fullName}`);
    const [readme, release] = await Promise.all([
      fetchReadme(fullName),
      fetchLatestRelease(fullName)
    ]);

    return {
      fullName: repo.full_name,
      name: repo.name,
      owner: repo.owner?.login,
      description: repo.description || "",
      url: repo.html_url,
      homepage: repo.homepage || "",
      language: repo.language || "",
      topics: repo.topics || [],
      stars: repo.stargazers_count || 0,
      forks: repo.forks_count || 0,
      openIssues: repo.open_issues_count || 0,
      license: normalizeLicense(repo.license?.spdx_id),
      createdAt: repo.created_at,
      updatedAt: repo.updated_at,
      pushedAt: repo.pushed_at,
      defaultBranch: repo.default_branch,
      archived: Boolean(repo.archived),
      discoveredBy,
      readme,
      latestRelease: release,
      packageHints: extractPackageHints(readme?.text || ""),
      sourceLinks: buildSourceLinks(repo, readme, release)
    };
  } catch (error) {
    return {
      fullName,
      discoveredBy,
      error: error.message,
      sourceLinks: [`https://github.com/${fullName}`]
    };
  }
}

async function fetchReadme(fullName) {
  try {
    const readme = await github(`/repos/${fullName}/readme`);
    const text = Buffer.from(readme.content || "", readme.encoding || "base64").toString("utf8");
    return {
      path: readme.path,
      url: readme.html_url,
      length: text.length,
      summary: summarizeReadme(text),
      text: text.slice(0, 14000)
    };
  } catch {
    return null;
  }
}

async function fetchLatestRelease(fullName) {
  try {
    const release = await github(`/repos/${fullName}/releases/latest`);
    return {
      name: release.name || release.tag_name,
      tagName: release.tag_name,
      publishedAt: release.published_at,
      url: release.html_url,
      bodySummary: summarizeReadme(release.body || "")
    };
  } catch {
    return null;
  }
}

async function searchRepos(query, perPage) {
  const q = `${query} pushed:>${cutoffDate} archived:false`;
  const pathName = `/search/repositories?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=${perPage}`;
  const result = await github(pathName);
  return result.items || [];
}

async function github(pathName) {
  let lastError;
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await githubFetch(pathName);
    } catch (error) {
      lastError = error;
      if (!isTransientGithubError(error) || attempt === maxAttempts) break;
      await sleep(700 * attempt);
    }
  }

  try {
    return githubViaCli(pathName);
  } catch (cliError) {
    const error = new Error(`${lastError?.message || "GitHub fetch failed"}；gh api fallback 也失败：${cliError.message}`);
    error.cause = lastError;
    throw error;
  }
}

async function githubFetch(pathName) {
  const token = getGithubToken();
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "ai-video-hyperframes-open-source-daily"
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`https://api.github.com${pathName}`, { headers });
  if (response.status === 404) {
    const error = new Error(`GitHub 404: ${pathName}`);
    error.status = 404;
    throw error;
  }
  if (!response.ok) {
    const text = await response.text();
    const error = new Error(`GitHub ${response.status}: ${pathName} ${text.slice(0, 180)}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function githubViaCli(pathName) {
  const output = execFileSync("gh", ["api", pathName], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 20 * 1024 * 1024
  });
  return JSON.parse(output);
}

function isTransientGithubError(error) {
  const status = error.status || error.cause?.status;
  if ([429, 500, 502, 503, 504].includes(status)) return true;
  const message = `${error.message || ""} ${error.cause?.message || ""}`;
  return /(ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN|network|fetch failed)/i.test(message);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getGithubToken() {
  if (tokenCache !== undefined) return tokenCache;
  if (process.env.GITHUB_TOKEN) {
    tokenCache = process.env.GITHUB_TOKEN;
    return tokenCache;
  }
  try {
    tokenCache = execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    tokenCache = "";
  }
  return tokenCache;
}

function scoreCandidates(candidates, cfg) {
  return candidates.map((repo) => {
    if (repo.error) {
      return {
        ...repo,
        totalScore: 0,
        scoreBreakdown: {},
        reasons: [`抓取失败：${repo.error}`],
        rejectReason: "数据不完整，不能进入当天选题。"
      };
    }

    const text = searchableText(repo);
    const aiHits = keywordHits(text, cfg.aiKeywords);
    const storyHits = keywordHits(text, cfg.storyKeywords);
    const readmeLength = repo.readme?.length || 0;
    const releaseAge = repo.latestRelease?.publishedAt ? daysSince(repo.latestRelease.publishedAt) : null;
    const pushAge = daysSince(repo.pushedAt);

    const hasLicense = Boolean(repo.license);
    const aiRelevance = clamp(Math.round((aiHits.length / 7) * cfg.weights.aiRelevance), 0, cfg.weights.aiRelevance);
    const xiaohongshuNarrative = clamp(
      Math.round(
        Math.min(storyHits.length, 7) * 2.4 +
        (repo.description ? 3 : 0) +
        (readmeLength > 1200 ? 4 : 0) +
        (repo.homepage ? 2 : 0)
      ),
      0,
      cfg.weights.xiaohongshuNarrative
    );
    const freshness = clamp(
      Math.round(
        (pushAge <= 7 ? 10 : pushAge <= 30 ? 7 : 4) +
        (releaseAge === null ? 0 : releaseAge <= 30 ? 7 : releaseAge <= 90 ? 4 : 1) +
        (daysSince(repo.createdAt) <= 180 ? 3 : 1)
      ),
      0,
      cfg.weights.freshness
    );
    const credibility = clamp(
      Math.round(
        (hasLicense ? 4 : 0) +
        (readmeLength > 2000 ? 4 : readmeLength > 600 ? 2 : 0) +
        (repo.latestRelease ? 3 : 0) +
        (repo.stars >= 1000 ? 2 : repo.stars >= 100 ? 1 : 0) +
        (repo.openIssues <= Math.max(20, repo.stars * 0.03) ? 2 : 0)
      ),
      0,
      cfg.weights.credibility
    );
    const productionCost = clamp(
      Math.round(
        (repo.packageHints.length ? 3 : 0) +
        (/(desktop|app|ui|gui|dashboard|cli|terminal|mcp|provider|switch)/i.test(text) ? 4 : 0) +
        (readmeLength < 28000 ? 2 : 1) +
        (repo.language ? 1 : 0)
      ),
      0,
      cfg.weights.productionCost
    );

    const rawScore = aiRelevance + xiaohongshuNarrative + freshness + credibility + productionCost;
    const risks = [];
    if (!hasLicense) risks.push("未检测到有效 license，发布前需要人工确认授权。");
    if (!repo.latestRelease) risks.push("未检测到 latest release，需要用 README 或提交记录判断版本状态。");
    if (readmeLength < 700) risks.push("README 信息偏少，视频事实需要额外查官方文档。");
    if (repo.openIssues > Math.max(50, repo.stars * 0.08)) risks.push("open issues 相对较多，发布前需要看 issue 质量。");
    const scoreCap = maturityScoreCap(repo, readmeLength, hasLicense);
    const totalScore = Math.min(rawScore, scoreCap);
    if (scoreCap < rawScore) risks.push(`成熟度上限将分数从 ${rawScore} cap 到 ${scoreCap}。`);

    return {
      ...withoutReadmeText(repo),
      totalScore,
      scoreBreakdown: {
        aiRelevance,
        xiaohongshuNarrative,
        freshness,
        credibility,
        productionCost
      },
      matchedKeywords: {
        ai: aiHits,
        story: storyHits
      },
      reasons: buildReasons(repo, { aiHits, storyHits, pushAge, releaseAge, risks }),
      rejectReason: buildRejectReason(repo, totalScore, risks)
    };
  });
}

function withoutReadmeText(repo) {
  if (!repo.readme) return repo;
  const { text, ...readme } = repo.readme;
  return { ...repo, readme };
}

function buildReasons(repo, detail) {
  const reasons = [];
  reasons.push(`AI 相关关键词：${detail.aiHits.slice(0, 6).join(", ") || "未明显命中"}`);
  reasons.push(`小红书叙事关键词：${detail.storyHits.slice(0, 6).join(", ") || "未明显命中"}`);
  reasons.push(`最近 push 距今 ${detail.pushAge} 天。`);
  if (detail.releaseAge !== null) reasons.push(`latest release 距今 ${detail.releaseAge} 天。`);
  if (repo.packageHints.length) reasons.push(`检测到安装线索：${repo.packageHints.slice(0, 3).join(" / ")}`);
  if (detail.risks.length) reasons.push(`风险：${detail.risks.join("；")}`);
  return reasons;
}

function buildRejectReason(repo, totalScore, risks) {
  if (totalScore < 45) return "综合分低于 45，除非当天没有更合适项目，否则不建议选。";
  if ((repo.readme?.length || 0) < 700) return "README 偏短，需补充官方资料后再考虑。";
  if (risks.length >= 3) return "风险项较多，需人工复核后再进入脚本。";
  return "可进入 Top 3 对比；最终是否选用等待人审。";
}

function maturityScoreCap(repo, readmeLength, hasLicense) {
  let cap = 100;
  const discoveredByWatchlist = repo.discoveredBy === "watchlist";
  if (!discoveredByWatchlist) {
    if (repo.stars < 5) cap = Math.min(cap, 60);
    else if (repo.stars < 20) cap = Math.min(cap, 70);
    else if (repo.stars < 100) cap = Math.min(cap, 85);
  }
  if (!hasLicense) cap = Math.min(cap, 78);
  if (!repo.latestRelease) cap = Math.min(cap, 82);
  if (readmeLength < 700) cap = Math.min(cap, 65);
  return cap;
}

async function writeDrafts(selected, top, cfg) {
  const repo = selected;
  const slug = slugify(repo.name || repo.fullName.split("/").pop());
  const title = `这个 AI 开发工具夯在哪：${repo.name}`;
  const now = new Date().toISOString();
  const readmeSummary = repo.readme?.summary || repo.description || "README 未提供可稳定摘要。";
  const releaseLine = repo.latestRelease
    ? `${repo.latestRelease.name || repo.latestRelease.tagName}（${repo.latestRelease.publishedAt}）`
    : "未检测到 latest release";
  const starLabel = `${repo.stars} stars`;
  const hookLine = repo.stars >= 1000
    ? `${starLabel} 不是白给的，${repo.name} 这个项目有点夯。`
    : `AI 开发党可以看一眼，${repo.name} 解决的是一个很具体的工具痛点。`;
  const solvedProblem = inferSolvedProblem(repo);
  const factTags = [
    starLabel,
    repo.license || "license 待确认",
    repo.language || "技术栈待确认",
    repo.packageHints[0] || "安装路径待人审",
    repo.latestRelease ? `release ${repo.latestRelease.tagName || repo.latestRelease.name}` : "release 待确认"
  ];
  const publishTitles = [
    `${repo.name}：这个 AI 开发工具解决了什么痛点？`,
    repo.stars >= 1000 ? `${starLabel} 不是白给的，${repo.name} 值得看吗？` : `AI 开发党可以看看 ${repo.name}`,
    `${repo.name} 上手前，先看这几个坑`
  ];
  const publishDescription = [
    `今天看一个 AI 开发工具开源项目：${repo.fullName}。`,
    `它主要解决的问题是：${solvedProblem}`,
    `从已抓取信息看，它目前是 ${starLabel}，主要技术栈是 ${repo.language || "未知"}，license 是 ${repo.license || "未检测到，需要人审确认"}。`,
    repo.packageHints[0] ? `想试的话，先看 README 里的安装方式：${repo.packageHints[0]}。` : "想试的话，先打开 README，确认安装方式、环境要求和 latest release。",
    `适合经常折腾 Codex、Claude Code、Gemini CLI、MCP 或本地 AI Agent 的开发者；如果你只想看概念、不想验证安装和权限风险，可以先收藏观察。`,
    (cfg.publishing?.hashtags || []).map((tag) => `#${tag}`).join(" ")
  ].join("\n\n");

  const research = `# ${repo.name} 选题研究

- 状态：待人审
- 生成时间：${now}
- 访问日期：${today}
- 项目：${repo.fullName}
- 地址：${repo.url}
- Homepage：${repo.homepage || "未提供"}
- Stars / Forks / Open Issues：${repo.stars} / ${repo.forks} / ${repo.openIssues}
- Language / License：${repo.language || "未知"} / ${repo.license || "未检测到"}
- Latest release：${releaseLine}
- 最近 push：${repo.pushedAt}

## 一句话判断

${makeOneLineValue(repo)}

## 关键证据

- README 摘要：${readmeSummary}
- 描述：${repo.description || "未提供"}
- Topics：${(repo.topics || []).join(", ") || "未提供"}
- 安装线索：${repo.packageHints.join(" / ") || "未检测到明确安装命令"}
- 来源链接：${repo.sourceLinks.map((link) => `[${link}](${link})`).join("、")}

## 评分

总分：${repo.totalScore}/100

| 维度 | 分数 |
| --- | ---: |
| AI 相关度 | ${repo.scoreBreakdown.aiRelevance} |
| 小红书叙事性 | ${repo.scoreBreakdown.xiaohongshuNarrative} |
| 新鲜度 | ${repo.scoreBreakdown.freshness} |
| 可信度 | ${repo.scoreBreakdown.credibility} |
| 制作成本 | ${repo.scoreBreakdown.productionCost} |

## Top 3 对比

${top.map((item, index) => `${index + 1}. **${item.fullName}**：${item.totalScore}/100。${item.rejectReason}`).join("\n")}

## 风险与人审清单

${repo.reasons.map((reason) => `- ${reason}`).join("\n")}
- 中文讨论热度未自动抓取；如果要引用中文文章，必须人工打开原文确认。
- 发布前需要重新确认 stars、release、license 等易变信息。
`;

  const script = `# 口播稿

## Voice

- Provider: ${cfg.voice.provider}
- Voice: ${cfg.voice.voice}
- Label: ${cfg.voice.label}
- Rate: ${cfg.voice.rate}
- Note: ${cfg.voice.note}

## Script

${hookLine}

它主要解决的问题是：${solvedProblem}

今天看的开源项目叫 ${repo.name}。它的核心价值可以简单理解成：${makeOneLineValue(repo)}

这个项目和 AI 开发工作流的关系很直接，不是泛泛讲概念，而是围绕开发者真实会碰到的工具管理、安装配置或使用体验问题来做增强。

从 GitHub 信息看，它目前是 ${starLabel}，主要使用 ${repo.language || "未知技术栈"}，license 是 ${repo.license || "未检测到，需要人审确认"}。项目描述是：${repo.description || "官方描述暂缺，需要人审补充。"}

如果你是 Codex、Claude Code、Gemini CLI、MCP 或本地 AI Agent 的重度用户，可以重点看三件事：第一，它到底解决哪个重复痛点；第二，安装路径是否足够清楚；第三，出问题时有没有 README、release 或 issue 能帮你避坑。

和今天候选里的其它项目相比，${repo.name} 更适合做成短视频，是因为它有明确的工具场景，也更容易用 GitHub 页面、README、终端命令、设置页和运行结果讲清楚。

我的建议是：先把它当成一个待验证的 AI 开发工具，不要只看 star 数。打开 README，确认安装方式，再看 latest release 和 issue。如果它刚好命中你的工作流，再动手试。
`;

  const storyboard = `# HyperFrames 分镜草案

- 平台：${cfg.video.platform}
- 画幅：${cfg.video.width}x${cfg.video.height} 竖屏
- 目标时长：${cfg.video.durationRangeSeconds[0]}-${cfg.video.durationRangeSeconds[1]} 秒
- 视觉：沿用 \`series/open-source-review/DESIGN.md\` 的亮色实录工具安利风，优先使用 GitHub/README/官网/终端/设置页/运行结果的真实截图或录屏式界面。
- 事实标签：${factTags.join(" / ")} / 访问日期 ${today}

| 时间 | 段落 | 画面模式 | 内容 |
| --- | --- | --- | --- |
| 0-3s | 爆点开场 | 亮色官网/GitHub 背景 + 粗体大标题 + star 标签 | ${hookLine} |
| 3-13s | 主要解决的问题 | 问题大字 + 真人鼠标指向 README/功能区 | ${solvedProblem} |
| 13-28s | 证据 | GitHub repo / README / release 关键区域 + 红框/拖选高亮 | ${repo.fullName}，${repo.language || "未知语言"}，${repo.license || "license 待确认"}，${starLabel}。 |
| 28-48s | 实操 | 终端命令 / 设置页 / 运行结果，上半屏界面下半屏放大字幕 | ${repo.packageHints[0] || "需要人审补充最小安装路径。"} |
| 48-63s | 避坑 | 红色注意卡 + 环境要求 / API Key / 权限 / issue 风险 | 检查 release、license、open issues 和 README 中的 prerequisites。 |
| 63-80s | 适合谁，不适合谁 | 结论卡 + 对比标签 | 适合 AI 开发工具重度用户；不适合只想看概念、但不愿验证安装风险的人。 |

## 复合短视频元素

- 资料卡：repo 名称、stars、license、latest release、支持平台、安装门槛、访问日期。
- 真实界面：GitHub README、官网/文档页、终端、配置面板、下载页、运行结果。
- 鼠标操作：点击圆环、停顿指向、拖选高亮、红框、箭头和局部放大。
- 代码 / 命令：只展示 README 中能确认的最小安装命令，运行成功点要停留 2-3 秒。
- 对比表：Top 3 候选按使用场景比较，不按 star 数简单排序；和 ${top.filter((item) => item.fullName !== repo.fullName).map((item) => item.name).slice(0, 2).join("、") || "同类工具"} 比，强调适合场景，不做拉踩。
- 结论卡：适合谁、不适合谁、发布前风险。

## 开头 3 秒检查

- 是否出现高能词：是，\`${hookLine}\`
- 是否出现项目名或 star 数：是，\`${repo.name}\` / \`${starLabel}\`
- 是否说清核心问题：是，\`${solvedProblem}\`
`;

  const publishCopy = `# 小红书发布文案

## 标题备选

${publishTitles.slice(0, cfg.publishing?.titleCount || 3).map((item, index) => `${index + 1}. ${item}`).join("\n")}

## 内容简介

${publishDescription}

## 发布前检查

- 标题和简介只使用已复核事实，不夸大效果。
- 发布前再次确认 stars、release、license、issues 和 README 安装方式。
- 如果正式视频口播有改动，发布简介必须同步更新。
`;

  const episodeYaml = `title: "${escapeYaml(title)}"
series: "open-source-review"
episode_id: "${slug}"
audience: "${escapeYaml(cfg.audience)}"
duration_target: "${cfg.video.durationRangeSeconds[0]}-${cfg.video.durationRangeSeconds[1]}s"
status: "待人审"
voice:
  provider: "${cfg.voice.provider}"
  voice: "${cfg.voice.voice}"
  label: "${cfg.voice.label}"
  rate: "natural"
  note: "${escapeYaml(cfg.voice.note)}"
video:
  platform: "${cfg.video.platform}"
  width: ${cfg.video.width}
  height: ${cfg.video.height}
  mode: "亮色实录工具安利风：真实界面 + 鼠标点击 + 事实标签 + 避坑卡 + 结论卡"
outputs:
  render: "dist/open-source-review/${escapeYaml(repo.name)}/视频/${cfg.voice.label}.mp4"
publishing:
  platform: "${cfg.publishing?.platform || cfg.video.platform}"
  copy: "series/open-source-review/research/${today}/小红书发布文案.md"
sources:
  - "${repo.url}"
${repo.readme?.url ? `  - "${repo.readme.url}"\n` : ""}${repo.latestRelease?.url ? `  - "${repo.latestRelease.url}"\n` : ""}notes: "易变事实需发布前重新联网确认；正式交付前按 AGENTS.md 归档旧版 dist。"
`;

  await writeFile(path.join(outDir, "research.md"), research, "utf8");
  await writeFile(path.join(outDir, "script.md"), script, "utf8");
  await writeFile(path.join(outDir, "storyboard.md"), storyboard, "utf8");
  await writeFile(path.join(outDir, "小红书发布文案.md"), publishCopy, "utf8");
  await writeFile(path.join(outDir, "episode.yaml"), episodeYaml, "utf8");
}

async function writeDailyHtmlReport({ status, error } = {}) {
  await mkdir(outDir, { recursive: true });
  const [candidateDoc, scoresDoc, selectedDoc] = await Promise.all([
    readJsonIfExists("candidates.json"),
    readJsonIfExists("scores.json"),
    readJsonIfExists("selected.json")
  ]);
  const hasDraftFiles = await hasAllFiles(["research.md", "script.md", "storyboard.md", "episode.yaml"]);
  const steps = [
    buildStep("candidates", "抓候选", "candidates.json", candidateDoc, stageRequests("candidates")),
    buildStep("score", "评分排序", "scores.json", scoresDoc, stageRequests("score")),
    buildStep("draft", "生成草稿", "research.md / script.md / storyboard.md / episode.yaml", hasDraftFiles ? selectedDoc || { ok: true } : null, stageRequests("draft"))
  ];
  const candidates = candidateDoc?.candidates || [];
  const failedCandidates = candidates.filter((item) => item.error);
  const top = scoresDoc?.top || [];
  const selected = selectedDoc?.selected;
  const failedStep = steps.find((item) => item.status === "failed");
  const headline = status === "success"
    ? selected ? `今日选题：${selected.fullName}` : "本阶段已完成"
    : "自动化中断，需要处理";
  const nextActions = buildNextActions({ status, error, candidateDoc, scoresDoc, selectedDoc, hasDraftFiles });
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>AI 开源日更报告 - ${escapeHtml(today)}</title>
  <style>
    :root {
      color-scheme: light;
      --ink: #18212f;
      --muted: #667085;
      --line: #d9e2ef;
      --bg: #f6f8fb;
      --panel: #ffffff;
      --ok: #16835f;
      --warn: #b26a00;
      --bad: #c24132;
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
    main { max-width: 1180px; margin: 0 auto; padding: 28px 20px 40px; }
    header {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 20px;
      align-items: start;
      margin-bottom: 22px;
    }
    h1 { margin: 0 0 8px; font-size: clamp(28px, 4vw, 46px); line-height: 1.08; letter-spacing: 0; }
    h2 { margin: 0 0 14px; font-size: 20px; }
    h3 { margin: 0 0 8px; font-size: 16px; }
    p { margin: 0; }
    .sub { color: var(--muted); max-width: 740px; }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 32px;
      padding: 6px 11px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--panel);
      color: var(--muted);
      font-size: 13px;
      white-space: nowrap;
    }
    .pill.ok { color: var(--ok); border-color: #a7f3d0; background: #ecfdf5; }
    .pill.bad { color: var(--bad); border-color: #fecaca; background: #fef2f2; }
    .grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 16px; }
    section, .metric, .item {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      box-shadow: 0 10px 24px rgba(16, 24, 40, 0.04);
    }
    section { padding: 18px; }
    .span-8 { grid-column: span 8; }
    .span-4 { grid-column: span 4; }
    .span-12 { grid-column: span 12; }
    .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 18px 0; }
    .metric { padding: 14px; }
    .metric .label { color: var(--muted); font-size: 13px; }
    .metric .value { display: block; margin-top: 4px; font-size: 26px; font-weight: 760; }
    .flow { width: 100%; height: auto; display: block; }
    .list { display: grid; gap: 10px; }
    .item { padding: 13px; }
    .row { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
    .score { font-size: 22px; font-weight: 760; color: var(--blue); }
    .muted { color: var(--muted); font-size: 13px; }
    .reason { margin-top: 8px; color: #344054; font-size: 14px; }
    .error {
      border-left: 4px solid var(--bad);
      background: #fff7f6;
    }
    ol { margin: 0; padding-left: 22px; }
    li + li { margin-top: 7px; }
    code { background: #eef2f7; padding: 1px 5px; border-radius: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    a { color: var(--blue); text-decoration: none; }
    a:hover { text-decoration: underline; }
    @media (max-width: 860px) {
      header { grid-template-columns: 1fr; }
      .span-8, .span-4 { grid-column: span 12; }
      .metrics { grid-template-columns: repeat(2, 1fr); }
    }
    @media (max-width: 560px) {
      main { padding: 20px 14px 32px; }
      .metrics { grid-template-columns: 1fr; }
      .row { display: block; }
      .score { margin-top: 4px; }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>${escapeHtml(headline)}</h1>
        <p class="sub">日期 ${escapeHtml(today)}，阶段 <code>${escapeHtml(stage)}</code>。这页给人看：先看状态流，再看选题和下一步；详细材料仍保留在 Markdown / JSON 里给 AI 和脚本使用。</p>
      </div>
      <span class="pill ${status === "success" ? "ok" : "bad"}">${status === "success" ? "已完成" : "需要处理"}</span>
    </header>

    <div class="metrics">
      <div class="metric"><span class="label">候选数</span><span class="value">${candidates.length}</span></div>
      <div class="metric"><span class="label">抓取失败</span><span class="value">${failedCandidates.length}</span></div>
      <div class="metric"><span class="label">Top 分数</span><span class="value">${top[0]?.totalScore ?? "-"}</span></div>
      <div class="metric"><span class="label">待人审项目</span><span class="value">${selected ? "1" : "0"}</span></div>
    </div>

    <div class="grid">
      <section class="span-8">
        <h2>流水线状态</h2>
        ${renderFlowSvg(steps)}
      </section>

      <section class="span-4 ${status === "success" ? "" : "error"}">
        <h2>${status === "success" ? "下一步" : "失败诊断"}</h2>
        ${error ? `<p class="reason"><strong>${escapeHtml(error.message)}</strong></p>` : ""}
        <ol>${nextActions.map((item) => `<li>${item}</li>`).join("")}</ol>
      </section>

      <section class="span-8">
        <h2>Top 3 候选</h2>
        <div class="list">
          ${top.length ? top.map(renderTopItem).join("") : `<p class="muted">暂无评分结果。若这里为空，通常是 <code>candidates.json</code> 尚未生成或评分阶段未运行。</p>`}
        </div>
      </section>

      <section class="span-4">
        <h2>当前选题</h2>
        ${selected ? renderSelected(selected) : `<p class="muted">还没有进入草稿阶段，或没有总分大于 0 的候选项目。</p>`}
      </section>

      <section class="span-12">
        <h2>给 AI / 给用户的文件分工</h2>
        <div class="list">
          <div class="item"><strong>给 AI 和脚本：</strong><code>candidates.json</code>、<code>scores.json</code>、<code>selected.json</code>、<code>research.md</code>、<code>script.md</code>、<code>storyboard.md</code>。</div>
          <div class="item"><strong>给用户：</strong><code>report.html</code> 用状态流、Top 对比和行动清单表达关系，不要求用户通读长 Markdown。</div>
        </div>
      </section>
    </div>
  </main>
</body>
</html>
`;
  await writeFile(path.join(outDir, "report.html"), html, "utf8");
}

function buildStep(key, label, fileLabel, doc, requested) {
  if (doc) return { key, label, fileLabel, status: "done" };
  return { key, label, fileLabel, status: requested ? "failed" : "idle" };
}

function stageRequests(name) {
  return stage === "all" || stage === name;
}

async function hasAllFiles(names) {
  const checks = await Promise.all(names.map((name) => readTextIfExists(name)));
  return checks.every(Boolean);
}

async function readJsonIfExists(name) {
  try {
    return JSON.parse(await readFile(path.join(outDir, name), "utf8"));
  } catch {
    return null;
  }
}

async function readTextIfExists(name) {
  try {
    return await readFile(path.join(outDir, name), "utf8");
  } catch {
    return "";
  }
}

function buildNextActions({ status, error, candidateDoc, scoresDoc, selectedDoc, hasDraftFiles }) {
  if (status === "success") {
    if (selectedDoc?.selected && hasDraftFiles) {
      return [
        "人工打开 <code>research.md</code> 核对 README、release、license、issue 等易变事实。",
        "修改 <code>script.md</code> 到自然口播，再进入正式 episode、音频和视频制作。",
        "正式交付前按 AGENTS.md 归档旧版 dist，并生成小红书发布文案。"
      ];
    }
    if (scoresDoc) return ["查看 Top 3，确认是否运行 <code>npm run research:open-source:draft</code> 生成草稿。"];
    if (candidateDoc) return ["候选已生成，继续运行 <code>npm run research:open-source:score</code>。"];
    return ["本阶段完成，但没有发现后续产物；请检查运行参数。"];
  }
  const message = error?.message || "";
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN|fetch failed/i.test(message)) {
    return [
      "这是网络/DNS 类错误，先重跑 <code>npm run research:open-source:candidates</code>。",
      "如果仍失败，确认 <code>gh auth status</code> 正常；脚本会自动尝试 <code>gh api</code> fallback。",
      "避免后续连锁失败，可直接运行完整命令 <code>npm run research:open-source</code>。"
    ];
  }
  if (/candidates\.json/i.test(message)) return ["缺少候选池，先运行 <code>npm run research:open-source:candidates</code>。"];
  if (/scores\.json/i.test(message)) return ["缺少评分结果，先运行 <code>npm run research:open-source:score</code>。"];
  return ["查看终端错误信息和本页状态流，优先修复最左侧失败步骤。"];
}

function renderFlowSvg(steps) {
  const colors = {
    done: { fill: "#ecfdf5", stroke: "#16835f", text: "#106247", label: "完成" },
    failed: { fill: "#fef2f2", stroke: "#c24132", text: "#9f2f24", label: "失败/缺失" },
    idle: { fill: "#f8fafc", stroke: "#94a3b8", text: "#475569", label: "未运行" }
  };
  const nodes = steps.map((step, index) => {
    const x = 38 + index * 250;
    const c = colors[step.status];
    return `<g>
      <rect x="${x}" y="24" width="190" height="104" rx="8" fill="${c.fill}" stroke="${c.stroke}" stroke-width="2"/>
      <text x="${x + 18}" y="58" fill="${c.text}" font-size="18" font-weight="700">${escapeHtml(step.label)}</text>
      <text x="${x + 18}" y="86" fill="#475569" font-size="13">${escapeHtml(step.fileLabel)}</text>
      <text x="${x + 18}" y="110" fill="${c.text}" font-size="13" font-weight="700">${c.label}</text>
    </g>`;
  }).join("");
  const arrows = steps.slice(0, -1).map((_, index) => {
    const x = 238 + index * 250;
    return `<path d="M${x} 76 L${x + 52} 76" stroke="#64748b" stroke-width="2" marker-end="url(#arrow)"/>`;
  }).join("");
  return `<svg class="flow" viewBox="0 0 740 154" role="img" aria-label="抓候选到评分排序再到草稿生成的流水线状态图">
    <defs>
      <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
        <path d="M0,0 L0,6 L7,3 z" fill="#64748b"/>
      </marker>
    </defs>
    ${arrows}
    ${nodes}
  </svg>`;
}

function renderTopItem(item, index) {
  const url = item.url || `https://github.com/${item.fullName}`;
  return `<div class="item">
    <div class="row">
      <h3>${index + 1}. <a href="${escapeHtml(url)}">${escapeHtml(item.fullName)}</a></h3>
      <span class="score">${item.totalScore}/100</span>
    </div>
    <p class="muted">${escapeHtml(item.language || "技术栈待确认")} · ${escapeHtml(item.license || "license 待确认")} · ${escapeHtml(String(item.stars ?? "-"))} stars</p>
    <p class="reason">${escapeHtml(item.rejectReason || "等待人审。")}</p>
  </div>`;
}

function renderSelected(selected) {
  return `<div class="list">
    <div class="item">
      <h3><a href="${escapeHtml(selected.url || `https://github.com/${selected.fullName}`)}">${escapeHtml(selected.fullName)}</a></h3>
      <p class="reason">${escapeHtml(makeOneLineValue(selected))}</p>
      <p class="muted">${escapeHtml(selected.language || "技术栈待确认")} · ${escapeHtml(selected.license || "license 待确认")} · ${escapeHtml(String(selected.stars ?? "-"))} stars</p>
    </div>
  </div>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--watchlist-only") result.watchlistOnly = true;
    else if (arg.startsWith("--")) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      result[key] = argv[index + 1];
      index += 1;
    }
  }
  return result;
}

function searchableText(repo) {
  return [
    repo.fullName,
    repo.description,
    repo.homepage,
    repo.language,
    ...(repo.topics || []),
    repo.readme?.summary,
    repo.readme?.text
  ].filter(Boolean).join("\n").toLowerCase();
}

function keywordHits(text, keywords) {
  const lower = text.toLowerCase();
  return [...new Set((keywords || []).filter((keyword) => lower.includes(keyword.toLowerCase())))];
}

function summarizeReadme(text) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\[[^\]]+\]\([^)]+\)/g, (match) => match.replace(/\]\([^)]+\)/, ""))
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/[#>*_`|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 360);
}

function extractPackageHints(text) {
  const patterns = [
    /\bnpm\s+(?:install|i)\s+(?:-g\s+)?[^\n`]+/gi,
    /\bpnpm\s+(?:add|install)\s+(?:-g\s+)?[^\n`]+/gi,
    /\byarn\s+(?:add|global add)\s+[^\n`]+/gi,
    /\bpipx?\s+install\s+[^\n`]+/gi,
    /\bcargo\s+install\s+[^\n`]+/gi,
    /\bbrew\s+(?:install|tap)\s+[^\n`]+/gi,
    /\bdocker\s+run\s+[^\n`]+/gi
  ];
  const hints = [];
  for (const pattern of patterns) {
    const matches = text.match(pattern) || [];
    for (const match of matches) {
      hints.push(match.replace(/\s+/g, " ").trim().slice(0, 120));
    }
  }
  return [...new Set(hints)].slice(0, 6);
}

function normalizeLicense(spdxId) {
  if (!spdxId || spdxId === "NOASSERTION") return null;
  return spdxId;
}

function buildSourceLinks(repo, readme, release) {
  return [
    repo.html_url,
    readme?.html_url || readme?.url,
    release?.html_url || release?.url
  ].filter(Boolean);
}

function makeOneLineValue(repo) {
  if (/codex/i.test(repo.fullName) && /plus/i.test(repo.fullName)) {
    return "给 Codex App 补上更顺手的外部增强能力。";
  }
  if (/cc-switch/i.test(repo.fullName)) {
    return "把 Claude Code、Codex、Gemini CLI 等 AI 编程工具的配置集中管理。";
  }
  if (repo.description) return truncateText(repo.description.replace(/\s+/g, " "), 150);
  return "一个和 AI 开发工作流有关的开源工具。";
}

function inferSolvedProblem(repo) {
  const haystack = [
    repo.fullName,
    repo.description,
    repo.readme?.summary,
    ...(repo.topics || [])
  ].join(" ").toLowerCase();

  if (/memory|context|session|recall|remember/.test(haystack)) {
    return "让 AI 工具少重复读项目、少丢上下文，长会话和跨工具协作更稳。";
  }
  if (/mcp|provider|switch|config|manage|desktop/.test(haystack)) {
    return "把分散的 AI 工具配置、模型切换或 MCP 管理入口收拢起来。";
  }
  if (/terminal|cli|coding|agent|code/.test(haystack)) {
    return "把 AI 编程能力放进终端工作流，减少在 IDE、网页和命令行之间来回切换。";
  }
  if (/install|setup|deploy|docker|local/.test(haystack)) {
    return "降低安装、部署和本地运行门槛，让工具从 README 更快跑到电脑上。";
  }
  return "解决一个 AI 开发工具链里的具体效率问题，发布前需要人审把痛点再压成一句话。";
}

function truncateText(value, maxLength) {
  if (value.length <= maxLength) return value;
  const slice = value.slice(0, maxLength - 3);
  const lastSpace = slice.lastIndexOf(" ");
  const cleanSlice = lastSpace > 40 ? slice.slice(0, lastSpace) : slice;
  return `${cleanSlice.trim()}...`;
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "open-source-tool";
}

function escapeYaml(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function formatDate(date) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: config?.timezone || "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  return formatter.format(date);
}

function shiftDate(dateText, days) {
  const date = new Date(`${dateText}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function daysSince(value) {
  const then = new Date(value);
  if (Number.isNaN(then.getTime())) return 9999;
  return Math.max(0, Math.floor((Date.now() - then.getTime()) / 86400000));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

async function writeJson(name, data) {
  await writeFile(path.join(outDir, name), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

async function readJson(name) {
  return JSON.parse(await readFile(path.join(outDir, name), "utf8"));
}
