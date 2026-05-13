# 多系列视觉治理规范

本仓库包含多个视频系列。根目录的设计文件仅定义选择规则，不针对任何具体episode的视觉风格。

## 风格选择规则

- 新建内容时，优先查找 episode 级别的 `DESIGN.md`
- 如果没有 episode 级别的设计，则使用最近 series 级别的 `DESIGN.md`
- 不同系列的风格不可混用
- 数学讲解风格、开源评测风格、AI工具风格即使共享同一个 HyperFrames 项目，也是各自独立的设计身份

## 当前系列边界

- `series/math-3min/` 采用课堂友好型数学讲解风格
- `series/open-source-review/` 采用开发者教程/评测风格
- `series/ai-tools/` 和 `series/github-weekly/` 需要先定义自己的风格，再添加新episode

## 禁止事项

- 禁止将根目录文件作为 episode 的配色参考
- 禁止将数学黑板风格应用到开源项目视频
- 除非 episode 明确要求，否则禁止将公式、几何装饰、校园课程框架混入开发者工具教程
- 禁止在未确定系列视觉方向的情况下创建新 composition
