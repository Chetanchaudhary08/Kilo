import { useStore } from './store';

/** Design tokens. Depth = borders only (no shadows). 4/8 pt grid. */
export const palette = {
  bg: '#000000',
  card: '#111113',
  raised: '#1C1C1F',
  line: '#262629',
  ink: '#FFFFFF',
  muted: '#8E8E93',
  faint: '#48484A',
  danger: '#FF453A',
} as const;

export type AccentKey = 'protein' | 'carbs' | 'fat' | 'fiber' | 'fiberSoluble' | 'water' | 'good' | 'warn';
export type Accents = Record<AccentKey, string>;

const colorAccents: Accents = {
  protein: '#FFFFFF',
  carbs: '#A1A1AA',
  fat: '#52525B',
  fiber: '#34D399',
  fiberSoluble: '#A7F3D0',
  water: '#60A5FA',
  good: '#34D399',
  warn: '#FF9F0A',
};

/** Monochrome mode: every accent mapped to grayscale. */
const monoAccents: Accents = {
  protein: '#FFFFFF',
  carbs: '#A1A1AA',
  fat: '#52525B',
  fiber: '#D4D4D8',
  fiberSoluble: '#F4F4F5',
  water: '#71717A',
  good: '#E4E4E7',
  warn: '#A1A1AA',
};

export function accentsFor(monochrome: boolean): Accents {
  return monochrome ? monoAccents : colorAccents;
}

export function useAccents(): Accents {
  const mono = useStore((s) => s.activeUser?.monochrome ?? false);
  return accentsFor(mono);
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { card: 16, inner: 12, pill: 999, chip: 10 } as const;
export const type = {
  hero: 56,
  largeTitle: 34,
  title: 22,
  headline: 17,
  body: 15,
  caption: 13,
  micro: 11,
} as const;
export const TOUCH = 44;
