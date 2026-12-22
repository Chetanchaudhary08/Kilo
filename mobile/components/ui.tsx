/** UI primitives: text, buttons, chips, fields, screen scaffolding, loading/empty/error states. */
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { palette, radius, space, type, TOUCH } from '@/lib/theme';
import { useKeyboardHeight } from '@/lib/keyboard';

export type IconName = keyof typeof Ionicons.glyphMap;

/** Height of the custom tab bar content (excluding the bottom inset). */
export const TAB_BAR_HEIGHT = 56;
export const PILL_HEIGHT = 48;

/* ------------------------------------------------------------------ */
/* Text                                                                */
/* ------------------------------------------------------------------ */

type Variant = keyof typeof type;

const VARIANT_STYLE: Record<Variant, TextStyle> = {
  hero: { fontSize: type.hero, lineHeight: 60, fontWeight: '700', letterSpacing: -1.5 },
  largeTitle: { fontSize: type.largeTitle, lineHeight: 40, fontWeight: '700', letterSpacing: -0.7 },
  title: { fontSize: type.title, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3 },
  headline: { fontSize: type.headline, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: type.body, lineHeight: 22, fontWeight: '400' },
  caption: { fontSize: type.caption, lineHeight: 18, fontWeight: '400' },
  micro: { fontSize: type.micro, lineHeight: 14, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
};

export interface TxtProps {
  children?: ReactNode;
  variant?: Variant;
  color?: string;
  muted?: boolean;
  weight?: TextStyle['fontWeight'];
  /** Tabular numerals — use for every number. */
  num?: boolean;
  align?: TextStyle['textAlign'];
  numberOfLines?: number;
  style?: StyleProp<TextStyle>;
}

export function Txt({ children, variant = 'body', color, muted, weight, num, align, numberOfLines, style }: TxtProps) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        VARIANT_STYLE[variant],
        { color: color ?? (muted ? palette.muted : palette.ink) },
        weight ? { fontWeight: weight } : null,
        num ? { fontVariant: ['tabular-nums'] } : null,
        align ? { textAlign: align } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export const Num = (p: TxtProps) => <Txt {...p} num />;

/* ------------------------------------------------------------------ */
/* Buttons & chips                                                     */
/* ------------------------------------------------------------------ */

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, variant = 'primary', icon, loading, disabled, compact, style }: ButtonProps) {
  const bg = variant === 'primary' ? palette.ink : variant === 'secondary' ? palette.raised : 'transparent';
  const fg = variant === 'primary' ? palette.bg : variant === 'danger' ? palette.danger : palette.ink;
  const border = variant === 'secondary' ? palette.line : 'transparent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: compact ? 36 : TOUCH + 4,
          paddingHorizontal: compact ? space.md : space.lg,
          borderRadius: compact ? radius.chip : radius.inner,
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: border,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: space.sm,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={compact ? 16 : 18} color={fg} /> : null}
          <Txt variant={compact ? 'caption' : 'headline'} weight="600" color={fg}>
            {label}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color = palette.ink, size = 22 }: { icon: IconName; onPress: () => void; label: string; color?: string; size?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
    >
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon, disabled }: { label: string; selected?: boolean; onPress: () => void; icon?: IconName; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected), disabled: Boolean(disabled) }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: TOUCH,
        paddingHorizontal: space.md + 2,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: selected ? palette.ink : palette.line,
        backgroundColor: selected ? palette.ink : palette.card,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      {icon ? <Ionicons name={icon} size={15} color={selected ? palette.bg : palette.ink} /> : null}
      <Txt variant="caption" weight="600" num color={selected ? palette.bg : palette.ink}>
        {label}
      </Txt>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

export function Field({ label, hint, style, ...props }: TextInputProps & { label?: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Txt variant="micro" muted>{label}</Txt> : null}
      <TextInput
        placeholderTextColor={palette.faint}
        selectionColor={palette.ink}
        {...props}
        style={[
          {
            minHeight: TOUCH + 4,
            borderRadius: radius.inner,
            borderWidth: 1,
            borderColor: palette.line,
            backgroundColor: palette.card,
            color: palette.ink,
            paddingHorizontal: space.md + 2,
            fontSize: type.headline,
            fontVariant: ['tabular-nums'],
          },
          style,
        ]}
      />
      {hint ? <Txt variant="caption" muted>{hint}</Txt> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

export function Header({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean; right?: ReactNode }) {
  const router = useRouter();
  return (
    <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.lg }}>
      {back ? (
        <View style={{ marginLeft: -space.md, marginBottom: space.xs }}>
          <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md }}>
        <View style={{ flex: 1 }}>
          {subtitle ? <Txt variant="micro" muted style={{ marginBottom: 2 }}>{subtitle}</Txt> : null}
          <Txt variant="largeTitle">{title}</Txt>
        </View>
        {right}
      </View>
    </View>
  );
}

