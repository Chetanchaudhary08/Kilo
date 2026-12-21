import * as Haptics from 'expo-haptics';

/** Light haptics on log, delete and check-off. Failures (no vibrator) are ignored. */
export const haptic = {
  light: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined),
  success: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined),
  warning: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined),
  select: () => void Haptics.selectionAsync().catch(() => undefined),
};
