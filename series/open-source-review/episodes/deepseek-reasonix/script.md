# 口播稿

## Voice

- Provider: edge-tts
- Voice: zh-CN-XiaoxiaoNeural
- Label: 晓云-edge-tts
- Rate: natural
- Note: 使用自然语速；不通过变速、拉伸或补静音伪装目标时长。

## Script

两千多 star 不是白给的。今天这个 AI 编程工具，专门解决一个很现实的问题：长会话越来越贵，上下文也越来越乱。

它叫 DeepSeek-Reasonix。它不是通吃所有模型的 Agent，而是一个只围绕 DeepSeek 优化的终端 AI 编程工具。

它的核心卖点叫前缀缓存稳定性。普通 Agent 每轮都会重排提示词，缓存命中容易下降。Reasonix 把上下文拆成固定前缀、追加日志和临时草稿，让长会话更容易吃到 DeepSeek 的缓存折扣。

上手也直接：进入项目目录，运行 `npx reasonix code`，首次粘贴 DeepSeek API Key，就进入 code 模式。它还提供 `chat`、`run`、`doctor`、`update` 等命令。

功能上，它支持 MCP、Skills、Memory、Hooks、权限控制和持久化会话。编辑文件时，会先给 SEARCH/REPLACE 改动，等你 `/apply` 后才真正落盘。

它的取舍也清楚：不追求多模型灵活性，也不是 IDE 替代品。更适合喜欢终端、关心长期成本、并愿意使用 DeepSeek API 的开发者。

试之前先检查三件事：Node 大于等于 22，DeepSeek API Key 准备好，权限和编辑审阅流程符合你的习惯。
