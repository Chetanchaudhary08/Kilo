/** Micros: % RDA grid (grey "—" for unknown), Na:K meter, 3 budget fixes from seeded foods. */
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import type { FoodItem, MicrosResponse, MicroFix } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { useStore } from '@/lib/store';
import { itemFromSearch } from '@/lib/foodItems';
import { palette, radius, space, useAccents } from '@/lib/theme';
import { DASH, fmt, todayKey } from '@/lib/units';
import { Card } from '@/components/Card';
import { FoodPreviewSheet } from '@/components/FoodPreviewSheet';
import { Button, EmptyState, ErrorState, Header, Num, Screen, SectionLabel, SkeletonCard, Txt } from '@/components/ui';

function NaKMeter({ ratio, good }: { ratio: number | null; good: boolean | null }) {
  const accents = useAccents();
  const max = 2.5;
  const pos = ratio === null ? null : Math.min(1, ratio / max);
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ height: 10, borderRadius: 5, flexDirection: 'row', overflow: 'hidden' }}>
        <View style={{ flex: 1 / max, backgroundColor: accents.good, opacity: 0.5 }} />
        <View style={{ flex: 1 - 1 / max, backgroundColor: palette.raised }} />
      </View>
      {pos !== null ? (
        <View style={{ position: 'absolute', top: -4, left: `${pos * 100}%`, marginLeft: -2, width: 4, height: 18, borderRadius: 2, backgroundColor: good ? palette.ink : palette.danger }} />
      ) : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt variant="caption" muted>0</Txt>
        <Txt variant="caption" muted style={{ position: 'absolute', left: `${(1 / max) * 100}%`, marginLeft: -8 }}>
          1.0
        </Txt>
        <Txt variant="caption" muted>{`${max}+`}</Txt>
      </View>
    </View>
  );
}

export default function Micros() {
  const router = useRouter();
  const accents = useAccents();
  const [data, setData] = useState<MicrosResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [preview, setPreview] = useState<FoodItem[] | null>(null);
  const [loadingFix, setLoadingFix] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.analytics.micros(todayKey()));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const logFix = async (fix: MicroFix) => {
    setLoadingFix(fix.foodKey);
    try {
      const { results } = await api.foods.search(fix.foodName);
      const r = results.find((x) => x.key === fix.foodKey) ?? results[0];
      if (!r) throw new Error('Food not found');
      setPreview([itemFromSearch(r, fix.grams)]);
    } catch (err) {
      useStore.getState().toastError(err);
    } finally {
      setLoadingFix(null);
    }
  };

  const anyKnown = data?.rows.some((r) => r.amount !== null) ?? false;

  return (
    <Screen
      header={<Header back title="Micros" subtitle="% of RDA · today" />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!data && !error ? <SkeletonCard lines={6} /> : null}
      {data ? (
        <>
          {!anyKnown ? <EmptyState icon="flask-outline" title="No micronutrient data yet" body="Log meals and KILO fills this grid. Unknown values show as —." actionLabel="Log a meal" onAction={() => router.push('/(tabs)/log')} /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {data.rows.map((r) => {
              const unknown = r.pct === null;
              const overLimit = r.kind === 'limit' && (r.pct ?? 0) > 100;
              const fill = unknown ? 0 : Math.min(1, (r.pct ?? 0) / 100);
              const color = overLimit ? palette.danger : r.kind === 'limit' ? palette.muted : (r.pct ?? 0) >= 100 ? accents.good : palette.ink;
              return (
                <View key={r.key} style={{ width: '48.5%', backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: radius.inner, padding: space.md, gap: 4 }}>
                  <Txt variant="micro" muted>
                    {r.kind === 'limit' ? `${r.label} · limit` : r.label}
                  </Txt>
                  <Num variant="title" color={unknown ? palette.faint : color}>
                    {unknown ? DASH : `${r.pct}%`}
                  </Num>
                  <Num variant="caption" muted>{`${fmt(r.amount, 1)} / ${fmt(r.reference, 1)} ${r.unit}`}</Num>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: palette.raised, overflow: 'hidden', marginTop: 2 }}>
                    <View style={{ width: `${fill * 100}%`, height: '100%', backgroundColor: color }} />
                  </View>
                </View>
              );
            })}
          </View>

          <Card title="Sodium : potassium">
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginBottom: space.md }}>
              <Num variant="largeTitle" color={data.naK.good === false ? palette.danger : palette.ink}>
                {data.naK.ratio === null ? DASH : data.naK.ratio.toFixed(2)}
              </Num>
              <Txt muted>{data.naK.ratio === null ? 'needs sodium + potassium data' : data.naK.good ? 'under 1.0 — good' : 'above 1.0 — eat more potassium'}</Txt>
            </View>
            <NaKMeter ratio={data.naK.ratio} good={data.naK.good} />
            <Num variant="caption" muted style={{ marginTop: space.md }}>{`Na ${fmt(data.naK.sodium_mg)} mg · K ${fmt(data.naK.potassium_mg)} mg`}</Num>
          </Card>

          <SectionLabel>Budget fixes</SectionLabel>
          {data.fixes.length === 0 ? (
            <EmptyState icon="checkmark-done-outline" title={anyKnown ? 'No big gaps' : 'Fixes appear once you log food'} body={anyKnown ? 'Every tracked micro you have data for is at or above RDA.' : undefined} />
          ) : (
            data.fixes.map((f) => (
              <Card key={f.nutrientKey}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt variant="micro" muted>{f.nutrientLabel}</Txt>
                    <Txt variant="headline">{`${f.foodName}`}</Txt>
                    <Num variant="caption" muted>{`${f.servingLabel} (${fmt(f.grams)} g) → ${fmt(f.amount, 1)} ${f.unit} · ${f.pctOfReference}% RDA${f.estCostINR === null ? '' : ` · ≈ ₹${f.estCostINR}`}`}</Num>
                  </View>
                  <Button label="Log" compact variant="secondary" onPress={() => void logFix(f)} loading={loadingFix === f.foodKey} />
                </View>
              </Card>
            ))
          )}
        </>
      ) : null}
      <FoodPreviewSheet
        visible={preview !== null}
        items={preview ?? []}
        onClose={() => setPreview(null)}
        onSaved={() => void load()}
      />
    </Screen>
  );
}
