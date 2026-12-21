/**
 * AI layer. Gemini (official @google/genai SDK) with JSON mode + responseSchema,
 * validated by zod. Models are tried in order (GEMINI_MODEL, then
 * GEMINI_FALLBACK_MODELS) inside a per-request time budget. A model that is
 * overloaded, timing out or retired is skipped for a minute. On validation
 * failure the same model gets one retry that includes the errors. Then optional
 * OpenAI fallback. Otherwise a clear 502.
 */
import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type { ZodType, ZodTypeDef } from 'zod';
import { ZodError } from 'zod';
import { env, hasGemini, hasOpenAI } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { APP_ROUTES, INTENTS, LOG_MODES, MEAL_TYPES, PHASES } from '../types/api';
import { NUTRIENT_KEYS } from '../types/nutrients';

export type AIProvider = 'gemini' | 'openai';

export interface JsonTask<T> {
  label: string;
  system: string;
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
  schema: Schema;
  validator: ZodType<T, ZodTypeDef, unknown>;
  temperature?: number;
  /** Total time allowed across all attempts. Default 25 s (the app waits 30 s). */
  budgetMs?: number;
  /** Longest single model call. Default 10 s. */
  perCallMs?: number;
}

const DEFAULT_BUDGET_MS = 25_000;
const PER_CALL_MS = 10_000;
const MIN_CALL_MS = 3_000;
const COOLDOWN_MS = 60_000;
const OPENAI_RESERVE_MS = 10_000;

/** Models that recently failed for capacity reasons, and when they may be tried again. */
const cooldownUntil = new Map<string, number>();

class AITimeoutError extends Error {}

function geminiModels(): string[] {
  return [...new Set([env.GEMINI_MODEL, ...env.GEMINI_FALLBACK_MODELS])];
}

/** Overloaded, rate-limited, retired or timed out: move to the next model instead of retrying this one. */
function isCapacityError(err: unknown): boolean {
  if (err instanceof AITimeoutError) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /"code":\s*(503|429|404|500)|UNAVAILABLE|RESOURCE_EXHAUSTED|no longer available|not found|overloaded|aborted/i.test(msg);
}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new AITimeoutError(`timed out after ${ms} ms`));
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

let gemini: GoogleGenAI | null = null;
function geminiClient(): GoogleGenAI {
  if (!gemini) {
    gemini = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY, httpOptions: { timeout: 60_000 } });
  }
  return gemini;
}

const describeError = (err: unknown): string => {
  if (err instanceof ZodError) return err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  if (err instanceof SyntaxError) return `Invalid JSON: ${err.message}`;
  return err instanceof Error ? err.message : String(err);
};

function stripFences(text: string): string {
  const t = text.trim();
  if (t.startsWith('```')) return t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return t;
}

async function callGemini<T>(task: JsonTask<T>, correction: string | null, model: string, signal: AbortSignal): Promise<T> {
  const parts: { text?: string; inlineData?: { mimeType: string; data: string } }[] = [{ text: task.prompt }];
  if (task.imageBase64) parts.push({ inlineData: { mimeType: task.imageMimeType ?? 'image/jpeg', data: task.imageBase64 } });
  if (correction) {
    parts.push({
      text: `Your previous answer failed validation: ${correction}\nReturn corrected JSON that matches the schema exactly.`,
    });
  }
  // thinkingBudget 0 speeds up 2.5 Flash; on 3.x models it is slower, so leave their default thinking on.
  const isFlash = model.startsWith('gemini-2.5-flash');
  const res = await geminiClient().models.generateContent({
    model,
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction: task.system,
      responseMimeType: 'application/json',
      responseSchema: task.schema,
      temperature: task.temperature ?? 0.2,
      abortSignal: signal,
      ...(isFlash ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  });
  const text = res.text;
  if (!text) throw new Error(`Gemini ${model} returned an empty response`);
  return task.validator.parse(JSON.parse(stripFences(text)));
}

async function callOpenAI<T>(task: JsonTask<T>, correction: string | null, timeoutMs: number): Promise<T> {
  const content: ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[] = [
    { type: 'text', text: task.prompt },
  ];
  if (task.imageBase64) {
    content.push({ type: 'image_url', image_url: { url: `data:${task.imageMimeType ?? 'image/jpeg'};base64,${task.imageBase64}` } });
  }
  if (correction) content.push({ type: 'text', text: `Your previous answer failed validation: ${correction}. Fix it.` });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${env.OPENAI_BASE_URL.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        temperature: task.temperature ?? 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `${task.system}\n\nRespond ONLY with a JSON object matching this schema (OpenAPI subset; "nullable": true means the value may be null; include every required key):\n${JSON.stringify(task.schema)}`,
          },
          { role: 'user', content },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = json.choices?.[0]?.message?.content;
    if (!text) throw new Error('OpenAI returned an empty response');
    return task.validator.parse(JSON.parse(stripFences(text)));
  } finally {
    clearTimeout(timer);
  }
}

