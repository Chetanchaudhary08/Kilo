/**
 * Typed fetch wrapper. Base URL = Settings override ?? EXPO_PUBLIC_API_URL.
 * Attaches squad/user/session headers. 30 s timeout on AI routes, 10 s elsewhere
 * (60 s for meal-plan generation). GETs retry once on network/5xx errors.
 */
import type {
  AddHydrationRequest,
  ApiErrorBody,
  BarcodeResponse,
  ChatHistoryResponse,
  CommandRequest,
  CommandResponse,
  CreateLogRequest,
  CreateRecipeRequest,
  CreateUserRequest,
  CreatineStreakResponse,
  DaySummary,
  DeleteItemResponse,
  FoodSearchResponse,
  GeneratePlanRequest,
  GroceryToggleResponse,
  HealthResponse,
  HydrationDay,
  LeaderboardResponse,
  LogRecipeRequest,
  LogResponse,
  LogsResponse,
  LogWeightRequest,
  LogWeightResponse,
  MicrosResponse,
  ParseMealRequest,
  ParseMealResponse,
  PhysiqueResponse,
  PlannerResponse,
  QuickLogRequest,
  QuickLogResponse,
  RecipeResponse,
  RecipesResponse,
  RoughageResponse,
  SessionResponse,
  UpdateLogRequest,
  UpdateUserRequest,
  UsersListResponse,
  WeightListResponse,
} from './types';
import { useStore } from './store';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
  get isNetwork(): boolean {
    return this.status === 0;
  }
  get isAuth(): boolean {
    return this.status === 401;
  }
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function baseUrl(): string {
  const override = useStore.getState().backendUrl;
  return normalizeBaseUrl(override || process.env.EXPO_PUBLIC_API_URL || '');
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

interface Options {
  timeoutMs?: number;
  /** Skip identity headers (health check against an arbitrary URL). */
  bare?: boolean;
  base?: string;
}

function timeoutFor(path: string): number {
  if (path.startsWith('/api/planner/generate')) return 60_000;
  if (path.startsWith('/api/ai/')) return 30_000;
  return 10_000;
}

async function once<T>(method: Method, path: string, body: unknown, opts: Options): Promise<T> {
  const base = opts.base ?? baseUrl();
  if (!base) throw new ApiError(0, 'NO_BACKEND', 'No backend URL configured. Set it in Settings.');
  const { squadCode, profileId, sessionToken } = useStore.getState();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (!opts.bare) {
    if (squadCode) headers['x-squad-code'] = squadCode;
    if (profileId) headers['x-user-id'] = profileId;
    if (sessionToken) headers['x-session'] = sessionToken;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? timeoutFor(path));
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    throw new ApiError(0, aborted ? 'TIMEOUT' : 'NETWORK', aborted ? 'The server took too long to respond.' : 'Can’t reach the server. Check your connection.');
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  if (!res.ok) {
    const e = (json as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, e?.code ?? `HTTP_${res.status}`, e?.message ?? `Request failed (${res.status})`);
  }
  return json as T;
}

export async function request<T>(method: Method, path: string, body?: unknown, opts: Options = {}): Promise<T> {
  try {
    return await once<T>(method, path, body, opts);
  } catch (err) {
    const retryable = method === 'GET' && err instanceof ApiError && (err.status === 0 || err.status >= 500) && err.code !== 'NO_BACKEND';
    if (!retryable) throw err;
    await new Promise((r) => setTimeout(r, 600));
    return once<T>(method, path, body, opts);
  }
}

const q = (params: Record<string, string | undefined>) => {
  const s = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`)
    .join('&');
  return s ? `?${s}` : '';
};

export const api = {
  health: (url?: string) => request<HealthResponse>('GET', '/health', undefined, { bare: true, base: url ? normalizeBaseUrl(url) : undefined, timeoutMs: 8000 }),

  users: {
    list: (squad: string) => request<UsersListResponse>('GET', `/api/users${q({ squad })}`),
    create: (b: CreateUserRequest) => request<SessionResponse>('POST', '/api/users', b),
    verifyPin: (id: string, pin: string) => request<SessionResponse>('POST', `/api/users/${id}/verify-pin`, { pin }),
    update: (id: string, b: UpdateUserRequest) => request<SessionResponse>('PATCH', `/api/users/${id}`, b),
  },

  logs: {
    list: (date: string) => request<LogsResponse>('GET', `/api/logs${q({ date })}`),
    summary: (date: string) => request<DaySummary>('GET', `/api/logs/summary${q({ date })}`),
    create: (b: CreateLogRequest) => request<LogResponse>('POST', '/api/logs', b),
    update: (id: string, b: UpdateLogRequest) => request<LogResponse>('PATCH', `/api/logs/${id}`, b),
    remove: (id: string) => request<{ deletedLogId: string }>('DELETE', `/api/logs/${id}`),
    removeItem: (id: string, itemId: string) => request<DeleteItemResponse>('DELETE', `/api/logs/${id}/items/${itemId}`),
    quick: (b: QuickLogRequest) => request<QuickLogResponse>('POST', '/api/logs/quick', b),
  },

  hydration: {
    get: (date: string) => request<HydrationDay>('GET', `/api/hydration${q({ date })}`),
    add: (b: AddHydrationRequest) => request<HydrationDay>('POST', '/api/hydration', b),
    removeEntry: (entryId: string) => request<HydrationDay>('DELETE', `/api/hydration/entries/${entryId}`),
    creatineStreak: () => request<CreatineStreakResponse>('GET', '/api/hydration/creatine-streak'),
  },

  weight: {
    list: (days = 120) => request<WeightListResponse>('GET', `/api/weight${q({ days: String(days) })}`),
    log: (b: LogWeightRequest) => request<LogWeightResponse>('POST', '/api/weight', b),
  },

  analytics: {
    roughage: (range: '7d' | '30d') => request<RoughageResponse>('GET', `/api/analytics/roughage${q({ range })}`),
    micros: (date: string) => request<MicrosResponse>('GET', `/api/analytics/micros${q({ date })}`),
    physique: () => request<PhysiqueResponse>('GET', '/api/analytics/physique'),
  },

  foods: {
    search: (query: string) => request<FoodSearchResponse>('GET', `/api/foods/search${q({ q: query })}`),
    barcode: (code: string) => request<BarcodeResponse>('GET', `/api/foods/barcode/${encodeURIComponent(code)}`),
  },

  recipes: {
    list: () => request<RecipesResponse>('GET', '/api/recipes'),
    create: (b: CreateRecipeRequest) => request<RecipeResponse>('POST', '/api/recipes', b),
    log: (id: string, b: LogRecipeRequest) => request<LogResponse>('POST', `/api/recipes/${id}/log`, b),
    remove: (id: string) => request<{ deletedRecipeId: string }>('DELETE', `/api/recipes/${id}`),
  },

  planner: {
    get: (week?: string) => request<PlannerResponse>('GET', `/api/planner${q({ week })}`),
    generate: (b: GeneratePlanRequest) => request<PlannerResponse>('POST', '/api/planner/generate', b),
    toggleGrocery: (itemId: string, checked: boolean) => request<GroceryToggleResponse>('PATCH', `/api/planner/grocery/${itemId}`, { checked }),
  },

  squad: {
    leaderboard: (date?: string) => request<LeaderboardResponse>('GET', `/api/squad/leaderboard${q({ date })}`),
  },

  ai: {
    parseMeal: (b: ParseMealRequest) => request<ParseMealResponse>('POST', '/api/ai/parse-meal', b),
    command: (b: CommandRequest) => request<CommandResponse>('POST', '/api/ai/command', b),
    history: () => request<ChatHistoryResponse>('GET', '/api/ai/history'),
  },
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong';
}
