/**
 * Dashboard: calorie ring, protein/carbs/fat/fiber bars (fiber split soluble/insoluble),
 * staple chips, collapsible meal sections with swipe-to-delete, daily insight.
 */
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { DaySummary, FoodItem, FoodLog, Staple } from '@/lib/types';
import { api } from '@/lib/api';
import { useStore } from '@/lib/store';
import { haptic } from '@/lib/haptics';
import { palette, space, useAccents } from '@/lib/theme';
import { dateLabel, fmt, sumNutrients, todayKey, zeroNutrients } from '@/lib/units';
import { Card } from '@/components/Card';
import { MacroRing } from '@/components/MacroRing';
import { ProgressBar } from '@/components/ProgressBar';
import { MealSection } from '@/components/MealSection';
import { Chip, EmptyState, ErrorState, Header, IconButton, Num, Screen, SectionLabel, Skeleton, SkeletonCard, Txt } from '@/components/ui';

const STAPLES: { staple: Staple; label: string }[] = [
  { staple: 'whey_scoop', label: '+1 whey' },
  { staple: 'eggs_4', label: '+4 eggs' },
  { staple: 'creatine_5g', label: '+5 g creatine' },
  { staple: 'water_500', label: '+500 mL water' },
];

/** Remove one item from a summary locally (optimistic delete). */
function withoutItem(s: DaySummary, logId: string, itemId: string): DaySummary {
  const meals = s.meals
    .map((m) => {
      const logs = m.logs
        .map((l) => {
          if (l._id !== logId) return l;
          const items = l.items.filter((i) => i._id !== itemId);
          return { ...l, items, totals: sumNutrients(items.map((i) => i.nutrients)) };
        })
        .filter((l) => l.items.length > 0);
      return { ...m, logs, totals: sumNutrients(logs.map((l) => l.totals)) };
    })
    .filter((m) => m.logs.length > 0);
  const totals = meals.length > 0 ? sumNutrients(meals.map((m) => m.totals)) : zeroNutrients();
  return { ...s, meals, totals, itemCount: Math.max(0, s.itemCount - 1) };
}

