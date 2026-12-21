/**
 * Drop-in replacement for react-native's Pressable.
 *
 * NativeWind's css-interop wraps Pressable and drops `style` when it is a
 * function of `{ pressed }`, which made buttons and cards render without their
 * background. This component tracks the pressed state itself and always hands
 * react-native a plain style, so the function form keeps working.
 */
import { forwardRef, useState } from 'react';
import {
  Pressable as RNPressable,
  type GestureResponderEvent,
  type PressableProps as RNPressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type View,
  type ViewStyle,
} from 'react-native';

export type PressableProps = Omit<RNPressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
};

export const Pressable = forwardRef<View, PressableProps>(function Pressable({ style, onPressIn, onPressOut, ...rest }, ref) {
  const [pressed, setPressed] = useState(false);
  const resolved = typeof style === 'function' ? style({ pressed, hovered: false }) : style;
  return (
    <RNPressable
      ref={ref}
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      style={resolved}
    />
  );
});
