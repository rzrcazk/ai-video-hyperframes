# ai-video-hyperframes

基于 HyperFrames 的 AI 视频生产项目。

## 项目结构

```
ai-video-hyperframes/
├── series/                    # 源码（代码文件，英文命名）
│   ├── math-3min/            # 栏目（英文）
│   │   └── 圆柱的体积/        # 单集（中文）
│   │       ├── index.html
│   │       ├── episode.yaml
│   │       ├── script.md
│   │       ├── compositions/
│   │       ├── audio/
│   │       ├── assets/
│   │       └── preview.html
│   │
│   └── 优秀开源项目解说/      # 更多栏目...
│
├── dist/                      # 交付物（用户文件，中文命名）
│   └── math-3min/圆柱的体积/
│       ├── 口播稿.md
│       ├── 预览.html
│       ├── 音频/              # 圆柱的体积-晓云-edge-tts-1.mp3 等
│       └── 视频/              # 圆柱的体积-晓云-edge-tts-1.mp4 等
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
npx hyperframes@0.6.2 render series/math-3min/圆柱的体积/ \
  -o dist/math-3min/圆柱的体积/视频/圆柱的体积-晓云-edge-tts-1.mp4
```

## 音频生成

支持 3 种方式（生成视频前选择，可多选）：

1. **本地 edge-tts**：晓云中文
2. **API 调用**：curl 到本地服务
3. **用户外部生成**：拆分口播稿 → 用户生成 mp3 → 拼接

## 交付文件命名

| 类型 | 命名规则 | 示例 |
|------|---------|------|
| 音频 | `<项目前缀>-<音色>-<方式>-<版本号>.mp3` | `DeepSeek-Reasonix-晓云-edge-tts-1.mp3` |
| 视频 | `<项目前缀>-<音色>-<方式>-<版本号>.mp4` | `DeepSeek-Reasonix-晓云-edge-tts-1.mp4` |
| 无声视频 | `<项目前缀>-<音色>-<方式>-<版本号>-无声音.mp4` | `DeepSeek-Reasonix-晓云-edge-tts-1-无声音.mp4` |
| 口播稿 | `口播稿.md` | - |
| 预览页 | `预览.html` | - |
