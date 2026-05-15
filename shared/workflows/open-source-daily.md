# AI 开源项目日更流水线

这个流程用于 `series/open-source-review/`：每天发现 AI 开发工具相关开源项目，生成候选、评分、选题研究、口播稿和 HyperFrames 分镜草案。默认不自动出片，必须人审后再进入正式 episode、音频和渲染。

## 命令

```bash
# 完整流程：抓取候选、评分、生成草稿
npm run research:open-source

# 只跑 watchlist，用于验证 Codex++ / cc-switch 等固定样例
npm run research:open-source:watchlist

# 生成周复盘
npm run research:open-source:weekly

# 分阶段运行
npm run research:open-source:candidates
npm run research:open-source:score
npm run research:open-source:draft
```

输出目录：

```text
series/open-source-review/research/YYYY-MM-DD/
├── candidates.json
├── scores.json
├── selected.json
├── research.md
├── script.md
├── storyboard.md
├── episode.yaml
└── report.html
```

## 报告格式准则

- 给 AI、脚本和版本审阅使用的材料继续保留 Markdown / JSON / YAML：它们省 token、方便 diff，也方便自动化读取。
- 给用户看的报告优先生成 HTML：不要把长 Markdown 原样套壳，而要用状态流、SVG 关系图、指标卡、Top 对比和下一步清单，让普通人不用通读长文也能快速判断发生了什么。
- 每日自动化报告使用 `report.html`：重点展示“抓候选 -> 评分 -> 草稿”的依赖关系、成功/失败状态、失败原因、Top 3 和人审下一步。
- 每周复盘同时输出 `.md` 和 `.html`：Markdown 作为归档和 AI 输入，HTML 作为用户查看入口。
- 如果报告对象是用户，优先回答“5 秒内能不能看懂当前结论、层次和下一步”；如果不能，就应补充图形化结构，而不是继续加长正文。

## 数据规则

- GitHub API 是主数据源；优先使用 `gh auth token` 或 `GITHUB_TOKEN`。
- 中文文章、社区讨论、小红书反馈只能作为视频角度参考，不能作为 star、release、license 等事实主证据。
- 发布前必须重新确认易变事实：stars、release、license、issues、更新时间。
- 无 release、无 license、README 过短不会被直接丢弃，但会在评分和风险清单里降权。
- 对 `hyperframes-fix` 这类外部视频工作流项目，只抽取思想，不复制文件；参考原则见 `shared/workflows/hyperframes-fix-takeaways.md`。

## 每日节奏

- 08:30：`--stage candidates`，生成候选池。
- 08:45：`--stage score`，生成 Top 3 和不选原因。
- 09:00：`--stage draft`，生成待人审的研究报告、口播稿、分镜和 `episode.yaml`。

如果用自动化任务执行，推荐直接跑完整命令 `npm run research:open-source`，避免多个定时任务之间因为网络或限流互相依赖失败。

## 每周复盘

- 每周日 21:00 运行 `npm run research:open-source:weekly`。
- 周报输出到 `series/open-source-review/research/weekly/<start>_to_<end>.md` 和同名 `.html`。
- 周报只自动汇总候选和被选项目；播放、完播、收藏、评论关键词需要人工从小红书后台填写。

## 人审后进入 HyperFrames

1. 从当天 `research.md` 核对事实和来源。
2. 修改 `script.md` 到自然口播长度，目标 60-90 秒；开头必须先讲“主要解决什么问题”，再讲项目名。
3. 用 `storyboard.md` 创建竖屏 1080x1920 episode，风格遵守 `series/open-source-review/DESIGN.md` 的亮色实录工具安利风。
4. 参考 `shared/workflows/hyperframes-fix-takeaways.md` 做复合短视频结构：真实截图/录屏式界面、资料卡、终端、设置页、对比表、避坑卡和结论卡混合使用。
5. 生成音频默认使用本地 `edge-tts`、晓云中文、自然语速；除非用户本次明确要求其它音频方式、音色或语速，否则不再重复询问音频模式。
6. 生成正式交付物时，同步产出适合小红书发布的标题和内容简介：标题给 1-3 个备选，内容简介说明核心痛点、适合人群、上手方式，并可带 3-5 个话题标签；文案必须基于已复核事实，不夸大效果。
7. 正式出片前执行 HyperFrames 检查：

```bash
npx hyperframes@0.6.2 lint series/open-source-review/episodes/<episode-id>/
npx hyperframes@0.6.2 validate series/open-source-review/episodes/<episode-id>/
npx hyperframes@0.6.2 inspect series/open-source-review/episodes/<episode-id>/
```

8. 渲染后用 `ffprobe` 检查音频、有声视频、无声视频时长。
9. 重生成 `dist/open-source-review/<episode>/` 前必须按 `AGENTS.md` 归档旧交付物。

## 风格检查

- 开头 3 秒必须同时出现高能钩子、项目名或 star 数、核心痛点之一。
- 画面应以真实界面为主：GitHub、README、官网、终端、设置页、下载页或运行结果；模拟 UI 只作为补位。
- 每个实操场景必须有明确鼠标意图：点击、停顿、拖选、划选、红框、箭头或局部放大。
- 浅色页面要占主要比例，终端或深色 IDE 需要配合亮色标注，避免回到全暗色卡片风。
- 字幕必须位于安全区，不能遮挡按钮、终端输出、红框、放大区和关键代码行。
- 事实标签至少检查 stars、license、release、issue、访问日期；发布前重新联网确认。
