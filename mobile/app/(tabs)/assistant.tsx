/** Assistant chat: history from the server, typing indicator, same command router as the pill. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, TextInput, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { ChatMessageDTO } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { useAIRouter } from '@/lib/useAIRouter';
import { palette, radius, space, TOUCH } from '@/lib/theme';
import { useKeyboardHeight } from '@/lib/keyboard';
import { Chip, EmptyState, ErrorState, Header, SkeletonCard, Txt, TAB_BAR_HEIGHT } from '@/components/ui';

function Dot({ delay }: { delay: number }) {
  const o = useSharedValue(0.3);
  useEffect(() => {
    o.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 300 }), withTiming(0.3, { duration: 300 })), -1));
  }, [delay, o]);
  const s = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: palette.ink }, s]} />;
}

function Typing() {
  return (
    <View accessibilityLabel="KILO is typing" style={{ flexDirection: 'row', gap: 5, paddingVertical: space.md, paddingHorizontal: space.lg, alignSelf: 'flex-start' }}>
      <Dot delay={0} />
      <Dot delay={150} />
      <Dot delay={300} />
    </View>
  );
}

const STARTERS = ['How much protein is left today?', 'Log 2 roti and dal for lunch', 'Best cheap fiber in the mess?', 'Open my grocery list'];

export default function Assistant() {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const { send, busy } = useAIRouter();
  const [messages, setMessages] = useState<ChatMessageDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<ChatMessageDTO>>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.ai.history();
      setMessages(res.messages);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (message: string) => {
    const m = message.trim();
    if (!m || busy) return;
    setText('');
    const local: ChatMessageDTO = { _id: `local-${Date.now()}`, role: 'user', content: m, intent: null, createdAt: new Date().toISOString() };
    setMessages((list) => [...(list ?? []), local]);
    const res = await send(m);
    const reply: ChatMessageDTO = res
      ? { _id: `local-r-${Date.now()}`, role: 'assistant', content: res.reply, intent: res.intent, createdAt: new Date().toISOString() }
      : { _id: `local-e-${Date.now()}`, role: 'assistant', content: 'I couldn’t reach the server. Try again in a moment.', intent: null, createdAt: new Date().toISOString() };
    setMessages((list) => [...(list ?? []), reply]);
  };

  // Inverted list: newest first.
  const data = messages ? [...messages].reverse() : [];

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: palette.bg, paddingTop: insets.top }}>
      <Header title="Coach" subtitle="Ask or command" />
      <View style={{ flex: 1, paddingHorizontal: space.lg }}>
        {error && !messages ? <ErrorState message={error} onRetry={() => void load()} /> : null}
        {!messages && !error ? <SkeletonCard lines={4} /> : null}
        {messages && messages.length === 0 && !busy ? (
          <View style={{ gap: space.md }}>
            <EmptyState icon="sparkles-outline" title="Ask KILO anything" body="Log food, check what’s left, change your phase, or jump to any screen. Use your keyboard mic to dictate." />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {STARTERS.map((s) => (
                <Chip key={s} label={s} onPress={() => void submit(s)} />
              ))}
            </View>
          </View>
        ) : null}
        {messages && messages.length > 0 ? (
          <FlatList
            ref={listRef}
            inverted
            data={data}
            keyExtractor={(m) => m._id}
            ListHeaderComponent={busy ? <Typing /> : null}
            contentContainerStyle={{ gap: space.sm, paddingVertical: space.md }}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) =>
              item.role === 'user' ? (
                <Animated.View entering={FadeIn.duration(150)} style={{ alignSelf: 'flex-end', maxWidth: '82%', backgroundColor: palette.raised, borderWidth: 1, borderColor: palette.line, borderRadius: radius.card, borderBottomRightRadius: 4, paddingHorizontal: space.md, paddingVertical: space.sm + 2 }}>
                  <Txt>{item.content}</Txt>
                </Animated.View>
              ) : (
                <Animated.View entering={FadeIn.duration(200)} style={{ alignSelf: 'flex-start', maxWidth: '90%', flexDirection: 'row', gap: space.sm, paddingVertical: space.xs }}>
                  <Ionicons name="sparkles" size={14} color={palette.muted} style={{ marginTop: 4 }} />
                  <View style={{ flexShrink: 1 }}>
                    <Txt num>{item.content}</Txt>
                    {item.intent && item.intent !== 'CHAT' && item.intent !== 'QUERY_STATS' ? (
                      <Txt variant="micro" muted style={{ marginTop: 2 }}>
                        {item.intent === 'LOG_FOOD' ? 'Logged' : item.intent === 'NAVIGATE' ? 'Opened' : 'Goal updated'}
                      </Txt>
                    ) : null}
                  </View>
                </Animated.View>
              )
            }
          />
        ) : null}
        {messages && messages.length === 0 && busy ? <Typing /> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: (keyboard > 0 ? keyboard : insets.bottom + TAB_BAR_HEIGHT) + space.sm, borderTopWidth: 1, borderTopColor: palette.line, backgroundColor: palette.bg }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Message KILO…"
          placeholderTextColor={palette.faint}
          selectionColor={palette.ink}
          multiline
          maxLength={1000}
          style={{ flex: 1, minHeight: TOUCH + 4, maxHeight: 120, borderRadius: radius.inner, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card, color: palette.ink, paddingHorizontal: space.md, paddingVertical: space.md, fontSize: 16 }}
          accessibilityLabel="Message"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          disabled={busy || !text.trim()}
          onPress={() => void submit(text)}
          style={({ pressed }) => ({ width: TOUCH + 4, height: TOUCH + 4, borderRadius: radius.inner, backgroundColor: palette.ink, alignItems: 'center', justifyContent: 'center', opacity: !text.trim() && !busy ? 0.35 : pressed ? 0.7 : 1 })}
        >
          {busy ? <ActivityIndicator color={palette.bg} /> : <Ionicons name="arrow-up" size={22} color={palette.bg} />}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
