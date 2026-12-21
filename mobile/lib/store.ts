/**
 * Zustand store. Only identity (profile id, squad code, backend URL override) is
 * persisted to AsyncStorage — all user data lives in the cloud.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { DaySummary, PublicUser } from './types';
import { api, errorMessage } from './api';
import { todayKey } from './units';

export type ToastKind = 'info' | 'success' | 'error';

export interface Toast {
  id: number;
  message: string;
  kind: ToastKind;
  durationMs: number;
  action?: { label: string; onPress: () => void | Promise<void> };
}

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface KiloState {
  // persisted identity
  squadCode: string | null;
  profileId: string | null;
  backendUrl: string | null;
  // memory only
  sessionToken: string | null;
  activeUser: PublicUser | null;
  hydrated: boolean;
  todaySummary: DaySummary | null;
  summaryStatus: LoadStatus;
  summaryError: string | null;
  toasts: Toast[];

  setHydrated: () => void;
  setSquadCode: (code: string) => void;
  signIn: (user: PublicUser, sessionToken: string | null) => void;
  setUser: (user: PublicUser) => void;
  setSessionToken: (token: string | null) => void;
  signOut: () => void;
  setBackendUrl: (url: string | null) => void;
  setTodaySummary: (s: DaySummary | null) => void;
  refreshToday: () => Promise<void>;
  pushToast: (t: Omit<Toast, 'id' | 'durationMs' | 'kind'> & { kind?: ToastKind; durationMs?: number }) => number;
  dismissToast: (id: number) => void;
  toastError: (err: unknown) => void;
}

let toastSeq = 1;
let refreshSeq = 0;

export const useStore = create<KiloState>()(
  persist(
    (set, get) => ({
      squadCode: null,
      profileId: null,
      backendUrl: null,
      sessionToken: null,
      activeUser: null,
      hydrated: false,
      todaySummary: null,
      summaryStatus: 'idle',
      summaryError: null,
      toasts: [],

      setHydrated: () => set({ hydrated: true }),
      setSquadCode: (code) => set({ squadCode: code.trim().toUpperCase() }),
      signIn: (user, sessionToken) =>
        set({ activeUser: user, profileId: user._id, squadCode: user.squadCode, sessionToken, todaySummary: null, summaryStatus: 'idle' }),
      setUser: (user) => set({ activeUser: user }),
      setSessionToken: (token) => set({ sessionToken: token }),
      signOut: () => set({ activeUser: null, profileId: null, sessionToken: null, todaySummary: null, summaryStatus: 'idle' }),
      setBackendUrl: (url) => set({ backendUrl: url && url.trim() ? url.trim().replace(/\/+$/, '') : null }),
      setTodaySummary: (s) => set({ todaySummary: s }),

      refreshToday: async () => {
        if (!get().profileId) return;
        const seq = ++refreshSeq;
        set((s) => ({ summaryStatus: s.todaySummary ? s.summaryStatus : 'loading', summaryError: null }));
        try {
          const summary = await api.logs.summary(todayKey());
          if (seq === refreshSeq) set({ todaySummary: summary, summaryStatus: 'ready' });
        } catch (err) {
          if (seq === refreshSeq) set({ summaryStatus: 'error', summaryError: errorMessage(err) });
        }
      },

      pushToast: (t) => {
        const id = toastSeq++;
        const toast: Toast = { id, kind: t.kind ?? 'info', durationMs: t.durationMs ?? (t.action ? 5000 : 2800), message: t.message, action: t.action };
        set((s) => ({ toasts: [...s.toasts.slice(-2), toast] }));
        return id;
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
      toastError: (err) => {
        get().pushToast({ message: errorMessage(err), kind: 'error', durationMs: 4000 });
      },
    }),
    {
      name: 'kilo-identity',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ squadCode: s.squadCode, profileId: s.profileId, backendUrl: s.backendUrl }),
      onRehydrateStorage: () => (state) => state?.setHydrated(),
    },
  ),
);
