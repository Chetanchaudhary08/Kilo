/** Analytics hub: Roughage, Micros, Physique — each with today's headline number. */
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { MicrosResponse, PhysiqueResponse } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { useStore } from '@/lib/store';
import { palette, space, useAccents } from '@/lib/theme';
import { displayWeight, fmt, todayKey, weightUnit } from '@/lib/units';
import { Card } from '@/components/Card';
import { ErrorState, Header, Num, Screen, Skeleton, Txt } from '@/components/ui';

export default function AnalyticsHub() {
  const router = useRouter();
  const accents = useAccents();
  const user = useStore((s) => s.activeUser);
  const summary = useStore((s) => s.todaySummary);
  const [micros, setMicros] = useState<MicrosResponse | null>(null);
  const [physique, setPhysique] = useState<PhysiqueResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [m, p] = await Promise.all([api.analytics.micros(todayKey()), api.analytics.physique(), useStore.getState().refreshToday()]);
      setMicros(m);
      setPhysique(p);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const units = user?.units ?? 'metric';
  const fiber = summary?.totals.fiber_total_g ?? null;
  const fiberTarget = summary?.targets.fiber_g ?? user?.targets.fiber_g ?? 0;
  const known = micros?.rows.filter((r) => r.kind === 'target' && r.pct !== null) ?? [];
  const hit = known.filter((r) => (r.pct ?? 0) >= 100).length;
  const totalTargets = micros?.rows.filter((r) => r.kind === 'target').length ?? 10;
  const rate = physique?.ratePerWeekKg ?? null;

  return (
    <Screen
      inTabs
      header={<Header title="Analytics" />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      <Card title="Roughage" onPress={() => router.push('/analytics/roughage')}>
        {summary ? (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
            <Num variant="largeTitle" color={accents.fiber}>
              {fmt(fiber, 1)}
            </Num>
            <Num muted>{`/ ${fmt(fiberTarget)} g fiber today`}</Num>
          </View>
        ) : (
          <Skeleton height={40} width="60%" />
        )}
        <Num variant="caption" muted style={{ marginTop: 4 }}>
          {summary ? `Soluble ${fmt(summary.totals.fiber_soluble_g, 1)} g · Insoluble ${fmt(summary.totals.fiber_insoluble_g, 1)} g` : ' '}
        </Num>
      </Card>

      <Card title="Micros" onPress={() => router.push('/analytics/micros')}>
        {micros ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
              <Num variant="largeTitle">{known.length ? `${hit}/${totalTargets}` : '—'}</Num>
              <Txt muted>{known.length ? 'at 100 % RDA' : 'no micronutrient data yet'}</Txt>
            </View>
            <Num variant="caption" muted style={{ marginTop: 4 }} color={micros.naK.good === false ? palette.danger : undefined}>
              {`Na:K ${micros.naK.ratio === null ? '—' : micros.naK.ratio.toFixed(2)}${micros.naK.good === null ? '' : micros.naK.good ? ' · good' : ' · high'}`}
            </Num>
          </>
        ) : (
          <Skeleton height={40} width="50%" />
        )}
      </Card>

      <Card title="Physique" onPress={() => router.push('/analytics/physique')}>
        {physique ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
              <Num variant="largeTitle">{displayWeight(physique.latest?.weightKg ?? user?.weightKg ?? null, units)}</Num>
              <Txt muted>{weightUnit(units)}</Txt>
            </View>
            <Num variant="caption" muted style={{ marginTop: 4 }}>
              {rate === null
                ? physique.points.length < 2
                  ? 'Log weight on 2+ days for a trend'
                  : 'Need 2+ days in the last 14 for a rate'
                : `${rate > 0 ? '+' : ''}${displayWeight(rate, units, 2)} ${weightUnit(units)}/week (14-day trend)`}
            </Num>
          </>
        ) : (
          <Skeleton height={40} width="40%" />
        )}
      </Card>

      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Card title="Squad" onPress={() => router.push('/squad')} style={{ flex: 1 }}>
          <Txt muted>Leaderboard</Txt>
        </Card>
        <Card title="Recipes" onPress={() => router.push('/recipes')} style={{ flex: 1 }}>
          <Txt muted>Shakes & meals</Txt>
        </Card>
      </View>
    </Screen>
  );
}
