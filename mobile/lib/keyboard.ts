import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Height of the on-screen keyboard on Android, 0 when hidden (and always 0 on iOS,
 * where KeyboardAvoidingView handles it).
 *
 * Android 15+ draws apps edge-to-edge and no longer resizes the window for the
 * keyboard, so inputs near the bottom (sheets, chat box, long forms) end up behind
 * it. Callers add this height as bottom padding.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}