/** Run a structured-JSON task: each Gemini model in turn → OpenAI → 502, all inside the task's time budget. */
export async function generateJSON<T>(task: JsonTask<T>): Promise<{ data: T; provider: AIProvider }> {
  if (!hasGemini() && !hasOpenAI()) {
    throw new AppError(502, 'AI_NOT_CONFIGURED', 'AI is not configured on the server (set GEMINI_API_KEY).');
  }
  const deadline = Date.now() + (task.budgetMs ?? DEFAULT_BUDGET_MS);
  const remaining = () => deadline - Date.now();
  // With OpenAI as a fallback, stop trying Gemini early enough to leave it a fair chance.
  const geminiDeadline = deadline - (hasOpenAI() ? OPENAI_RESERVE_MS : 0);
  const geminiRemaining = () => geminiDeadline - Date.now();
  const errors: string[] = [];
  const fail = (who: string, err: unknown) => {
    const msg = describeError(err).slice(0, 300);
    errors.push(`${who}: ${msg}`);
    // eslint-disable-next-line no-console
    console.warn(`[ai] ${task.label} ${who} failed: ${msg}`);
  };

  if (hasGemini()) {
    // Models that are not cooling down go first; then, while time remains, the ones
    // whose cool-down ends soonest. A cool-down only reorders, it never skips.
    const now = Date.now();
    const until = (m: string) => cooldownUntil.get(m) ?? 0;
    const order = geminiModels()
      .map((m, i) => ({ m, i, wait: Math.max(0, until(m) - now) }))
      .sort((a, b) => (a.wait > 0 ? 1 : 0) - (b.wait > 0 ? 1 : 0) || (a.wait > 0 ? a.wait - b.wait : a.i - b.i))
      .map((x) => x.m);
    for (const model of order) {
      let correction: string | null = null;
      for (let attempt = 1; attempt <= 2 && geminiRemaining() >= MIN_CALL_MS; attempt += 1) {
        try {
          const data = await withTimeout(Math.min(task.perCallMs ?? PER_CALL_MS, geminiRemaining()), (signal) => callGemini(task, correction, model, signal));
          cooldownUntil.delete(model);
          return { data, provider: 'gemini' };
        } catch (err) {
          fail(`${model}#${attempt}`, err);
          if (err instanceof ZodError || err instanceof SyntaxError) {
            correction = describeError(err).slice(0, 1500);
            continue;
          }
          if (isCapacityError(err)) cooldownUntil.set(model, Date.now() + COOLDOWN_MS);
          break;
        }
      }
      if (geminiRemaining() < MIN_CALL_MS) break;
    }
  }

  if (hasOpenAI()) {
    let correction: string | null = null;
    for (let attempt = 1; attempt <= 2 && remaining() >= MIN_CALL_MS; attempt += 1) {
      try {
        return { data: await callOpenAI(task, correction, remaining()), provider: 'openai' };
      } catch (err) {
        fail(`openai#${attempt}`, err);
        correction = err instanceof ZodError || err instanceof SyntaxError ? describeError(err).slice(0, 1500) : null;
      }
    }
  }

  throw new AppError(502, 'AI_UNAVAILABLE', 'The AI is busy right now. Try again in a minute or log manually.', {
    attempts: errors,
  });
}

