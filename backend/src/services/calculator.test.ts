import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bmr, computeTargets, fiberTarget, movingAverage7, naKRatio, weeklyRate } from './calculator';

const now = new Date('2026-06-01T00:00:00Z');

test('Mifflin-St Jeor for male without body fat', () => {
  const r = bmr({ sex: 'male', birthYear: 2006, heightCm: 178, weightKg: 75, bodyFatPct: null }, now);
  // 10*75 + 6.25*178 - 5*20 + 5 = 1767.5
  assert.equal(r.formula, 'mifflin_st_jeor');
  assert.equal(r.value, 1767.5);
});

test('Katch-McArdle when body fat is set', () => {
  const r = bmr({ sex: 'male', birthYear: 2006, heightCm: 178, weightKg: 80, bodyFatPct: 15 }, now);
  assert.equal(r.formula, 'katch_mcardle');
  assert.equal(Math.round(r.value), Math.round(370 + 21.6 * 68));
});

test('cut never goes below BMR × 1.1', () => {
  const t = computeTargets(
    { sex: 'female', birthYear: 2005, heightCm: 155, weightKg: 48, bodyFatPct: null, activityLevel: 1.2, phase: 'cut', calorieOverride: null },
    now,
  );
  assert.ok(t.calories >= Math.round(t.bmr * 1.1) - 1);
  assert.equal(t.protein_g, Math.round(48 * 2.2));
});

test('fiber min 30 g, split 30/70', () => {
  const f = fiberTarget(1500);
  assert.equal(f.total, 30);
  assert.equal(f.soluble, 9);
});

test('Na:K ratio', () => {
  assert.equal(naKRatio(2000, 4000), 0.5);
  assert.equal(naKRatio(null, 4000), null);
});

test('weekly rate from linear regression', () => {
  const pts = Array.from({ length: 14 }, (_, i) => ({
    dateKey: `2026-05-${String(i + 1).padStart(2, '0')}`,
    weightKg: 70 + i * 0.05,
  }));
  assert.equal(weeklyRate(pts, '2026-05-14'), 0.35);
  assert.equal(movingAverage7(pts).length, 14);
});
