import type { UserDoc } from '../models/User';
import { computeTargets } from './calculator';

/** Recalculate and assign targets on a user document (call before save when biometrics/phase change). */
export function applyTargets(user: UserDoc): void {
  user.targets = computeTargets({
    sex: user.sex,
    birthYear: user.birthYear,
    heightCm: user.heightCm,
    weightKg: user.weightKg,
    bodyFatPct: user.bodyFatPct ?? null,
    activityLevel: user.activityLevel,
    phase: user.phase,
    calorieOverride: user.calorieOverride ?? null,
  });
}
