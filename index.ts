import { createToolHandler, defineToolSet, type InputSchemaMetaType, type OutputSchemaMetaType, type SecretSchemaMetaType } from '@fastgpt-plugin/sdk-factory';
import z from 'zod';
import { chatCompletion, generateContent } from './src/client.ts';

const secretSchema = z.object({ apiKey: z.string().min(1).meta({ title: 'Ace Data Cloud API key', description: 'Application key without Bearer.', isSecret: true } satisfies SecretSchemaMetaType) });
const fields = {
  model: z.string().trim().min(1).max(128).default('gemini-3.8-flash').meta({ title: 'Gemini text model', description: 'A text-capable Gemini model available to your application.' } satisfies InputSchemaMetaType),
  prompt: z.string().trim().min(1).max(8000).meta({ title: 'Workflow text', description: 'One prompt or text from a preceding workflow node.', isToolParam: true } satisfies InputSchemaMetaType),
  system: z.string().trim().max(4000).default('').meta({ title: 'System instruction', description: 'Optional system text.' } satisfies InputSchemaMetaType),
  maxOutputTokens: z.number().int().min(1).max(4096).default(1024).meta({ title: 'Maximum output tokens' } satisfies InputSchemaMetaType),
  confirmed: z.boolean().default(false).meta({ title: 'Confirm billable request', description: 'Enable after confirming this request can use credits.' } satisfies InputSchemaMetaType)
};
const outputSchema = z.object({
  answer: z.string().meta({ title: 'Answer text' } satisfies OutputSchemaMetaType),
  requestedModel: z.string().meta({ title: 'Requested model' } satisfies OutputSchemaMetaType),
  reportedModel: z.string().meta({ title: 'Model reported by the API' } satisfies OutputSchemaMetaType),
  status: z.enum(['completed', 'length']).meta({ title: 'Result status' } satisfies OutputSchemaMetaType),
  inputTokens: z.number().nullable().meta({ title: 'Reported input tokens' } satisfies OutputSchemaMetaType),
  outputTokens: z.number().nullable().meta({ title: 'Reported output tokens' } satisfies OutputSchemaMetaType),
  traceId: z.string().meta({ title: 'Trace ID' } satisfies OutputSchemaMetaType)
});
const chat = createToolHandler({
  secretSchema, inputSchema: z.object({ ...fields, imageUrl: z.string().trim().max(2048).default('').meta({ title: 'Public HTTPS image URL', description: 'Optional image reference sent to the API.' } satisfies InputSchemaMetaType) }), outputSchema,
  handler: async (input, ctx) => chatCompletion(input, ctx.secrets?.apiKey ?? '')
});
const native = createToolHandler({ secretSchema, inputSchema: z.object(fields), outputSchema,
  handler: async (input, ctx) => generateContent(input, ctx.secrets?.apiKey ?? '') });
export default defineToolSet({
  manifest: {
    pluginId: 'acedataGemini', version: '0.1.0',
    name: { en: 'Ace Data Cloud Gemini', 'zh-CN': 'Ace Data Cloud Gemini' },
    description: { en: 'Run one confirmed Gemini chat or native text request with an Ace application key.', 'zh-CN': '使用 Ace 应用密钥确认并执行一次 Gemini 聊天或原生文本请求。' },
    versionDescription: { en: 'Initial FastGPT release', 'zh-CN': '首个 FastGPT 版本' },
    author: 'Ace Data Cloud', repoUrl: 'https://github.com/AceDataCloud/GeminiFastGPT',
    tutorialUrl: 'https://github.com/AceDataCloud/GeminiFastGPT#quick-start', tags: ['multimodal'], permission: []
  },
  secretSchema,
  children: [
    { id: 'chatCompletion', name: { en: 'Gemini chat and image reference', 'zh-CN': 'Gemini 聊天与图片参考' },
      description: { en: 'Run one chat request with an optional HTTPS image reference.', 'zh-CN': '执行一次聊天请求，可选 HTTPS 图片参考。' },
      toolDescription: 'After confirming the credit cost, send one Gemini text prompt and an optional public HTTPS image reference.', handler: chat },
    { id: 'generateContent', name: { en: 'Gemini native text', 'zh-CN': 'Gemini 原生文本' },
      description: { en: 'Run one text request through native generateContent.', 'zh-CN': '通过原生 generateContent 执行一次文本请求。' },
      toolDescription: 'After confirming the credit cost, send one text prompt through native Gemini generateContent.', handler: native }
  ]
});
