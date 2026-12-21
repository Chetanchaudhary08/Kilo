import { useEffect } from 'react';
import { View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useStore, type Toast } from '@/lib/store';
import { palette, radius, space, TOUCH } from '@/lib/theme';
import { Txt, TAB_BAR_HEIGHT, PILL_HEIGHT } from './ui';

function ToastRow({ t }: { t: Toast }) {
  const dismiss = useStore((s) => s.dismissToast);
  useEffect(() => {
    const id = setTimeout(() => dismiss(t.id), t.durationMs);
    return () => clearTimeout(id);
  }, [t.id, t.durationMs, dismiss]);
  const icon = t.kind === 'error' ? 'alert-circle' : t.kind === 'success' ? 'checkmark-circle' : 'information-circle';
  const iconColor = t.kind === 'error' ? palette.danger : palette.ink;
  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      exiting={FadeOutDown.duration(160)}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: TOUCH + 8,
        paddingLeft: space.lg,
        paddingRight: t.action ? space.xs : space.lg,
        borderRadius: radius.inner,
        backgroundColor: palette.raised,
        borderWidth: 1,
        borderColor: palette.line,
      }}
    >
      <Ionicons name={icon} size={18} color={iconColor} />
      <Txt style={{ flex: 1 }} num numberOfLines={2}>
        {t.message}
      </Txt>
      {t.action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.action.label}
          onPress={() => {
            dismiss(t.id);
            void t.action?.onPress();
          }}
          style={({ pressed }) => ({ minHeight: TOUCH, minWidth: TOUCH + 16, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Txt weight="700">{t.action.label}</Txt>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

/** Toast host: stacks above the AI pill. */
export function ToastHost({ inTabs }: { inTabs: boolean }) {
  const toasts = useStore((s) => s.toasts);
  const insets = useSafeAreaInsets();
  const bottom = insets.bottom + (inTabs ? TAB_BAR_HEIGHT : 0) + PILL_HEIGHT + space.xl;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: space.lg, right: space.lg, bottom, gap: space.sm }}>
      {toasts.map((t) => (
        <ToastRow key={t.id} t={t} />
      ))}
    </View>
  );
}
