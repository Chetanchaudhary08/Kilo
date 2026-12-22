import '../global.css';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, useRootNavigationState, useRouter, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useStore } from '@/lib/store';
import { api, errorMessage } from '@/lib/api';
import { palette, space } from '@/lib/theme';
import { AICommandPill } from '@/components/AICommandPill';
import { ToastHost } from '@/components/Toast';
import { Button, ErrorState, Txt } from '@/components/ui';

void SystemUI.setBackgroundColorAsync(palette.bg).catch(() => undefined);

type Boot = 'pending' | 'ready' | 'error';

/**
 * Root: providers, theme, toast host, floating AI pill, and the identity gate.
 * Restores the persisted profile → onboarding if missing or PIN session needed.
 */
function useBootstrap(): { boot: Boot; error: string | null; retry: () => void } {
  const hydrated = useStore((s) => s.hydrated);
  const profileId = useStore((s) => s.profileId);
  const activeUser = useStore((s) => s.activeUser);
  const router = useRouter();
  // router.replace before the navigator mounts is silently dropped in release builds.
  const navReady = Boolean(useRootNavigationState()?.key);
  const [boot, setBoot] = useState<Boot>('pending');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!hydrated || !navReady) return;
    let cancelled = false;
    const run = async () => {
      const { squadCode, sessionToken } = useStore.getState();
      if (!profileId || !squadCode) {
        setBoot('ready');
        router.replace('/onboarding');
        return;
      }
      if (activeUser) {
        setBoot('ready');
        return;
      }
      setBoot('pending');
      try {
        const { users } = await api.users.list(squadCode);
        if (cancelled) return;
        const me = users.find((u) => u._id === profileId);
        if (!me) {
          useStore.getState().signOut();
          setBoot('ready');
          router.replace('/onboarding');
          return;
        }
        if (me.hasPin && !sessionToken) {
          setBoot('ready');
          router.replace({ pathname: '/onboarding', params: { profile: me._id } } as Href);
          return;
        }
        useStore.getState().signIn(me, sessionToken);
        setBoot('ready');
      } catch (err) {
        if (cancelled) return;
        setError(errorMessage(err));
        setBoot('error');
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, navReady, profileId, attempt]);

  const retry = useCallback(() => {
    setError(null);
    setAttempt((a) => a + 1);
  }, []);
  return { boot, error, retry };
}

function Overlays() {
  const segments = useSegments();
  const activeUser = useStore((s) => s.activeUser);
  const first = segments[0] as string | undefined;
  const inTabs = first === '(tabs)';
  const onOnboarding = first === 'onboarding';
  const onAssistant = inTabs && (segments as string[])[1] === 'assistant';
  return (
    <>
      {activeUser && !onOnboarding && !onAssistant ? <AICommandPill inTabs={inTabs} /> : null}
      <ToastHost inTabs={inTabs && !onOnboarding} />
    </>
  );
}

function Gate() {
  const { boot, error, retry } = useBootstrap();
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack>
      {boot === 'ready' ? <Overlays /> : null}
      {boot !== 'ready' ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: palette.bg, justifyContent: 'center', padding: space.lg, gap: space.lg }}>
          {boot === 'pending' ? (
            <View style={{ alignItems: 'center', gap: space.md }}>
              <Txt variant="largeTitle">KILO</Txt>
              <ActivityIndicator color={palette.ink} />
            </View>
          ) : (
            <>
              <Txt variant="title">Can’t load your profile</Txt>
              <ErrorState message={error ?? 'Unknown error'} onRetry={retry} />
              <Button
                label="Change squad or server"
                variant="secondary"
                onPress={() => {
                  useStore.getState().signOut();
                  retry();
                  router.replace('/onboarding');
                }}
              />
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.bg }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Gate />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
