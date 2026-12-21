import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { isValidObjectId } from 'mongoose';
import { User } from '../models/User';
import { badRequest, forbidden, notFound, unauthorized } from '../middleware/errorHandler';
import { currentUser, hashToken, newSessionToken, normalizeSquad, requireSquad, requireUser } from '../middleware/squadAuth';
import { pinLimiter } from '../middleware/rateLimit';
import { parseQuery, validateBody } from '../middleware/validate';
import { createUserSchema, squadQuerySchema, updateUserSchema, verifyPinSchema } from '../types/schemas';
import type { CreateUserRequest, SessionResponse, UpdateUserRequest, UserResponse, UsersListResponse, VerifyPinRequest } from '../types/api';
import { toPublicUser } from '../services/serialize';
import { applyTargets } from '../services/targets';

const BCRYPT_ROUNDS = 10;
export const usersRouter = Router();

usersRouter.use(requireSquad);

usersRouter.get('/', async (req, res) => {
  const { squad } = parseQuery(squadQuerySchema, req.query);
  if (squad && normalizeSquad(squad) !== req.squadCode) throw forbidden('Squad query does not match x-squad-code');
  const users = await User.find({ squadCode: req.squadCode }).sort({ name: 1 }).collation({ locale: 'en', strength: 2 });
  const body: UsersListResponse = { squadCode: req.squadCode ?? '', users: users.map((u) => toPublicUser(u.toObject())) };
  res.json(body);
});

usersRouter.post('/', validateBody(createUserSchema), async (req, res) => {
  const b = req.body as CreateUserRequest;
  const user = new User({
    name: b.name,
    squadCode: req.squadCode,
    sex: b.sex,
    birthYear: b.birthYear,
    heightCm: b.heightCm,
    weightKg: b.weightKg,
    bodyFatPct: b.bodyFatPct ?? null,
    activityLevel: b.activityLevel,
    phase: b.phase,
    trainingDays: b.trainingDays ?? [1, 2, 3, 4, 5, 6],
    units: b.units ?? 'metric',
    timezone: b.timezone,
  });
  let sessionToken: string | null = null;
  if (b.pin) {
    user.pinHash = await bcrypt.hash(b.pin, BCRYPT_ROUNDS);
    sessionToken = newSessionToken();
    user.sessionTokenHash = hashToken(sessionToken);
  }
  applyTargets(user);
  await user.save();
  const body: SessionResponse = { user: toPublicUser(user.toObject()), sessionToken };
  res.status(201).json(body);
});

usersRouter.post('/:id/verify-pin', pinLimiter, validateBody(verifyPinSchema), async (req, res) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) throw badRequest('Invalid profile id');
  const user = await User.findOne({ _id: id, squadCode: req.squadCode });
  if (!user) throw notFound('Profile');
  if (!user.pinHash) {
    const body: SessionResponse = { user: toPublicUser(user.toObject()), sessionToken: null };
    res.json(body);
    return;
  }
  const ok = await bcrypt.compare((req.body as VerifyPinRequest).pin, user.pinHash);
  if (!ok) throw unauthorized('Wrong PIN');
  const sessionToken = newSessionToken();
  user.sessionTokenHash = hashToken(sessionToken);
  await user.save();
  const body: SessionResponse = { user: toPublicUser(user.toObject()), sessionToken };
  res.json(body);
});

usersRouter.patch('/:id', requireUser, validateBody(updateUserSchema), async (req, res) => {
  const user = currentUser(req);
  if (user._id.toString() !== req.params.id) throw forbidden('You can only edit your own profile');
  const b = req.body as UpdateUserRequest;
  let sessionToken: string | null = null;

  if (b.name !== undefined) user.name = b.name;
  if (b.sex !== undefined) user.sex = b.sex;
  if (b.birthYear !== undefined) user.birthYear = b.birthYear;
  if (b.heightCm !== undefined) user.heightCm = b.heightCm;
  if (b.weightKg !== undefined) user.weightKg = b.weightKg;
  if (b.bodyFatPct !== undefined) user.bodyFatPct = b.bodyFatPct;
  if (b.activityLevel !== undefined) user.activityLevel = b.activityLevel;
  if (b.phase !== undefined) user.phase = b.phase;
  if (b.trainingDays !== undefined) user.trainingDays = b.trainingDays;
  if (b.units !== undefined) user.units = b.units;
  if (b.monochrome !== undefined) user.monochrome = b.monochrome;
  if (b.timezone !== undefined) user.timezone = b.timezone;
  if (b.calorieOverride !== undefined) user.calorieOverride = b.calorieOverride;
  if (b.pin !== undefined) {
    if (b.pin === null) {
      user.pinHash = null;
      user.sessionTokenHash = null;
    } else {
      user.pinHash = await bcrypt.hash(b.pin, BCRYPT_ROUNDS);
      sessionToken = newSessionToken();
      user.sessionTokenHash = hashToken(sessionToken);
    }
  }
  applyTargets(user);
  await user.save();
  const body: SessionResponse = { user: toPublicUser(user.toObject()), sessionToken };
  res.json(body);
});

usersRouter.get('/me', requireUser, (req, res) => {
  const body: UserResponse = { user: toPublicUser(currentUser(req).toObject()) };
  res.json(body);
});
