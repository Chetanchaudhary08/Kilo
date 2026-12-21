import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { palette, radius, TOUCH } from '@/lib/theme';
import { haptic } from '@/lib/haptics';
import { Txt } from './ui';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({ options, value, onChange }: { options: SegmentOption<T>[]; value: T; onChange: (v: T) => void }) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segW = width > 0 ? (width - 4) / options.length : 0;
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withTiming(index * segW, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [index, segW, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', backgroundColor: palette.card, borderColor: palette.line, borderWidth: 1, borderRadius: radius.inner, padding: 2, minHeight: TOUCH }}
    >
      {segW > 0 ? (
        <Animated.View
          style={[{ position: 'absolute', top: 2, bottom: 2, left: 2, width: segW, borderRadius: radius.inner - 2, backgroundColor: palette.raised, borderWidth: 1, borderColor: palette.line }, indicator]}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            onPress={() => {
              if (!selected) {
                haptic.select();
                onChange(o.value);
              }
            }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: TOUCH - 4 }}
          >
            <Txt variant="caption" weight={selected ? '600' : '400'} color={selected ? palette.ink : palette.muted} numberOfLines={1}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
