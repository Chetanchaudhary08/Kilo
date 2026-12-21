import 'dotenv/config';
import { z } from 'zod';

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  MONGODB_URI: z
    .string({ required_error: 'MONGODB_URI is required' })
    .min(1, 'MONGODB_URI is required')
    .refine((v) => v.startsWith('mongodb://') || v.startsWith('mongodb+srv://'), 'MONGODB_URI must start with mongodb:// or mongodb+srv://'),
  GEMINI_API_KEY: optionalString,
  GEMINI_MODEL: z.string().default('gemini-flash-lite-latest'),
  /** Tried in order when GEMINI_MODEL is overloaded, timing out or retired. Comma-separated. */
  GEMINI_FALLBACK_MODELS: z
    .string()
    .default('gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash,gemini-flash-latest,gemini-3.6-flash')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  OPENAI_API_KEY: optionalString,
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  /** Any OpenAI-compatible endpoint, e.g. https://api.groq.com/openai/v1 (free tier). */
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  SQUAD_DEFAULT_CODE: z
    .string({ required_error: 'SQUAD_DEFAULT_CODE is required' })
    .min(3, 'SQUAD_DEFAULT_CODE must be at least 3 characters')
    .transform((v) => v.trim().toUpperCase()),
  ALLOWED_SQUAD_CODES: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length >= 3),
    ),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  // eslint-disable-next-line no-console
  console.error(`Invalid environment configuration:\n${details}`);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;

export const hasGemini = (): boolean => Boolean(env.GEMINI_API_KEY);
export const hasOpenAI = (): boolean => Boolean(env.OPENAI_API_KEY);
