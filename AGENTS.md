# HyperFrames 视频合成项目

## 项目结构

```
ai-video-hyperframes/
├── series/                    # 源码（代码文件）
│   ├── math-3min/            # series 名称（英文）
│   │   └── episodes/
│   │       └── 圆柱的体积/    # episode 名称（中文）
│   │       ├── index.html
│   │       ├── episode.yaml
│   │       ├── script.md
│   │       ├── compositions/
│   │       │   └── composition.html
│   │       ├── audio/        # 原始素材
│   │       ├── assets/
│   │       └── preview.html
│   │
│   └── 优秀开源项目解说/      # 另一个 series
│       └── codex-plus-plus/
│
├── dist/                       # 交付物（用户文件，中文命名）
│   ├── math-3min/圆柱的体积/
│   │   ├── 口播稿.md
│   │   ├── 预览.html
│   │   ├── 音频/
│   │   │   ├── 圆柱的体积-晓云-edge-tts-1.mp3
│   │   │   └── 圆柱的体积-alloy-api-1.mp3
│   │   └── 视频/
│   │       ├── 圆柱的体积-晓云-edge-tts-1.mp4
│   │       ├── 圆柱的体积-晓云-edge-tts-1-无声音.mp4
│   │       ├── 圆柱的体积-alloy-api-1.mp4
│   │       └── 圆柱的体积-alloy-api-1-无声音.mp4
│   │
│   └── 优秀开源项目解说/codex-plus-plus/
│
├── templates/                 # 模板
└── shared/                    # 共享资源
```

## 命令

```bash
# 预览
npx hyperframes@0.6.2 preview series/math-3min/episodes/圆柱的体积/

# 检查
npx hyperframes@0.6.2 lint series/math-3min/episodes/圆柱的体积/
npx hyperframes@0.6.2 validate series/math-3min/episodes/圆柱的体积/
npx hyperframes@0.6.2 inspect series/math-3min/episodes/圆柱的体积/

# 渲染
npx hyperframes@0.6.2 render series/math-3min/episodes/圆柱的体积/ -o dist/math-3min/圆柱的体积/视频/圆柱的体积-晓云-edge-tts-1.mp4
```

## 规范

**代码文件（series/）**：英文命名
- `index.html`、`episode.yaml`、`composition.html`、`script.md`

**用户文件（dist/）**：中文命名
- 口播稿、视频、音频全部中文命名

**元素属性**：
- 必须：`data-start`、`data-duration`、`data-track-index`、`class="clip"`

**GSAP**：
- timeline 必须 `paused: true`，注册到 `window.__timelines`

**确定性**：禁止 `Date.now()`、`Math.random()`、网络请求

## 时长控制原则

**禁止用音频变速、拉伸、补静音来伪装目标时长。**

- 目标时长必须主要通过口播稿字数、讲解密度、分镜数量和画面节奏控制。
- 如果目标是“3分钟左右”，应先写出接近 3 分钟的内容，再生成自然语音并实测音频时长。
- 生成音频后必须用真实音频时长回填 `episode.yaml`、`index.html`、composition clip、字幕/分镜时间线。
- 如果实测时长与目标偏差超过 10%，必须优先修改口播稿和分镜；不能把 2 分钟内容强行拉伸成 3 分钟。
- 用户明确表示可接受较短版本时，保留自然音频和对应视频时长，不做伪装式拉长。
- 仅允许为听感做小幅语速调整，且必须在交付说明里标明；不得把语速调整作为达成目标时长的主要手段。
- 需要固定卡点时长（如广告位、统一片头片尾、平台硬性限制）必须先说明取舍并征得用户确认。

## 重新生成交付物处理

适用于所有 series 和 episode，不只适用于某一个视频。

**重生成前必须先处理 `dist/<series>/<episode>/` 里的旧交付物，禁止让旧版和新版混在当前正式目录。**

1. 先检查 `dist/<series>/<episode>/` 是否已有交付物，例如：
   - `口播稿.md`
   - `预览.html`
   - `音频/`
   - `视频/`
2. 如果已有交付物，必须逐个归档到：
   `dist/bak/<series>/<episode>/<YYYYMMDD-HHMMSS>/`
3. 归档时保留原目录结构和文件名，例如：
   - `dist/<series>/<episode>/口播稿.md` -> `dist/bak/<series>/<episode>/<YYYYMMDD-HHMMSS>/口播稿.md`
   - `dist/<series>/<episode>/音频/xxx.mp3` -> `dist/bak/<series>/<episode>/<YYYYMMDD-HHMMSS>/音频/xxx.mp3`
   - `dist/<series>/<episode>/视频/xxx.mp4` -> `dist/bak/<series>/<episode>/<YYYYMMDD-HHMMSS>/视频/xxx.mp4`