export const aiConfigured = (): boolean => hasGemini() || hasOpenAI();

/* ------------------------------------------------------------------ */
/* Gemini response schemas                                             */
/* ------------------------------------------------------------------ */

const nullableNumber: Schema = { type: Type.NUMBER, nullable: true };

export const nutrientsGeminiSchema: Schema = {
  type: Type.OBJECT,
  description: 'Values per 100 g of the food as eaten. null = unknown.',
  properties: Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, nullableNumber])),
  required: [...NUTRIENT_KEYS],
};

export const foodItemGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: 'Short food name, singular, e.g. "Boiled egg"' },
    foodKey: { type: Type.STRING, nullable: true, description: 'Key from the KILO food list if it matches, else null' },
    grams: { type: Type.NUMBER, description: 'Total grams eaten for this item (all servings)' },
    servings: { type: Type.NUMBER, description: 'Count of servings/pieces, e.g. 4 for "4 eggs"' },
    per100g: nutrientsGeminiSchema,
    prebiotic_score: { type: Type.NUMBER, nullable: true, description: '1–10' },
    satiety_index: { type: Type.NUMBER, nullable: true, description: '1–10' },
    glycemic_load: { type: Type.NUMBER, nullable: true, description: 'Glycemic load of this portion' },
    nova_group: { type: Type.INTEGER, nullable: true, description: 'NOVA 1–4' },
    confidence_score: { type: Type.NUMBER, description: '0–1' },
    estimatedFields: { type: Type.ARRAY, items: { type: Type.STRING, enum: [...NUTRIENT_KEYS] } },
  },
  required: [
    'name',
    'foodKey',
    'grams',
    'servings',
    'per100g',
    'prebiotic_score',
    'satiety_index',
    'glycemic_load',
    'nova_group',
    'confidence_score',
    'estimatedFields',
  ],
};

export const parseMealGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    mealType: { type: Type.STRING, nullable: true, enum: [...MEAL_TYPES] },
    items: { type: Type.ARRAY, items: foodItemGeminiSchema },
  },
  required: ['mealType', 'items'],
};

export const commandGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    intent: { type: Type.STRING, enum: [...INTENTS] },
    route: { type: Type.STRING, nullable: true, enum: [...APP_ROUTES] },
    params: {
      type: Type.OBJECT,
      nullable: true,
      properties: { mode: { type: Type.STRING, nullable: true, enum: [...LOG_MODES] } },
    },
    logPayload: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        mealType: { type: Type.STRING, enum: [...MEAL_TYPES] },
        items: { type: Type.ARRAY, items: foodItemGeminiSchema },
      },
      required: ['mealType', 'items'],
    },
    goalPatch: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        phase: { type: Type.STRING, nullable: true, enum: [...PHASES] },
        activityLevel: { type: Type.NUMBER, nullable: true },
        weightKg: { type: Type.NUMBER, nullable: true },
      },
    },
    reply: { type: Type.STRING },
  },
  required: ['intent', 'route', 'params', 'logPayload', 'goalPatch', 'reply'],
};

export const mealPlanGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    days: {
      type: Type.ARRAY,
      description: 'Exactly 7 days, Monday first',
      items: {
        type: Type.OBJECT,
        properties: {
          meals: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                mealType: { type: Type.STRING, enum: [...MEAL_TYPES] },
                name: { type: Type.STRING },
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: { foodKey: { type: Type.STRING }, grams: { type: Type.NUMBER } },
                    required: ['foodKey', 'grams'],
                  },
                },
              },
              required: ['mealType', 'name', 'items'],
            },
          },
        },
        required: ['meals'],
      },
    },
  },
  required: ['days'],
};

export const insightGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: { insight: { type: Type.STRING } },
  required: ['insight'],
};
