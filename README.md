# ai-video-hyperframes

基于 HyperFrames 的 AI 视频生产项目。

这个仓库用于生成多种中文视频内容，不只限于数学科普。当前支持的栏目结构包括：

- `series/math-3min/`：3分钟数学科普。
- `series/github-weekly/`：GitHub 每周榜。
- `series/ai-tools/`：Claude Code、Codex 等 AI 工具更新。
- `series/open-source-review/`：开源项目讲解。

## 项目结构

```text
series/
  <series-id>/
    SERIES.md
    assets/
    episodes/
      <episode-id>/
        episode.yaml
        script.md
        storyboard.md
        composition.html
        audio/
        assets/
        preview.html
        README.md
shared/
templates/
renders/
index.html
```

## 工作流

1. 在 `series/<series-id>/episodes/<episode-id>/` 内维护单集内容。
2. 根目录 `index.html` 指向当前要渲染的 episode。
3. 运行检查：

```bash
npm run check
```

4. 渲染到栏目/单集目录：

```bash
npm run render -- --output renders/<series-id>/<episode-id>/final.mp4
```

5. 用户预览打开该集的 `preview.html` 或最终 MP4，不直接打开 `composition.html`。

## 当前样例

- 栏目：`math-3min`
- 单集：`cylinder-volume`
- 预览：`series/math-3min/episodes/cylinder-volume/preview.html`
- 输出：`renders/math-3min/cylinder-volume/final.mp4`

## 重要约定

- 每个栏目有自己的 `SERIES.md`。
- 每个单集独立管理脚本、分镜、音频、素材和预览页。
- 需要实时信息的栏目，例如 GitHub 每周榜、AI 工具更新，生成前必须联网检索并记录来源。
- 不批量删除文件；需要清理时逐个明确路径处理。
