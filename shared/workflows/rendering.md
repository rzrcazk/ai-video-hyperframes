# Rendering Workflow

1. 在 `series/<series-id>/episodes/<episode-id>/` 内维护脚本、分镜、composition、音频和素材。
2. 根目录 `index.html` 指向当前要渲染的 episode。
3. 运行 `npm run check`。
4. 运行 `npm run render -- --output renders/<series-id>/<episode-id>/final.mp4`。
5. 更新或确认 episode 的 `preview.html` 指向最终视频。

不要让用户直接打开 `composition.html`；它可能是 HyperFrames template。用户预览统一打开 `preview.html` 或最终 MP4。
