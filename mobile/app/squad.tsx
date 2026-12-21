/** Squad leaderboard: today's protein/fiber/water % and creatine streak, ranked by average hit %. */
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { LeaderboardResponse } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { useStore } from '@/lib/store';
import { palette, radius, space, useAccents } from '@/lib/theme';
import { dateLabel } from '@/lib/units';
import { EmptyState, ErrorState, Header, Num, Screen, SkeletonCard, Txt } from '@/components/ui';

function Stat({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt variant="micro" muted>{label}</Txt>
        <Num variant="caption" weight="600">{`${pct}%`}</Num>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: palette.raised, overflow: 'hidden' }}>
        <View style={{ width: `${Math.min(100, pct)}%`, height: '100%', backgroundColor: color }} />
      </View>
    </View>
  );
}

export default function Squad() {
  const accents = useAccents();
  const squadCode = useStore((s) => s.squadCode);
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.squad.leaderboard());
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen
      header={<Header back title="Squad" subtitle={`${squadCode ?? ''}${data ? ` · ${dateLabel(data.dateKey)}` : ''}`} />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!data && !error ? (
        <>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </>
      ) : null}
      {data && data.entries.length <= 1 ? (
        <EmptyState icon="people-outline" title="Just you so far" body={`Share the squad code ${squadCode ?? ''} and the APK link in your group chat.`} />
      ) : null}
      {data?.entries.map((e, i) => (
        <View
          key={e.userId}
          accessibilityLabel={`Rank ${i + 1}, ${e.name}, ${e.avgHitPct} percent`}
          style={{ backgroundColor: palette.card, borderWidth: 1, borderColor: e.isMe ? palette.ink : palette.line, borderRadius: radius.card, padding: space.lg, gap: space.md }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Num variant="title" muted style={{ width: 28 }}>
              {i + 1}
            </Num>
            <View style={{ flex: 1 }}>
              <Txt variant="headline">{e.isMe ? `${e.name} (you)` : e.name}</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="flame-outline" size={13} color={palette.muted} />
                <Num variant="caption" muted>{`${e.creatineStreak}-day creatine streak`}</Num>
              </View>
            </View>
            <Num variant="title">{`${e.avgHitPct}%`}</Num>
          </View>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Stat label="Protein" pct={e.proteinPct} color={accents.protein} />
            <Stat label="Fiber" pct={e.fiberPct} color={accents.fiber} />
            <Stat label="Water" pct={e.waterPct} color={accents.water} />
          </View>
        </View>
      ))}
      {data && data.entries.length > 1 ? (
        <Txt variant="caption" muted>
          Rank = average of protein, fiber and water % (each capped at 100).
        </Txt>
      ) : null}
    </Screen>
  );
}
