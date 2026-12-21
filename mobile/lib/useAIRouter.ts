/**
 * Shared command router for the AI Command Pill and the Assistant tab.
 * NAVIGATE → router.push(route) · LOG_FOOD → refresh + toast with 5 s Undo ·
 * UPDATE_GOAL → refresh targets + toast · QUERY_STATS / CHAT → caller shows reply.
 */
import { useCallback, useState } from 'react';
import { useRouter, type Href } from 'expo-router';
import { api } from './api';
import { useStore } from './store';
import type { AppRoute, CommandResponse, LogMode } from './types';
import { fmt, todayKey } from './units';
import { haptic } from './haptics';

export function hrefFor(route: AppRoute, params: { mode?: LogMode } = {}): Href {
  if (route === '/(tabs)/log' && params.mode) return { pathname: route, params: { mode: params.mode } } as Href;
  return route as Href;
}

export function useAIRouter() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const send = useCallback(
    async (message: string): Promise<CommandResponse | null> => {
      const text = message.trim();
      if (!text) return null;
      const { refreshToday, pushToast, toastError, setUser } = useStore.getState();
      setBusy(true);
      try {
        const res = await api.ai.command({ message: text, dateKey: todayKey() });
        switch (res.intent) {
          case 'NAVIGATE':
            if (res.route) router.push(hrefFor(res.route, res.params));
            break;
          case 'LOG_FOOD':
            if (res.logged) {
              const logged = res.logged;
              haptic.success();
              await refreshToday();
              const kcal = logged.calories === null ? '' : ` · ${fmt(logged.calories)} kcal`;
              pushToast({
                kind: 'success',
                message: `${logged.label}${kcal}`,
                durationMs: 5000,
                action: {
                  label: 'Undo',
                  onPress: async () => {
                    try {
                      await api.logs.remove(logged.logId);
                      haptic.light();
                      await useStore.getState().refreshToday();
                      useStore.getState().pushToast({ message: 'Removed' });
                    } catch (err) {
                      useStore.getState().toastError(err);
                    }
                  },
                },
              });
            }
            break;
          case 'UPDATE_GOAL':
            if (res.user) setUser(res.user);
            await refreshToday();
            pushToast({ kind: 'success', message: res.reply });
            break;
          case 'QUERY_STATS':
          case 'CHAT':
            break;
        }
        return res;
      } catch (err) {
        toastError(err);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [router],
  );

  return { send, busy };
}
