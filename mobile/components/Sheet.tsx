import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette, radius, space } from '@/lib/theme';

/** Bottom sheet: Modal + Reanimated slide/fade transitions. */
export function Sheet({ visible, onClose, children, maxHeight = '88%' }: { visible: boolean; onClose: () => void; children: ReactNode; maxHeight?: `${number}%` }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {visible ? (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(150)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)' }}>
            <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
          </Animated.View>
          <Animated.View
            entering={SlideInDown.duration(260)}
            exiting={SlideOutDown.duration(200)}
            style={{
              maxHeight,
              backgroundColor: palette.card,
              borderTopLeftRadius: radius.card + 8,
              borderTopRightRadius: radius.card + 8,
              borderWidth: 1,
              borderBottomWidth: 0,
              borderColor: palette.line,
              paddingBottom: insets.bottom + space.md,
            }}
          >
            <View style={{ alignItems: 'center', paddingTop: space.sm, paddingBottom: space.xs }}>
              <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: palette.faint }} />
            </View>
            {children}
          </Animated.View>
        </KeyboardAvoidingView>
      ) : null}
    </Modal>
  );
}
