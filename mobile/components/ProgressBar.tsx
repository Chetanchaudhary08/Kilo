import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { palette, space } from '@/lib/theme';
import { fmt } from '@/lib/units';
import { Txt } from './ui';

export interface BarSegment {
  value: number | null;
  color: string;
  label: string;
}

const EASE = Easing.out(Easing.cubic);

function Fill({ fraction, color, delay = 0 }: { fraction: number; color: string; delay?: number }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(Math.max(0, Math.min(1, fraction)), { duration: 600 + delay, easing: EASE });
  }, [fraction, delay, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return <Animated.View style={[{ height: '100%', backgroundColor: color }, a]} />;
}

/**
 * Labeled progress bar. `value` null → "—" (unknown, never 0).
 * Optional `segments` split the fill (e.g. soluble / insoluble fiber).
 */
export function ProgressBar({
  label,
  value,
  target,
  unit = 'g',
  color,
  segments,
  height = 8,
  overIsBad = false,
}: {
  label: string;
  value: number | null;
  target: number;
  unit?: string;
  color: string;
  segments?: BarSegment[];
  height?: number;
  overIsBad?: boolean;
}) {
  const fraction = value === null || target <= 0 ? 0 : value / target;
  const over = fraction > 1.0001;
  const segTotal = segments?.reduce((s, x) => s + (x.value ?? 0), 0) ?? 0;
  return (
    <View style={{ gap: 6 }} accessibilityLabel={`${label} ${value === null ? 'unknown' : Math.round(value)} of ${target} ${unit}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Txt variant="caption" weight="600">
          {label}
        </Txt>
        <Txt variant="caption" num muted>
          <Txt variant="caption" num weight="600" color={over && overIsBad ? palette.danger : palette.ink}>
            {fmt(value)}
          </Txt>
          {` / ${fmt(target)} ${unit}`}
        </Txt>
      </View>
      <View style={{ height, borderRadius: height / 2, backgroundColor: palette.raised, overflow: 'hidden', flexDirection: 'row' }}>
        {segments && segTotal > 0 ? (
          segments.map((s, i) => (
            <View key={s.label} style={{ width: `${(Math.min(1, fraction) * (s.value ?? 0) * 100) / segTotal}%`, height: '100%' }}>
              <Fill fraction={1} color={s.color} delay={i * 120} />
            </View>
          ))
        ) : (
          <View style={{ flex: 1 }}>
            <Fill fraction={fraction} color={over && overIsBad ? palette.danger : color} />
          </View>
        )}
      </View>
      {segments ? (
        <View style={{ flexDirection: 'row', gap: space.md }}>
          {segments.map((s) => (
            <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: s.color }} />
              <Txt variant="caption" muted num>
                {`${s.label} ${fmt(s.value, 1)}${s.value === null ? '' : ' g'}`}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
