import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { ApiErrorBody } from '../types/api';

const limitBody = (message: string): ApiErrorBody => ({ error: { code: 'RATE_LIMITED', message } });

/** 300 requests per IP per 15 minutes across the API. */
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limitBody('Too many requests — slow down for a few minutes.'),
});

/** 20 AI calls per user per hour (keyed by profile id, falling back to IP). */
export const aiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const uid = req.header('x-user-id');
    return uid ? `user:${uid}` : `ip:${ipKeyGenerator(req.ip ?? '0.0.0.0')}`;
  },
  message: limitBody('AI limit reached (20 per hour). Try again later or log manually.'),
});

/** PIN brute-force guard: 10 attempts per profile per 15 minutes. */
export const pinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `pin:${String(req.params.id ?? '')}:${ipKeyGenerator(req.ip ?? '0.0.0.0')}`,
  message: limitBody('Too many PIN attempts. Wait 15 minutes.'),
});
