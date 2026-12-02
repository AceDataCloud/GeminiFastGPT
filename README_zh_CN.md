# Ace Data Cloud Gemini 工作流

在 FastGPT 中使用 Ace Data Cloud 应用密钥，确认后执行一次 Gemini 请求。聊天工具支持文本与一个可选的公开 HTTPS 图片 URL；原生 `generateContent` 工具本版仅支持文本。选择应用已获准使用的 Gemini 文本模型，设置提示词、可选系统指令和输出 token 上限。结果包含正文、请求和实际模型（若 API 返回）、状态、token 用量与 trace ID。`length` 表示输出达到上限。

调用均无状态、非流式；首版不支持函数工具和多轮历史。图片生成请使用独立的 Nano Banana 插件。超时后先检查原请求，避免重复扣费。

[英文使用指南](README.md) · [API 规范](https://docs.acedata.cloud/openapi/gemini.json) · [隐私说明](PRIVACY.md)
