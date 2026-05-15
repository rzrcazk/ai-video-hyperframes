# HyperFrames AI 视频生产项目指南

本项目是一个基于 **HyperFrames (v0.6.2)** 的 AI 视频自动化生产流水线。它利用 Web 技术（HTML, CSS, JS）定义视频分镜，并最终渲染为高质量的 MP4 文件。

## 项目结构

- `series/`: **源码目录**。按系列和剧集 ID 组织（英文命名）。
  - `series/<series-id>/episodes/<episode-id>/`: 生产单元。包含 `index.html`, `meta.json`, `episode.yaml`, `composition.html`, `script.md`, `storyboard.md`, `audio/` 和 `assets/`。
- `dist/`: **交付物目录**。按系列和剧集名称组织（中文命名）。
  - `dist/<series-id>/<episode-name>/`: 包含 `口播稿.md`, `预览.html`, `音频/` 和 `视频/`。
  - `dist/bak/`: 历史版本归档。**严禁直接覆盖；必须先归档再生成新版。**
- `shared/`: 共享资源、样式和工作流。
- `templates/`: 新系列和剧集的脚手架模板。
- `scripts/`: 用于自动化研究和内容生成的脚本。

## 核心技术：HyperFrames

- **确定性 (Determinism)**：逻辑必须是确定性的。严禁在 composition 中使用 `Math.random()`, `Date.now()` 或网络请求。
- **元素属性**：所有计时元素必须包含 `class="clip"`, `data-start`, `data-duration` 和 `data-track-index`。
- **GSAP**：Timeline 必须设置为 `paused: true` 并注册到 `window.__timelines`。
- **Agent 技能**：在修改 composition 之前，务必激活相关技能（如 `/hyperframes`, `/gsap`, `/tailwind` 等）。

## 核心工作流

### 1. 研究与脚手架
- 对于 `open-source-review` 系列，使用 `scripts/open-source-daily.mjs` 进行自动化调研。
- 创建新剧集时，从 `templates/episode/` 复制并替换占位符。

### 2. 音频生成（强制）
渲染前必须生成并校验音频，支持三种模式：
1. **本地 edge-tts**：`open-source-review` 的默认选择（晓云-中文）。
2. **API 调用**：通过本地 OpenAI 兼容服务。
3. **外部生成**：用户提供片段后由 AI 进行拼接。
- **校验**：必须使用 `ffprobe` 获取精确时长，并回填至 `episode.yaml` 和 `index.html`。**严禁通过拉伸或补静音来凑时长。**

### 3. 校验与检查 (Linting)
在认为任务完成前，必须在**剧集目录**下运行以下命令：
```bash
npx hyperframes@0.6.2 lint .
npx hyperframes@0.6.2 validate .
npx hyperframes@0.6.2 inspect .
```

### 4. 渲染与交付
- **渲染命令**：`npx hyperframes@0.6.2 render <dir> -o <output_path>`。
- **命名规范**：严格执行 `<项目前缀>-<音色>-<方式>-<版本号>.mp4`。
- **归档规则**：若交付目录已存在文件，先移动至 `dist/bak/<series>/<episode>/<时间戳>/`。

## 视觉治理规范
- 每个系列都有独立的 `DESIGN.md`。必须遵守系列边界（例如 `math-3min` 的课堂风格 vs `open-source-review` 的开发者风格）。
- 根目录的 `DESIGN.md` 仅定义选择规则，不直接干预具体剧集的视觉。

## AI 交互原则
- **调研优先**：对于开源评测系列，先生成 `research.md` 和 `storyboard.md`，经确认后再编写代码。
- **人机协作**：调研报告应生成为 `report.html`，通过浏览器链接提供给用户审阅。
- **安全第一**：严禁复制外部代码、密钥或环境变量。参考 `shared/workflows/hyperframes-fix-takeaways.md` 中的原则。
