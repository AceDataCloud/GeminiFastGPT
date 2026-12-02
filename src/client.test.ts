import { afterEach, expect, test, vi } from 'vitest';
import { chatCompletion, generateContent } from './client.js';

const input = { model: 'gemini-3.8-flash', prompt: 'Summarize these notes.', system: 'Be concise.', maxOutputTokens: 512, confirmed: true, imageUrl: '' };
const chat = { model: 'gemini-3.8-flash', choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'Summary.', reasoning_content: 'hidden reasoning' } }], usage: { prompt_tokens: 8, completion_tokens: 3 } };
const native = { modelVersion: 'gemini-3.8-flash', candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'hidden reasoning', thought: true }, { text: 'Summary.' }] } }], usageMetadata: { promptTokenCount: 8, candidatesTokenCount: 3 } };
afterEach(() => vi.unstubAllGlobals());

test('chat sends one bounded request and optional image reference', async () => {
  const mock = vi.fn().mockResolvedValue(Response.json(chat, { headers: { 'x-trace-id': 'trace-fixture' } }));
  vi.stubGlobal('fetch', mock);
  const result = await chatCompletion({ ...input, imageUrl: 'https://example.com/image.jpg' }, 'fixture-key');
  expect(result).toEqual({ answer: 'Summary.', requestedModel: input.model, reportedModel: input.model, status: 'completed', inputTokens: 8, outputTokens: 3, traceId: 'trace-fixture' });
  expect(JSON.stringify(result)).not.toContain('hidden reasoning'); expect(mock).toHaveBeenCalledTimes(1);
  const [url, options] = mock.mock.calls[0]!;
  expect(url).toBe('https://api.acedata.cloud/gemini/chat/completions'); expect(options.redirect).toBe('error');
  expect(options.headers.Authorization).toBe('Bearer fixture-key');
  expect(JSON.parse(options.body)).toEqual({ model: input.model, messages: [{ role: 'system', content: input.system }, { role: 'user', content: [{ type: 'text', text: input.prompt }, { type: 'image_url', image_url: { url: 'https://example.com/image.jpg' } }] }], stream: false, max_tokens: 512 });
});

test('native generateContent sends Gemini-shaped text and excludes thought parts', async () => {
  const mock = vi.fn().mockResolvedValue(Response.json(native)); vi.stubGlobal('fetch', mock);
  const result = await generateContent(input, 'fixture-key');
  expect(result).toEqual({ answer: 'Summary.', requestedModel: input.model, reportedModel: input.model, status: 'completed', inputTokens: 8, outputTokens: 3, traceId: '' });
  expect(JSON.stringify(result)).not.toContain('hidden reasoning'); expect(mock).toHaveBeenCalledTimes(1);
  const [url, options] = mock.mock.calls[0]!;
  expect(url).toBe('https://api.acedata.cloud/v1/models/gemini-3.8-flash:generateContent');
  expect(JSON.parse(options.body)).toEqual({ contents: [{ role: 'user', parts: [{ text: input.prompt }] }], generationConfig: { candidateCount: 1, maxOutputTokens: 512 }, systemInstruction: { parts: [{ text: input.system }] } });
});

test('omitted optional inputs receive defaults when the host does not apply schema defaults', async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json(chat)).mockResolvedValueOnce(Response.json(native));
  vi.stubGlobal('fetch', mock);
  await expect(chatCompletion({ prompt: 'Hello', confirmed: true }, 'fixture-key')).resolves.toMatchObject({ requestedModel: 'gemini-3.8-flash' });
  await expect(generateContent({ prompt: 'Hello', confirmed: true }, 'fixture-key')).resolves.toMatchObject({ requestedModel: 'gemini-3.8-flash' });
  expect(JSON.parse(mock.mock.calls[0]![1].body)).toEqual({ model: 'gemini-3.8-flash', messages: [{ role: 'user', content: 'Hello' }], stream: false, max_tokens: 1024 });
  expect(JSON.parse(mock.mock.calls[1]![1].body)).toEqual({ contents: [{ role: 'user', parts: [{ text: 'Hello' }] }], generationConfig: { candidateCount: 1, maxOutputTokens: 1024 } });
});