/**
 * Screen scaffold: safe-area top, scrollable content, pull-to-refresh, and bottom
 * padding that clears the tab bar + AI pill.
 */
export function Screen({
  children,
  header,
  refreshing,
  onRefresh,
  inTabs = false,
  scroll = true,
  contentStyle,
}: {
  children: ReactNode;
  header?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  inTabs?: boolean;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  // With the keyboard up, pad by its height so the lowest fields can scroll above it.
  const bottomPad = keyboard > 0 ? keyboard + space.xxl : (inTabs ? TAB_BAR_HEIGHT : 0) + insets.bottom + PILL_HEIGHT + space.xxl;
  if (!scroll) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
        {header}
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: bottomPad }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={palette.ink} colors={[palette.bg]} progressBackgroundColor={palette.ink} />
          ) : undefined
        }
      >
        {header}
        <View style={[{ paddingHorizontal: space.lg, gap: space.md }, contentStyle]}>{children}</View>
      </ScrollView>
      {/* Solid strip under the translucent status bar so scrolled content doesn't run under the clock. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: palette.bg }} />
    </View>
  );
}

export function Row({ label, value, unit, valueColor, estimated }: { label: string; value: string; unit?: string; valueColor?: string; estimated?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', minHeight: 32, gap: space.md }}>
      <Txt muted>{label}</Txt>
      <Txt num weight="600" color={valueColor}>
        {value}
        {unit && value !== '—' ? <Txt variant="caption" muted num>{` ${unit}`}</Txt> : null}
        {estimated ? <Txt variant="caption" muted>{' ~'}</Txt> : null}
      </Txt>
    </View>
  );
}

export const Divider = () => <View style={{ height: 1, backgroundColor: palette.line }} />;

/* ------------------------------------------------------------------ */
/* States                                                              */
/* ------------------------------------------------------------------ */

export function Skeleton({ height = 16, width = '100%', radius: r = 8, style }: { height?: number; width?: ViewStyle['width']; radius?: number; style?: StyleProp<ViewStyle> }) {
  const o = useSharedValue(0.35);
  useEffect(() => {
    o.value = withRepeat(withTiming(0.75, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height, width, borderRadius: r, backgroundColor: palette.raised }, a, style]} />;
}

export function SkeletonCard({ lines = 3, height }: { lines?: number; height?: number }) {
  return (
    <View style={{ backgroundColor: palette.card, borderColor: palette.line, borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: space.md }}>
      {height ? <Skeleton height={height} /> : null}
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height={i === 0 ? 20 : 14} width={i === 0 ? '45%' : `${85 - i * 15}%`} />
      ))}
    </View>
  );
}

export function EmptyState({ icon = 'leaf-outline', title, body, actionLabel, onAction }: { icon?: IconName; title: string; body?: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={{ alignItems: 'flex-start', gap: space.sm, paddingVertical: space.xl, paddingHorizontal: space.lg, backgroundColor: palette.card, borderColor: palette.line, borderWidth: 1, borderRadius: radius.card }}>
      <Ionicons name={icon} size={22} color={palette.muted} />
      <Txt variant="headline">{title}</Txt>
      {body ? <Txt muted>{body}</Txt> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} compact style={{ marginTop: space.sm }} /> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, backgroundColor: palette.card, borderColor: palette.line, borderWidth: 1, borderRadius: radius.card }}>
      <Ionicons name="cloud-offline-outline" size={20} color={palette.danger} />
      <Txt style={{ flex: 1 }} muted>
        {message}
      </Txt>
      <Button label="Retry" onPress={onRetry} variant="secondary" compact />
    </View>
  );
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.md, minHeight: 24 }}>
      <Txt variant="micro" muted>
        {children}
      </Txt>
      {right}
    </View>
  );
}
