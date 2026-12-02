export type TextInput = { model?: string; prompt: string; system?: string; maxOutputTokens?: number; confirmed?: boolean };
export type ChatInput = TextInput & { imageUrl?: string };
export type TextOutput = {
  answer: string; requestedModel: string; reportedModel: string; status: 'completed' | 'length';
  inputTokens: number | null; outputTokens: number | null; traceId: string;
};

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
function tokens(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}
function validate(input: TextInput, apiKey: string): { model: string; prompt: string; system: string; key: string; maxOutputTokens: number } {
  if (input.system != null && typeof input.system !== 'string') throw new Error('Enter system text up to 4000 characters.');
  const key = apiKey.trim(), model = input.model == null ? 'gemini-3.8-flash' : typeof input.model === 'string' ? input.model.trim() : '',
    prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '', system = input.system == null ? '' : typeof input.system === 'string' ? input.system.trim() : '',
    maxOutputTokens = input.maxOutputTokens ?? 1024;
  if (!key || /^Bearer\s/i.test(key)) throw new Error('Enter the application API key without the Bearer prefix.');
  if (!/^gemini-[A-Za-z0-9][A-Za-z0-9:._-]{0,120}$/.test(model) || /-image(?:$|[:.])/i.test(model)) throw new Error('Enter a Gemini text model name.');
  if (!prompt || prompt.length > 8000) throw new Error('Enter text up to 8000 characters.');
  if (system.length > 4000) throw new Error('Enter system text up to 4000 characters.');
  if (!Number.isInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 4096) throw new Error('Set the output token limit between 1 and 4096.');
  if (input.confirmed !== true) throw new Error('Confirm the billable request before running this tool.');
  return { model, prompt, system, key, maxOutputTokens };
}
function imageReference(value?: string): string {
  if (value != null && typeof value !== 'string') throw new Error('Enter a valid HTTPS image URL.');
  const text = (value ?? '').trim();
  if (!text) return '';
  if (text.length > 2048) throw new Error('Enter an HTTPS image URL up to 2048 characters.');
  let url: URL;
  try { url = new URL(text); } catch { throw new Error('Enter a valid HTTPS image URL.'); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || !host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.includes(':') || /^\d+(?:\.\d+){3}$/.test(host)) {
    throw new Error('Enter a public HTTPS image URL without embedded credentials.');
  }
  return url.href;
}
async function post(path: string, key: string, payload: unknown): Promise<{ body: Record<string, unknown>; traceId: string }> {
  let response: Response;
  try {
    response = await fetch('https://api.acedata.cloud' + path, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), redirect: 'error', signal: AbortSignal.timeout(60_000)
    });
  } catch { throw new Error('Could not confirm the Gemini request. Check the original application request before retrying.'); }
  if (!response.ok) throw new Error(`Ace Data Cloud HTTP ${response.status}. Check application access and the original request.`);
  let raw: unknown;
  try { raw = await response.json(); } catch { throw new Error('Ace Data Cloud returned invalid JSON.'); }
  const body = object(raw);
  if (!body || body.error) throw new Error('Ace Data Cloud did not return a usable response.');
  const traceId = typeof body.trace_id === 'string' ? body.trace_id : response.headers.get('x-trace-id') ?? '';
  return { body, traceId };
}

export async function chatCompletion(input: ChatInput, apiKey: string): Promise<TextOutput> {
  const { model, prompt, system, key, maxOutputTokens } = validate(input, apiKey);
  const image = imageReference(input.imageUrl);
  const messages: unknown[] = [];
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: image ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: image } }] : prompt });
  const { body, traceId } = await post('/gemini/chat/completions', key, { model, messages, stream: false, max_tokens: maxOutputTokens });
  const choice = Array.isArray(body.choices) && body.choices.length === 1 ? object(body.choices[0]) : undefined;
  const message = object(choice?.message), reason = choice?.finish_reason;
  if (!message || message.role !== 'assistant' || typeof message.content !== 'string' || !message.content.trim() ||
      (reason !== 'stop' && reason !== 'length') || typeof body.model !== 'string' || !body.model) {
    throw new Error('Ace Data Cloud did not return a usable final Gemini text completion.');
  }
  const usage = object(body.usage);
  return { answer: message.content, requestedModel: model, reportedModel: body.model,
    status: reason === 'length' ? 'length' : 'completed', inputTokens: tokens(usage?.prompt_tokens),
    outputTokens: tokens(usage?.completion_tokens), traceId };
}

export async function generateContent(input: TextInput, apiKey: string): Promise<TextOutput> {
  const { model, prompt, system, key, maxOutputTokens } = validate(input, apiKey);
  const { body, traceId } = await post(`/v1/models/${encodeURIComponent(model)}:generateContent`, key, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { candidateCount: 1, maxOutputTokens },
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {})
  });
  const candidate = Array.isArray(body.candidates) && body.candidates.length === 1 ? object(body.candidates[0]) : undefined;
  const content = object(candidate?.content), reason = candidate?.finishReason;
  if (!content || !Array.isArray(content.parts) || (reason !== 'STOP' && reason !== 'MAX_TOKENS')) {
    throw new Error('Ace Data Cloud did not return a usable final Gemini text response.');
  }
  const pieces = content.parts.map(object).filter(part => part?.thought !== true && typeof part?.text === 'string' && part.text.trim())
    .map(part => part!.text as string);
  if (!pieces.length) throw new Error('Ace Data Cloud did not return a usable final Gemini text response.');
  const usage = object(body.usageMetadata), legacyUsage = object(body.usage);
  return { answer: pieces.join('\n'), requestedModel: model,
    reportedModel: typeof body.modelVersion === 'string' ? body.modelVersion : '',
    status: reason === 'MAX_TOKENS' ? 'length' : 'completed',
    inputTokens: tokens(usage?.promptTokenCount) ?? tokens(legacyUsage?.prompt_tokens),
    outputTokens: tokens(usage?.candidatesTokenCount) ?? tokens(legacyUsage?.completion_tokens), traceId };
}
