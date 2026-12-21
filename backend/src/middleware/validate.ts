import type { RequestHandler } from 'express';
import type { ZodTypeAny, z } from 'zod';

/** Validates and replaces req.body with the parsed value (ZodError → 400 via errorHandler). */
export function validateBody<S extends ZodTypeAny>(schema: S): RequestHandler {
  return (req, _res, next) => {
    req.body = schema.parse(req.body ?? {}) as z.infer<S>;
    next();
  };
}

/** Parse query params (Express 5's req.query is read-only, so this returns the value). */
export function parseQuery<S extends ZodTypeAny>(schema: S, query: unknown): z.infer<S> {
  return schema.parse(query ?? {}) as z.infer<S>;
}
