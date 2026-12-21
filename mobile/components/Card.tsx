import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { Ionicons } from '@expo/vector-icons';
import { palette, radius, space } from '@/lib/theme';
import { Txt } from './ui';

/** Card surface: #111113 fill, 1 px #262629 border, 16 px radius. No shadows. */
export function Card({
  children,
  title,
  right,
  onPress,
  padded = true,
  style,
  accessibilityLabel,
}: {
  children?: ReactNode;
  title?: string;
  right?: ReactNode;
  onPress?: () => void;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const body = (
    <>
      {title || right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md, minHeight: 20 }}>
          {title ? (
            <Txt variant="micro" muted>
              {title}
            </Txt>
          ) : (
            <View />
          )}
          {right ?? (onPress ? <Ionicons name="chevron-forward" size={16} color={palette.muted} /> : null)}
        </View>
      ) : null}
      {children}
    </>
  );
  const base: ViewStyle = {
    backgroundColor: palette.card,
    borderColor: palette.line,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: padded ? space.lg : 0,
    overflow: 'hidden',
  };
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        onPress={onPress}
        style={({ pressed }) => [base, { opacity: pressed ? 0.75 : 1 }, style]}
      >
        {body}
      </Pressable>
    );
  }
  return <View style={[base, style]}>{body}</View>;
}
