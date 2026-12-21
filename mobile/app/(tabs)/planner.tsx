/** Weekly meal planner: week view, Generate, grocery checklist (optimistic toggles) with estimated cost. */
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { GroceryItem, MealPlan } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { useStore } from '@/lib/store';
import { haptic } from '@/lib/haptics';
import { palette, radius, space, TOUCH, useAccents } from '@/lib/theme';
import { MEAL_LABELS, addDaysKey, fmt, shortDate, todayKey, weekdayShort } from '@/lib/units';
import { Card } from '@/components/Card';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Button, Chip, EmptyState, ErrorState, Header, Num, Screen, SectionLabel, SkeletonCard, Txt } from '@/components/ui';

const BUDGETS = [150, 250, 400];

function mondayOf(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  return addDaysKey(key, wd === 0 ? -6 : 1 - wd);
}

export default function Planner() {
  const accents = useAccents();
  const user = useStore((s) => s.activeUser);
  const [week, setWeek] = useState(() => mondayOf(todayKey()));
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [vegetarian, setVegetarian] = useState(false);
  const [budget, setBudget] = useState(250);
  const [dayIdx, setDayIdx] = useState(() => {
    const wd = new Date().getDay();
    return wd === 0 ? 6 : wd - 1;
  });
  const [tab, setTab] = useState<'meals' | 'grocery'>('meals');

  const load = useCallback(async (w: string) => {
    setStatus((s) => (s === 'ready' ? s : 'loading'));
    setError(null);
    try {
      const res = await api.planner.get(w);
      setPlan(res.plan);
      setStatus('ready');
    } catch (err) {
      setError(errorMessage(err));
      setStatus('error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(week);
    }, [load, week]),
  );

  const generate = async () => {
    setGenerating(true);
    try {
      const res = await api.planner.generate({ weekStart: week, vegetarian, budgetINRPerDay: budget });
      haptic.success();
      setPlan(res.plan);
      useStore.getState().pushToast({ kind: 'success', message: res.plan?.generatedBy === 'ai' ? 'New AI plan ready' : 'Plan ready (built-in templates — AI unavailable)' });
    } catch (err) {
      useStore.getState().toastError(err);
    } finally {
      setGenerating(false);
    }
  };

  const toggle = async (item: GroceryItem) => {
    if (!plan) return;
    const prev = plan;
    haptic.light();
    setPlan({ ...plan, groceryList: plan.groceryList.map((g) => (g._id === item._id ? { ...g, checked: !g.checked } : g)) });
    try {
      await api.planner.toggleGrocery(item._id, !item.checked);
    } catch (err) {
      setPlan(prev); // rollback
      useStore.getState().toastError(err);
    }
  };

  const day = plan?.days[dayIdx];
  const remainingCost = plan ? plan.groceryList.filter((g) => !g.checked).reduce((s, g) => s + g.estCostINR, 0) : 0;
  const t = user?.targets;

  return (
    <Screen
      inTabs
      header={
        <Header
          title="Planner"
          subtitle={`Week of ${shortDate(week)}`}
          right={
            <View style={{ flexDirection: 'row' }}>
              <Pressable accessibilityLabel="Previous week" onPress={() => setWeek((w) => addDaysKey(w, -7))} style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="chevron-back" size={20} color={palette.ink} />
              </Pressable>
              <Pressable accessibilityLabel="Next week" onPress={() => setWeek((w) => addDaysKey(w, 7))} style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="chevron-forward" size={20} color={palette.ink} />
              </Pressable>
            </View>
          }
        />
      }
    >
      <Card>
        <View style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Chip label="Vegetarian" icon={vegetarian ? 'checkmark' : undefined} selected={vegetarian} onPress={() => setVegetarian((v) => !v)} />
            {BUDGETS.map((b) => (
              <Chip key={b} label={`₹${b}/day`} selected={budget === b} onPress={() => setBudget(b)} />
            ))}
          </View>
          <Button label={generating ? 'Building your week… (up to a minute)' : plan ? 'Regenerate week' : 'Generate week'} icon="sparkles" onPress={() => void generate()} loading={generating} />
        </View>
      </Card>

      {status === 'loading' && !plan ? <SkeletonCard lines={5} /> : null}
      {status === 'error' && !plan ? <ErrorState message={error ?? 'Could not load the plan'} onRetry={() => void load(week)} /> : null}
      {status === 'ready' && !plan ? (
        <EmptyState icon="calendar-outline" title="No plan for this week" body="Generate a high-protein, hostel-friendly week that hits your targets within ±10 %." />
      ) : null}

      {plan ? (
        <>
          <SegmentedControl
            options={[
              { value: 'meals', label: 'Meals' },
              { value: 'grocery', label: `Grocery · ₹${fmt(plan.groceryTotalINR)}` },
            ]}
            value={tab}
            onChange={(v) => setTab(v as 'meals' | 'grocery')}
          />

          {tab === 'meals' ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                {plan.days.map((d, i) => (
                  <Pressable
                    key={d.dateKey}
                    accessibilityRole="button"
                    accessibilityState={{ selected: i === dayIdx }}
                    onPress={() => setDayIdx(i)}
                    style={{ width: 52, minHeight: 60, borderRadius: radius.inner, borderWidth: 1, borderColor: i === dayIdx ? palette.ink : palette.line, backgroundColor: i === dayIdx ? palette.ink : palette.card, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Txt variant="micro" color={i === dayIdx ? palette.bg : palette.muted}>
                      {weekdayShort(d.dateKey)}
                    </Txt>
                    <Num variant="headline" color={i === dayIdx ? palette.bg : palette.ink}>
                      {d.dateKey.slice(8)}
                    </Num>
                  </Pressable>
                ))}
              </ScrollView>
              {day ? (
                <>
                  <Card>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      {[
                        { l: 'kcal', v: day.totals.calories, tg: t?.calories, c: palette.ink },
                        { l: 'Protein', v: day.totals.protein_g, tg: t?.protein_g, c: accents.protein },
                        { l: 'Carbs', v: day.totals.carbs_g, tg: t?.carbs_g, c: accents.carbs },
                        { l: 'Fat', v: day.totals.fat_total_g, tg: t?.fat_g, c: palette.ink },
                        { l: 'Fiber', v: day.totals.fiber_total_g, tg: t?.fiber_g, c: accents.fiber },
                      ].map((x) => (
                        <View key={x.l}>
                          <Txt variant="micro" muted>{x.l}</Txt>
                          <Num weight="600" color={x.c}>{fmt(x.v)}</Num>
                          <Num variant="caption" muted>{x.tg ? `/ ${fmt(x.tg)}` : ''}</Num>
                        </View>
                      ))}
                    </View>
                  </Card>
                  {day.meals.map((m, mi) => (
                    <Card key={`${m.mealType}-${mi}`} title={MEAL_LABELS[m.mealType]} right={<Num variant="caption" muted>{`${fmt(m.items.reduce((s, i) => s + (i.nutrients.calories ?? 0), 0))} kcal`}</Num>}>
                      <Txt variant="headline" style={{ marginBottom: space.sm }}>
                        {m.name}
                      </Txt>
                      {m.items.map((it) => (
                        <View key={it.foodKey} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 28, alignItems: 'center' }}>
                          <Txt muted style={{ flex: 1 }} numberOfLines={1}>
                            {it.name}
                          </Txt>
                          <Num muted>{`${fmt(it.grams)} g · P ${fmt(it.nutrients.protein_g)}`}</Num>
                        </View>
                      ))}
                    </Card>
                  ))}
                </>
              ) : null}
              <Txt variant="caption" muted align="center">
                {plan.generatedBy === 'ai' ? 'Generated by AI, then scaled to your targets.' : 'Built from KILO templates and scaled to your targets.'}
              </Txt>
            </>
          ) : (
            <>
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <View>
                    <Txt variant="micro" muted>Est. total</Txt>
                    <Num variant="title">{`₹${fmt(plan.groceryTotalINR)}`}</Num>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt variant="micro" muted>Still to buy</Txt>
                    <Num variant="title">{`₹${fmt(remainingCost)}`}</Num>
                  </View>
                </View>
              </Card>
              <SectionLabel>{`${plan.groceryList.filter((g) => g.checked).length}/${plan.groceryList.length} checked`}</SectionLabel>
              <Card padded={false}>
                {plan.groceryList.map((g, i) => (
                  <Pressable
                    key={g._id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: g.checked }}
                    accessibilityLabel={g.name}
                    onPress={() => void toggle(g)}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: TOUCH + 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: palette.line, opacity: pressed ? 0.6 : 1 })}
                  >
                    <Ionicons name={g.checked ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={g.checked ? accents.good : palette.muted} />
                    <Txt style={{ flex: 1, textDecorationLine: g.checked ? 'line-through' : 'none' }} color={g.checked ? palette.muted : palette.ink}>
                      {g.name}
                    </Txt>
                    <Num muted>{`${fmt(g.qty, 1)} ${g.unit}`}</Num>
                    <Num weight="600" style={{ minWidth: 48, textAlign: 'right' }}>{`₹${fmt(g.estCostINR)}`}</Num>
                  </Pressable>
                ))}
              </Card>
              <Txt variant="caption" muted>
                Mess items (thali, idli, dosa, sambar, paratha) aren’t on the list — they’re prepaid.
              </Txt>
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}
