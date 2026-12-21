import { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { palette } from '@/lib/theme';
import { fmt } from '@/lib/units';
import { Num, Txt } from './ui';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Calorie ring: remaining in the centre, eaten / target beneath. */
export function MacroRing({
  eaten,
  target,
  size = 208,
  stroke = 14,
  color = palette.ink,
}: {
  eaten: number | null;
  target: number;
  size?: number;
  stroke?: number;
  color?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const fraction = eaten === null || target <= 0 ? 0 : Math.min(1, eaten / target);
  const over = eaten !== null && eaten > target;
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(fraction, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [fraction, p]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  const remaining = eaten === null ? target : Math.round(target - eaten);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${Math.abs(remaining)} kilocalories ${remaining < 0 ? 'over' : 'remaining'}`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={palette.raised} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={over ? palette.danger : color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Num variant="hero" align="center" color={over ? palette.danger : palette.ink}>
        {fmt(Math.abs(remaining))}
      </Num>
      <Txt variant="micro" muted align="center">
        {remaining < 0 ? 'kcal over' : 'kcal left'}
      </Txt>
      <Num variant="caption" muted align="center" style={{ marginTop: 6 }}>
        {`${fmt(eaten)} / ${fmt(target)}`}
      </Num>
    </View>
  );
}
