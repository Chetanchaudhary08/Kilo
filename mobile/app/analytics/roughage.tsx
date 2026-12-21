/** Fiber: total vs target, soluble/insoluble ratio bar, 7D/30D chart, today's foods ranked by fiber. */
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import type { RoughageResponse } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { palette, space, useAccents } from '@/lib/theme';
import { MEAL_LABELS, fmt, shortDate, weekdayShort } from '@/lib/units';
import { Card } from '@/components/Card';
import { BarChart } from '@/components/Charts';
import { ProgressBar } from '@/components/ProgressBar';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyState, ErrorState, Header, Num, Screen, SectionLabel, SkeletonCard, Txt } from '@/components/ui';
import { useRouter } from 'expo-router';

export default function Roughage() {
  const accents = useAccents();
  const router = useRouter();
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [data, setData] = useState<RoughageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (r: '7d' | '30d') => {
    setError(null);
    try {
      setData(await api.analytics.roughage(r));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load(range);
  }, [range, load]);

  const today = data?.today;
  const sol = today?.soluble ?? null;
  const ins = today?.insoluble ?? null;
  const split = sol !== null && ins !== null && sol + ins > 0 ? Math.round((sol / (sol + ins)) * 100) : null;

  return (
    <Screen
      header={<Header back title="Roughage" subtitle="Fiber" />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load(range);
        setRefreshing(false);
      }}
    >
      {error && !data ? <ErrorState message={error} onRetry={() => void load(range)} /> : null}
      {!data && !error ? (
        <>
          <SkeletonCard lines={3} />
          <SkeletonCard height={160} lines={0} />
        </>
      ) : null}
      {data && today ? (
        <>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginBottom: space.lg }}>
              <Num variant="hero" color={accents.fiber}>
                {fmt(today.total, 1)}
              </Num>
              <Num muted>{`/ ${fmt(data.target.total)} g`}</Num>
            </View>
            <ProgressBar
              label="Soluble : insoluble"
              value={today.total}
              target={data.target.total}
              color={accents.fiber}
              segments={[
                { label: 'Soluble', value: sol, color: accents.fiberSoluble },
                { label: 'Insoluble', value: ins, color: accents.fiber },
              ]}
            />
            <Txt variant="caption" muted style={{ marginTop: space.md }}>
              {split === null
                ? 'Soluble/insoluble split unknown for today’s foods.'
                : `Soluble is ${split}% of your fiber (target 30%). ${split < 25 ? 'Add oats, chia, flax or fruit for soluble fiber.' : split > 40 ? 'Add whole grains, dal and veg for insoluble fiber.' : 'Good balance.'}`}
            </Txt>
          </Card>

          <SegmentedControl
            options={[
              { value: '7d', label: '7D' },
              { value: '30d', label: '30D' },
            ]}
            value={range}
            onChange={(v) => setRange(v as '7d' | '30d')}
          />
          <Card title={`Daily fiber · avg ${fmt(data.averageTotal, 1)} g`}>
            <BarChart
              color={accents.fiber}
              target={data.target.total}
              labelEvery={range === '30d' ? 6 : 1}
              data={data.days.map((d) => ({
                key: d.dateKey,
                label: range === '30d' ? shortDate(d.dateKey) : weekdayShort(d.dateKey),
                value: d.total,
                stack: [
                  { value: d.soluble, color: accents.fiberSoluble },
                  { value: d.insoluble, color: accents.fiber },
                ],
              }))}
            />
          </Card>

          <SectionLabel>Today’s foods by fiber</SectionLabel>
          {data.todayFoods.length === 0 ? (
            <EmptyState icon="leaf-outline" title="No foods logged today" body="Rajma, chole, oats and chia are the cheapest fiber wins." actionLabel="Log a meal" onAction={() => router.push('/(tabs)/log')} />
          ) : (
            <Card padded={false}>
              {data.todayFoods.map((f, i) => (
                <View key={`${f.name}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, minHeight: 52, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: palette.line, gap: space.md }}>
                  <View style={{ flex: 1 }}>
                    <Txt numberOfLines={1}>{f.name}</Txt>
                    <Num variant="caption" muted>{`${MEAL_LABELS[f.mealType]} · ${fmt(f.grams)} g · sol ${fmt(f.fiber_soluble_g, 1)} / ins ${fmt(f.fiber_insoluble_g, 1)}`}</Num>
                  </View>
                  <Num weight="600" color={f.fiber_total_g === null ? palette.muted : accents.fiber}>
                    {`${fmt(f.fiber_total_g, 1)}${f.fiber_total_g === null ? '' : ' g'}`}
                  </Num>
                </View>
              ))}
            </Card>
          )}
        </>
      ) : null}
    </Screen>
  );
}
