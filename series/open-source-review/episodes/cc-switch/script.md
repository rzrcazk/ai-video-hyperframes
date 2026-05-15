# 口播稿

## Voice

- Provider: edge-tts
- Voice: zh-CN-XiaoxiaoNeural
- Label: 晓云-edge-tts
- Rate: natural
- Note: 默认自然语速；不通过变速、拉伸或补静音伪装目标时长。

## Script

7 万 star 不是白给的，cc-switch 今天可以看。

它解决的不是聊天，而是 AI 开发党很烦的配置问题：Claude Code、Codex、Gemini CLI、OpenCode、OpenClaw，各有各的 provider、MCP 和 Skills。

cc-switch 把这些入口收进一个桌面 App。你不用手动翻 JSON、TOML 或 env 文件，可以在一个界面里切换模型、管理 MCP、整理 Skills 和 Prompt。

它是 Rust 和 Tauri 做的跨平台工具，支持 Windows、macOS 和 Linux，license 是 MIT。最新 release 是 v3.14.1，重点修了 Codex OAuth 稳定性、托盘用量显示和 Skills 安装可靠性。

最适合看它的人，是同时在用 Codex、Claude Code、Gemini CLI 或本地 Agent 的开发者。你的痛点越像“工具很多、key 很多、配置入口很多”，它就越有用。

但别只看 star 数就冲。先确认三件事：下载对应系统的 release；切换 provider 后，部分 CLI 可能要重启终端；它会管理配置和 key，团队环境要先看权限和备份。

如果你已经被多 Agent 配置折腾过，cc-switch 值得试一次；如果只用一个 AI 编程工具，可以先收藏观察。
