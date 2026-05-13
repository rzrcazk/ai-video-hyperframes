# HyperFrames Composition Project

## Skills — USE THESE FIRST

**Always invoke the relevant skill before writing or modifying compositions.** Skills encode framework-specific patterns (e.g., `window.__timelines` registration, `data-*` attribute semantics, shader-compatible CSS rules) that are NOT in generic web docs. Skipping them produces broken compositions.

| Skill                      | Command                   | When to use                                                                                       |
| -------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------- |
| **hyperframes**            | `/hyperframes`            | Creating or editing HTML compositions, captions, TTS, audio-reactive animation, marker highlights |
| **hyperframes-cli**        | `/hyperframes-cli`        | Dev-loop CLI: init, lint, inspect, preview, render, doctor                                        |
| **hyperframes-media**      | `/hyperframes-media`      | Asset preprocessing: tts (Kokoro), transcribe (Whisper), remove-background (u2net)                |
| **hyperframes-registry**   | `/hyperframes-registry`   | Installing blocks and components via `hyperframes add`                                            |
| **website-to-hyperframes** | `/website-to-hyperframes` | Capturing a URL and turning it into a video — full website-to-video pipeline                      |
| **tailwind**               | `/tailwind`               | Tailwind v4 browser-runtime styles for projects created with `hyperframes init --tailwind`        |
| **gsap**                   | `/gsap`                   | GSAP animations for HyperFrames — tweens, timelines, easing, performance                          |
| **animejs**                | `/animejs`                | Anime.js animations registered on `window.__hfAnime`                                              |
| **css-animations**         | `/css-animations`         | CSS keyframes that HyperFrames can pause and seek                                                 |
| **lottie**                 | `/lottie`                 | `lottie-web` and dotLottie players registered on `window.__hfLottie`                              |
| **three**                  | `/three`                  | Three.js scenes rendered from HyperFrames `hf-seek` events                                        |
| **waapi**                  | `/waapi`                  | Web Animations API motion driven through `document.getAnimations()`                               |

> **Skills not available?** Ask the user to run `npx hyperframes skills` and restart their
> agent session, or install manually: `npx skills add heygen-com/hyperframes`.

## Commands

每个 episode 有自己的 `index.html` 和 `meta.json`，所有命令都用 **episode 目录**作为入口，多会话并行渲染互不干扰。

```bash
# 以 series/math-3min/episodes/cylinder-volume 为例，替换为实际路径

# 预览（studio 编辑器）
npx hyperframes@0.6.2 preview series/math-3min/episodes/cylinder-volume/

# 检查（lint + validate + inspect）
npx hyperframes@0.6.2 lint series/math-3min/episodes/cylinder-volume/
npx hyperframes@0.6.2 validate series/math-3min/episodes/cylinder-volume/
npx hyperframes@0.6.2 inspect series/math-3min/episodes/cylinder-volume/

# 渲染到 MP4
npx hyperframes@0.6.2 render series/math-3min/episodes/cylinder-volume/ \
  -o renders/math-3min/cylinder-volume/final.mp4

# 发布
npx hyperframes@0.6.2 publish series/math-3min/episodes/cylinder-volume/
```

根目录 npm scripts（`npm run dev` 等）指向根 `index.html`，仅作参考用，**不用于正式渲染**。

```bash
npx hyperframes docs <topic> # 本地文档（无需网络）
```

## Documentation

**For quick reference**, use the local CLI docs command (no network required):

```bash
npx hyperframes docs <topic>
```

Topics: `data-attributes`, `gsap`, `compositions`, `rendering`, `examples`, `troubleshooting`

**For full documentation**, discover pages via the machine-readable index — do NOT guess URLs:

```
https://hyperframes.heygen.com/llms.txt
```

## Project Structure

```
series/<series-id>/episodes/<episode-id>/
  index.html        # episode 入口（渲染/预览/lint 的 DIR 参数指向这里）
  meta.json         # episode 元数据（id, name）
  composition.html  # 实际动画内容（<template> 包装格式）
  episode.yaml      # episode 配置
  audio/            # 配音文件
  assets/           # episode 专属素材
```

新建 episode 时从 `templates/episode/` 复制 `index.html`、`meta.json`、`episode.yaml`、`script.md`、`storyboard.md`，替换其中的 `EPISODE_ID` 占位符。

根目录 `index.html` / `meta.json` 仅作项目级参考，不参与日常渲染。

## Linting — ALWAYS RUN AFTER CHANGES

After creating or editing any `.html` composition, **always** run the full check before considering the task complete:

```bash
# 用 episode 目录（不是根目录）
npx hyperframes@0.6.2 lint <episode-dir>
npx hyperframes@0.6.2 validate <episode-dir>
npx hyperframes@0.6.2 inspect <episode-dir>
```

Fix all errors before presenting the result. Inspect warnings should be reviewed before rendering.

## Key Rules

1. Every timed element needs `data-start`, `data-duration`, and `data-track-index`
2. Elements with timing **MUST** have `class="clip"` — the framework uses this for visibility control
3. Timelines must be paused and registered on `window.__timelines`:
   ```js
   window.__timelines = window.__timelines || {};
   window.__timelines["composition-id"] = gsap.timeline({ paused: true });
   ```
4. Videos use `muted` with a separate `<audio>` element for the audio track
5. Sub-compositions use `data-composition-src="compositions/file.html"` to reference other HTML files
6. Only deterministic logic — no `Date.now()`, no `Math.random()`, no network fetches
