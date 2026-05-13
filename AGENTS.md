# HyperFrames 视频合成项目

## 项目结构

```
ai-video-hyperframes/
├── series/                    # 源码（代码文件）
│   ├── math-3min/            # series 名称（英文）
│   │   └── 圆柱的体积/        # episode 名称（中文）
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
│   │   │   ├── 晓云-edge-tts.mp3
│   │   │   └── alloy-api.mp3
│   │   └── 视频/
│   │       ├── 晓云-edge-tts.mp4
│   │       ├── 晓云-edge-tts-无声音.mp4
│   │       ├── alloy-api.mp4
│   │       └── alloy-api-无声音.mp4
│   │
│   └── 优秀开源项目解说/codex-plus-plus/
│
├── templates/                 # 模板
└── shared/                    # 共享资源
```

## 命令

```bash
# 预览
npx hyperframes@0.6.2 preview series/math-3min/圆柱的体积/

# 检查
npx hyperframes@0.6.2 lint series/math-3min/圆柱的体积/
npx hyperframes@0.6.2 validate series/math-3min/圆柱的体积/
npx hyperframes@0.6.2 inspect series/math-3min/圆柱的体积/

# 渲染
npx hyperframes@0.6.2 render series/math-3min/圆柱的体积/ -o dist/math-3min/圆柱的体积/视频/晓云-edge-tts.mp4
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

## 音频生成（必选）

每次生成视频前必须询问用户选择音频模式，可多选：

**方式1 - 本地 edge-tts**
使用系统已安装的 edge-tts，音色选晓云中文。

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

## 交付文件命名

| 类型 | 命名规则 | 示例 |
|------|---------|------|
| 音频 | `<音色>-<方式>.mp3` | `晓云-edge-tts.mp3` |
| 视频 | `<音色>-<方式>.mp4` | `晓云-edge-tts.mp4` |
| 无声视频 | `<音色>-<方式>-无声音.mp4` | `晓云-edge-tts-无声音.mp4` |
| 口播稿 | `口播稿.md` | - |
| 预览页 | `预览.html` | - |

非法字符（`/ \ : * ? " < > |`）替换为 `-`。
