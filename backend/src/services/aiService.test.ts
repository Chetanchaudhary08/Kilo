import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGODB_URI ??= 'mongodb://localhost:27017/kilo-test';
process.env.SQUAD_DEFAULT_CODE ??= 'TEST';
process.env.GEMINI_API_KEY = 'test-key';
process.env.GEMINI_MODEL = 'model-a';
process.env.GEMINI_FALLBACK_MODELS = 'model-b,model-c';
delete process.env.OPENAI_API_KEY;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const genai = require('@google/genai') as typeof import('@google/genai');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { z } = require('zod') as typeof import('zod');

type Behaviour = 'busy' | 'ok' | 'bad' | 'hang';
let plan: Record<string, Behaviour[]> = {};
let calls: string[] = [];

// Stub the SDK's network call (generateContent itself is an instance property set in the constructor).
(genai.Models.prototype as unknown as { generateContentInternal: unknown }).generateContentInternal = async function (params: { model: string }) {
  calls.push(params.model.replace(/^models\//, ''));
  const next = plan[params.model]?.shift() ?? 'busy';
  if (next === 'busy') throw new Error('{"error":{"code":503,"message":"high demand","status":"UNAVAILABLE"}}');
  if (next === 'hang') return new Promise(() => undefined) as never;
  const text = next === 'ok' ? '{"value":42}' : '{"value":"nope"}';
  return { text } as never;
};

const task = {
  label: 'test',
  system: 's',
  prompt: 'p',
  schema: { type: genai.Type.OBJECT },
  validator: z.object({ value: z.number() }),
};

async function load() {
  // Fresh module each test so the cool-down map starts empty.
  for (const k of Object.keys(require.cache)) if (k.includes('/src/')) delete require.cache[k];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('./aiService') as typeof import('./aiService');
}

test('falls through a busy model to the next one', async () => {
  const { generateJSON } = await load();
  plan = { 'model-a': ['busy'], 'model-b': ['ok'] };
  calls = [];
  const res = await generateJSON(task);
  assert.equal(res.data.value, 42);
  assert.deepEqual(calls, ['model-a', 'model-b']);
});

test('busy model moves to the back while cooling down', async () => {
  const { generateJSON } = await load();
  plan = { 'model-a': ['busy'], 'model-b': ['ok', 'ok'] };
  calls = [];
  await generateJSON(task);
  await generateJSON(task);
  assert.deepEqual(calls, ['model-a', 'model-b', 'model-b']);
});

test('cooled-down models are still tried when the ready ones fail', async () => {
  const { generateJSON } = await load();
  plan = { 'model-a': ['busy'], 'model-b': ['busy'], 'model-c': ['busy'] };
  calls = [];
  await assert.rejects(generateJSON(task));
  // All three are cooling down now; model-a recovers.
  plan = { 'model-a': ['ok'], 'model-b': ['busy'], 'model-c': ['busy'] };
  calls = [];
  const res = await generateJSON(task);
  assert.equal(res.data.value, 42);
  assert.deepEqual(calls, ['model-a']);
});

test('invalid JSON gets one corrected retry on the same model', async () => {
  const { generateJSON } = await load();
  plan = { 'model-a': ['bad', 'ok'] };
  calls = [];
  const res = await generateJSON(task);
  assert.equal(res.data.value, 42);
  assert.deepEqual(calls, ['model-a', 'model-a']);
});

test('a hanging model is cut off and the next one answers within budget', async () => {
  const { generateJSON } = await load();
  plan = { 'model-a': ['hang'], 'model-b': ['ok'] };
  calls = [];
  const t = Date.now();
  const res = await generateJSON({ ...task, perCallMs: 500, budgetMs: 5000 });
  assert.equal(res.data.value, 42);
  assert.ok(Date.now() - t < 2000);
});

test('all models busy gives AI_UNAVAILABLE', async () => {
  const { generateJSON } = await load();
  plan = {};
  calls = [];
  await assert.rejects(generateJSON(task), (e: { code?: string }) => e.code === 'AI_UNAVAILABLE');
  assert.deepEqual(calls, ['model-a', 'model-b', 'model-c']);
});

test('with OpenAI configured, a hanging Gemini chain leaves time for OpenAI', async () => {
  process.env.OPENAI_API_KEY = 'test-openai';
  const { generateJSON } = await load();
  plan = { 'model-a': ['hang'], 'model-b': ['hang'], 'model-c': ['hang'] };
  calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: '{"value":7}' } }] }), { status: 200 })) as typeof fetch;
  try {
    const t = Date.now();
    const res = await generateJSON({ ...task, budgetMs: 14_000, perCallMs: 4_000 });
    assert.equal(res.provider, 'openai');
    assert.equal(res.data.value, 7);
    assert.ok(Date.now() - t < 6_000, `took ${Date.now() - t} ms`);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.OPENAI_API_KEY;
  }
});