4. 归档目录内必须增加 `归档说明.md`，记录：
   - 归档时间
   - 原始路径
   - 文件类型（文稿、预览、音频、有声视频、无声视频等）
   - 音频方式和音色（如果能从文件名或配置判断）
   - 实测时长（音频和视频必须用 `ffprobe` 检查）
   - 是否为变速、拉伸、补静音或实验版；不确定时写“未确认”
5. 新版正式交付物仍输出到标准路径：
   - `dist/<series>/<episode>/口播稿.md`
   - `dist/<series>/<episode>/预览.html`
   - `dist/<series>/<episode>/音频/<项目前缀>-<音色>-<方式>-<版本号>.mp3`
   - `dist/<series>/<episode>/视频/<项目前缀>-<音色>-<方式>-<版本号>.mp4`
   - `dist/<series>/<episode>/视频/<项目前缀>-<音色>-<方式>-<版本号>-无声音.mp4`

**禁止事项**：
- 不得直接覆盖旧版到无法追溯。
- 不得把旧版视频、旧版音频、旧版文稿留在当前正式目录里混用。
- 不得使用 `rm -rf`、`find ... -delete` 或循环脚本批量删除。
- 即使用户明确要求覆盖旧版，也必须先归档，再生成新版，保证可回滚。
- 确需清理文件时，只能一次处理一个明确路径，并优先归档而不是删除。

**重生成后必须检查**：
- `find dist/<series>/<episode>` 确认当前正式目录只包含新版交付物。
- `find dist/bak/<series>/<episode>` 确认旧版能在归档目录追溯。
- `ffprobe` 校验新版音频、有声视频、无声视频时长。
- 确认新版 `口播稿.md` 与源码 `script.md` 内容一致。

## 音频生成（必选）

默认每次生成视频前必须询问用户选择音频模式，可多选。

**例外：`series/open-source-review/` AI 开源项目日更视频**

后续默认使用：
- 方式：本地 `edge-tts`
- 音色：晓云中文
- 语速：自然语速

除非用户在本次任务中明确要求其它音频方式、其它音色、API 调用、外部生成或语速调整，否则不再重复询问音频模式。

**方式1 - 本地 edge-tts**
使用系统已安装的 edge-tts，音色选晓云中文。
默认使用自然语速。只有用户明确要求更快/更慢，或试听后确认为听感优化时，才允许设置 `--rate`，并在交付说明中记录具体参数。

**方式2 - API 调用**
```bash
curl -X POST http://127.0.0.1:38000/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"model":"tts-1","input":"文本","voice":"alloy","response_format":"mp3"}' \
  --output audio.mp3
```

**方式3 - 用户外部生成**
1. 我把口播稿按 220字内 拆分，每段语义完整不断词
2. 用户去外部生成多个 mp3 文件
3. 用户把 mp3 文件给我，我拼接后使用

## 小红书发布文案（开源日更必选）

适用于 `series/open-source-review/` AI 开源项目日更视频。

每次生成正式视频交付物时，必须同时给出适合小红书发布的：
- 标题：1-3 个备选，优先包含项目名、核心痛点或可验证事实；不要夸大，不写无法证明的收益。
- 内容简介：1 段正文，说明它解决什么问题、适合谁、怎么开始试；可以包含 3-5 个话题标签。

标题和内容简介必须基于已联网复核的事实、README、release、license、安装要求和口播内容生成。不得把社区传闻、未验证 star 数、未确认效果写成事实。

## 交付文件命名

| 类型 | 命名规则 | 示例 |
|------|---------|------|
| 音频 | `<项目前缀>-<音色>-<方式>-<版本号>.mp3` | `DeepSeek-Reasonix-晓云-edge-tts-1.mp3` |
| 视频 | `<项目前缀>-<音色>-<方式>-<版本号>.mp4` | `DeepSeek-Reasonix-晓云-edge-tts-1.mp4` |
| 无声视频 | `<项目前缀>-<音色>-<方式>-<版本号>-无声音.mp4` | `DeepSeek-Reasonix-晓云-edge-tts-1-无声音.mp4` |
| 口播稿 | `口播稿.md` | - |
| 预览页 | `预览.html` | - |

非法字符（`/ \ : * ? " < > |`）替换为 `-`。
`<项目前缀>` 优先使用 episode 目录名、项目名或用户可识别的中文/英文标题，必须足以在多个视频文件放在同一目录时区分内容。
`<版本号>` 使用递增数字，从 `1` 开始。每次重新生成正式音频或视频时必须使用新的版本号（例如 `-1`、`-2`、`-3`），即使旧版已归档，也不得复用旧文件名，避免浏览器、播放器或平台缓存误打开旧内容。