test('confirmation, key, model and text bounds reject before requests', async () => {
  const mock = vi.fn(); vi.stubGlobal('fetch', mock);
  await expect(chatCompletion({ ...input, confirmed: false }, 'fixture-key')).rejects.toThrow('Confirm');
  await expect(generateContent({ ...input, maxOutputTokens: 4097 }, 'fixture-key')).rejects.toThrow('4096');
  await expect(generateContent({ ...input, model: 'gemini-3-pro-image' }, 'fixture-key')).rejects.toThrow('text model');
  await expect(generateContent({ ...input, model: '../invalid' }, 'fixture-key')).rejects.toThrow('text model');
  await expect(chatCompletion({ ...input, prompt: 'x'.repeat(8001) }, 'fixture-key')).rejects.toThrow('8000');
  await expect(chatCompletion({ ...input, system: 'x'.repeat(4001) }, 'fixture-key')).rejects.toThrow('4000');
  await expect(generateContent(input, 'Bearer fixture-key')).rejects.toThrow('without the Bearer prefix');
  expect(mock).not.toHaveBeenCalled();
});

test('image references reject HTTP, local hosts, IPs and embedded credentials', async () => {
  const mock = vi.fn(); vi.stubGlobal('fetch', mock);
  for (const imageUrl of ['http://example.com/a.jpg', 'https://localhost/a.jpg', 'https://127.0.0.1/a.jpg', 'https://[::1]/a.jpg', 'https://user:pass@example.com/a.jpg']) {
    await expect(chatCompletion({ ...input, imageUrl }, 'fixture-key')).rejects.toThrow('HTTPS image URL');
  }
  expect(mock).not.toHaveBeenCalled();
});

test('truncation is explicit and blocked or non-text output is not success', async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ ...chat, usage: undefined, choices: [{ ...chat.choices[0], finish_reason: 'length' }] }))
    .mockResolvedValueOnce(Response.json({ ...native, candidates: [{ ...native.candidates[0], finishReason: 'SAFETY' }] }))
    .mockResolvedValueOnce(Response.json({ ...native, candidates: [{ ...native.candidates[0], content: { parts: [{ text: 'hidden', thought: true }] } }] }));
  vi.stubGlobal('fetch', mock);
  await expect(chatCompletion(input, 'fixture-key')).resolves.toMatchObject({ status: 'length', inputTokens: null, outputTokens: null });
  await expect(generateContent(input, 'fixture-key')).rejects.toThrow('final Gemini text response');
  await expect(generateContent(input, 'fixture-key')).rejects.toThrow('final Gemini text response');
  expect(mock).toHaveBeenCalledTimes(3);
});

test('access and rate-limit errors omit bodies and do not retry', async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ error: 'private diagnostic' }, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ error: 'private diagnostic' }, { status: 429 }));
  vi.stubGlobal('fetch', mock);
  await expect(chatCompletion(input, 'fixture-key')).rejects.toThrow('HTTP 403');
  const limited = generateContent(input, 'fixture-key');
  await expect(limited).rejects.toThrow('HTTP 429'); await expect(limited).rejects.not.toThrow('private diagnostic');
  expect(mock).toHaveBeenCalledTimes(2);
});

test('ambiguous transport failures make one request and require checking the original', async () => {
  const mock = vi.fn().mockRejectedValue(new DOMException('Timed out', 'TimeoutError')); vi.stubGlobal('fetch', mock);
  await expect(generateContent(input, 'fixture-key')).rejects.toThrow('Check the original application request');
  expect(mock).toHaveBeenCalledTimes(1);
});