export default function Dashboard() {
  const router = useRouter();
  const accents = useAccents();
  const user = useStore((s) => s.activeUser);
  const summary = useStore((s) => s.todaySummary);
  const status = useStore((s) => s.summaryStatus);
  const summaryError = useStore((s) => s.summaryError);
  const refreshToday = useStore((s) => s.refreshToday);
  const [refreshing, setRefreshing] = useState(false);
  const [busyStaple, setBusyStaple] = useState<Staple | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshToday();
    }, [refreshToday]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshToday();
    setRefreshing(false);
  };

  const logStaple = async (staple: Staple) => {
    setBusyStaple(staple);
    const { pushToast, toastError } = useStore.getState();
    try {
      const res = await api.logs.quick({ staple, dateKey: todayKey() });
      haptic.success();
      await refreshToday();
      const kcal = res.calories === null ? '' : ` · ${fmt(res.calories)} kcal`;
      pushToast({
        kind: 'success',
        message: `${res.label}${kcal}`,
        durationMs: 5000,
        action: {
          label: 'Undo',
          onPress: async () => {
            try {
              if (res.kind === 'food' && res.log) await api.logs.remove(res.log._id);
              else if (res.hydrationEntryId) await api.hydration.removeEntry(res.hydrationEntryId);
              haptic.light();
              await useStore.getState().refreshToday();
            } catch (err) {
              useStore.getState().toastError(err);
            }
          },
        },
      });
    } catch (err) {
      toastError(err);
    } finally {
      setBusyStaple(null);
    }
  };

  const deleteItem = async (log: FoodLog, item: FoodItem & { _id: string }) => {
    const { todaySummary, setTodaySummary, toastError, pushToast } = useStore.getState();
    if (!todaySummary) return;
    const previous = todaySummary;
    haptic.light();
    setTodaySummary(withoutItem(previous, log._id, item._id));
    try {
      await api.logs.removeItem(log._id, item._id);
      pushToast({ message: `Removed ${item.name}` });
      void refreshToday();
    } catch (err) {
      setTodaySummary(previous); // rollback
      toastError(err);
    }
  };

  const today = todayKey();
  const t = summary?.targets;
  const totals = summary?.totals;

  return (
    <Screen
      inTabs
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
      header={
        <Header
          subtitle={dateLabel(today)}
          title="Today"
          right={
            <View style={{ flexDirection: 'row' }}>
              <IconButton icon="people-outline" label="Squad leaderboard" onPress={() => router.push('/squad')} />
              <IconButton icon="person-circle-outline" label="Settings" size={28} onPress={() => router.push('/settings')} />
            </View>
          }
        />
      }
    >
      {!summary && status === 'error' ? <ErrorState message={summaryError ?? 'Could not load today'} onRetry={() => void refreshToday()} /> : null}

      {!summary && status !== 'error' ? (
        <>
          <View style={{ alignItems: 'center', paddingVertical: space.lg }}>
            <Skeleton height={208} width={208} radius={104} />
          </View>
          <SkeletonCard lines={4} />
          <SkeletonCard lines={2} />
        </>
      ) : null}

      {summary && t && totals ? (
        <>
          <View style={{ alignItems: 'center', paddingVertical: space.sm }}>
            <MacroRing eaten={totals.calories} target={t.calories} color={accents.protein} />
            <Num variant="caption" muted style={{ marginTop: space.sm }}>
              {`${summary.isTrainingDay ? 'Training day' : 'Rest day'} · ${user?.phase.replace('_', ' ') ?? ''}`}
            </Num>
          </View>

          <Card>
            <View style={{ gap: space.lg }}>
              <ProgressBar label="Protein" value={totals.protein_g} target={t.protein_g} color={accents.protein} />
              <ProgressBar label="Carbs" value={totals.carbs_g} target={t.carbs_g} color={accents.carbs} />
              <ProgressBar label="Fat" value={totals.fat_total_g} target={t.fat_g} color={accents.fat} />
              <ProgressBar
                label="Fiber"
                value={totals.fiber_total_g}
                target={t.fiber_g}
                color={accents.fiber}
                segments={[
                  { label: 'Soluble', value: totals.fiber_soluble_g, color: accents.fiberSoluble },
                  { label: 'Insoluble', value: totals.fiber_insoluble_g, color: accents.fiber },
                ]}
              />
            </View>
          </Card>

          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Ionicons name="water" size={16} color={accents.water} />
                <Num weight="600">{`${fmt(summary.hydration.water_ml / 1000, 2)} / ${fmt(t.water_ml / 1000, 1)} L`}</Num>
              </View>
              <Num variant="caption" muted>
                {`Creatine ${fmt(summary.hydration.creatine_g)} g · Caffeine ${fmt(summary.hydration.caffeine_mg)} mg`}
              </Num>
            </View>
          </Card>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} style={{ marginHorizontal: -space.lg }} contentInset={{ left: space.lg, right: space.lg }}>
            <View style={{ width: space.lg - space.sm }} />
            {STAPLES.map((s) => (
              <Chip key={s.staple} label={busyStaple === s.staple ? '…' : s.label} onPress={() => void logStaple(s.staple)} disabled={busyStaple !== null} />
            ))}
            <View style={{ width: space.lg - space.sm }} />
          </ScrollView>

          {summary.insight ? (
            <View style={{ flexDirection: 'row', gap: space.sm, paddingVertical: space.sm }}>
              <Ionicons name="sparkles" size={14} color={palette.muted} style={{ marginTop: 3 }} />
              <Txt muted style={{ flex: 1 }} num>
                {summary.insight}
              </Txt>
            </View>
          ) : null}

          <SectionLabel right={<Num variant="caption" muted>{`${summary.itemCount} items`}</Num>}>Meals</SectionLabel>
          {summary.meals.length === 0 ? (
            <EmptyState icon="restaurant-outline" title="Nothing logged yet" body="Describe a meal, snap a photo or scan a barcode." actionLabel="Log a meal" onAction={() => router.push('/(tabs)/log')} />
          ) : (
            summary.meals.map((m) => <MealSection key={m.mealType} meal={m} onDeleteItem={(l, i) => void deleteItem(l, i)} />)
          )}
          {summary.meals.length > 0 ? (
            <Txt variant="caption" muted align="center">
              Swipe an item left to delete
            </Txt>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
