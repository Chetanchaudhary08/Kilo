import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, TextInput, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAIRouter } from '@/lib/useAIRouter';
import { palette, radius, space, TOUCH } from '@/lib/theme';
import { Sheet } from './Sheet';
import { Chip, Txt, TAB_BAR_HEIGHT, PILL_HEIGHT } from './ui';

const SUGGESTIONS = [
  'Log 4 boiled eggs and 1 scoop whey post workout',
  'How much protein is left today?',
  'Show my fiber',
  'Scan barcode',
  'Switch me to cut',
];

/** Floating command pill above the tab bar; opens a bottom input. */
export function AICommandPill({ inTabs }: { inTabs: boolean }) {
  const insets = useSafeAreaInsets();
  const { send, busy } = useAIRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (open) {
      setReply(null);
      const id = setTimeout(() => inputRef.current?.focus(), 250);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [open]);

  const submit = async (message: string) => {
    if (!message.trim() || busy) return;
    setReply(null);
    const res = await send(message);
    if (!res) return;
    setText('');
    if (res.intent === 'QUERY_STATS' || res.intent === 'CHAT') setReply(res.reply);
    else setOpen(false);
  };

  const bottom = insets.bottom + (inTabs ? TAB_BAR_HEIGHT : 0) + space.md;

  return (
    <>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom, alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask KILO or log food"
          onPress={() => setOpen(true)}
          style={({ pressed }) => ({
            height: PILL_HEIGHT,
            minWidth: 220,
            paddingHorizontal: space.lg + 2,
            borderRadius: radius.pill,
            backgroundColor: palette.raised,
            borderWidth: 1,
            borderColor: palette.line,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.sm,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Ionicons name="sparkles" size={16} color={palette.ink} />
          <Txt muted>Ask KILO or log food…</Txt>
        </Pressable>
      </View>

      <Sheet visible={open} onClose={() => setOpen(false)} maxHeight="70%">
        <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
          {reply ? (
            <Animated.View entering={FadeIn.duration(200)} style={{ flexDirection: 'row', gap: space.sm, paddingVertical: space.sm }}>
              <Ionicons name="sparkles" size={16} color={palette.ink} style={{ marginTop: 3 }} />
              <Txt style={{ flex: 1 }} num>
                {reply}
              </Txt>
            </Animated.View>
          ) : null}
          {!reply && !text ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm }}>
              {SUGGESTIONS.map((s) => (
                <Chip key={s} label={s} onPress={() => void submit(s)} disabled={busy} />
              ))}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
            <TextInput
              ref={inputRef}
              value={text}
              onChangeText={setText}
              placeholder="“2 roti, dal and paneer for lunch”"
              placeholderTextColor={palette.faint}
              selectionColor={palette.ink}
              multiline
              maxLength={1000}
              onSubmitEditing={() => void submit(text)}
              submitBehavior="submit"
              returnKeyType="send"
              style={{
                flex: 1,
                minHeight: TOUCH + 4,
                maxHeight: 120,
                borderRadius: radius.inner,
                borderWidth: 1,
                borderColor: palette.line,
                backgroundColor: palette.bg,
                color: palette.ink,
                paddingHorizontal: space.md,
                paddingVertical: space.md,
                fontSize: 16,
              }}
              accessibilityLabel="Command"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send"
              disabled={busy || !text.trim()}
              onPress={() => void submit(text)}
              style={({ pressed }) => ({
                width: TOUCH + 4,
                height: TOUCH + 4,
                borderRadius: radius.inner,
                backgroundColor: palette.ink,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: !text.trim() && !busy ? 0.35 : pressed ? 0.7 : 1,
              })}
            >
              {busy ? <ActivityIndicator color={palette.bg} /> : <Ionicons name="arrow-up" size={22} color={palette.bg} />}
            </Pressable>
          </View>
          <Txt variant="caption" muted>
            Tip: use your keyboard’s mic to dictate.
          </Txt>
        </View>
      </Sheet>
    </>
  );
}
