import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';
import { env } from '../config/env';
import { User } from '../models/User';
import { AppError, forbidden, unauthorized } from './errorHandler';

export const normalizeSquad = (code: string): string => code.trim().toUpperCase();

/** A squad exists if it's the default/allowed code, or at least one profile already uses it. */
export async function squadExists(code: string): Promise<boolean> {
  const c = normalizeSquad(code);
  if (c === env.SQUAD_DEFAULT_CODE || env.ALLOWED_SQUAD_CODES.includes(c)) return true;
  return (await User.exists({ squadCode: c })) !== null;
}

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');
export const newSessionToken = (): string => randomBytes(32).toString('hex');

function tokensMatch(token: string, storedHash: string): boolean {
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Requires a valid x-squad-code header. */
export const requireSquad: RequestHandler = async (req, _res, next) => {
  const raw = req.header('x-squad-code');
  if (!raw || raw.trim().length < 3) throw new AppError(401, 'SQUAD_REQUIRED', 'Missing x-squad-code header');
  const code = normalizeSquad(raw);
  if (!(await squadExists(code))) throw new AppError(401, 'SQUAD_INVALID', 'Unknown squad code');
  req.squadCode = code;
  next();
};

/**
 * Requires x-user-id belonging to the squad; if the profile has a PIN,
 * also requires a valid x-session token (from POST /api/users/:id/verify-pin).
 */
export const requireUser: RequestHandler = async (req, _res, next) => {
  const userId = req.header('x-user-id');
  if (!userId || !isValidObjectId(userId)) throw new AppError(401, 'USER_REQUIRED', 'Missing or invalid x-user-id header');
  const user = await User.findById(userId);
  if (!user) throw new AppError(401, 'USER_UNKNOWN', 'Profile not found');
  if (user.squadCode !== req.squadCode) throw forbidden('Profile is not in this squad');
  if (user.pinHash) {
    const session = req.header('x-session');
    if (!session || !user.sessionTokenHash || !tokensMatch(session, user.sessionTokenHash)) {
      throw unauthorized('PIN session required');
    }
  }
  req.user = user;
  next();
};

/** Helper for handlers: asserts requireUser ran. */
export function currentUser(req: Express.Request) {
  if (!req.user) throw unauthorized('Profile required');
  return req.user;
}
