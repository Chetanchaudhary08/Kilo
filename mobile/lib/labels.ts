import type { Phase } from './types';

export const PHASE_LABELS: Record<Phase, string> = {
  clean_bulk: 'Clean bulk',
  recomp: 'Recomp',
  cut: 'Cut',
  maintain: 'Maintain',
  peak_week: 'Peak week',
};

export const ACTIVITY_LEVELS: { value: number; label: string; hint: string }[] = [
  { value: 1.2, label: 'Sedentary', hint: 'desk day, no training' },
  { value: 1.375, label: 'Light', hint: '1–3 sessions / week' },
  { value: 1.55, label: 'Moderate', hint: '3–5 sessions / week' },
  { value: 1.725, label: 'High', hint: '6–7 hard sessions' },
  { value: 1.9, label: 'Athlete', hint: '2-a-days / college sport' },
];

export const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Expected weekly bodyweight change per phase (kg/week), for the physique rate hint. */
export const PHASE_RATE_HINT: Record<Phase, string> = {
  clean_bulk: '+0.2 to +0.4 kg/week',
  recomp: '±0.1 kg/week',
  cut: '−0.4 to −0.8 kg/week',
  maintain: '±0.1 kg/week',
  peak_week: 'water/glycogen swings expected',
};
