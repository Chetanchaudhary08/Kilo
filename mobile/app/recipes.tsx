/** Recipes: builder (search → grams), live per-serving totals, servings stepper, squad sharing, 1-tap log. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Switch, TextInput, View } from 'react-native';
import type { Recipe, RecipeIngredient } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { useStore } from '@/lib/store';
import { haptic } from '@/lib/haptics';
import { palette, radius, space, TOUCH, useAccents } from '@/lib/theme';
import { defaultMealType, fmt, nutrientsForGrams, sumNutrients, todayKey } from '@/lib/units';
import { Card } from '@/components/Card';
import { FoodSearchList } from '@/components/FoodSearchList';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Button, EmptyState, ErrorState, Field, Header, IconButton, Num, Screen, SectionLabel, SkeletonCard, Txt } from '@/components/ui';

type Tab = 'mine' | 'squad' | 'new';

function RecipeCard({ r, mine, onLogged, onDeleted }: { r: Recipe; mine: boolean; onLogged: () => void; onDeleted: (id: string) => void }) {
  const accents = useAccents();
  const [busy, setBusy] = useState(false);
  const log = async () => {
    setBusy(true);
    try {
      const { log: created } = await api.recipes.log(r._id, { dateKey: todayKey(), mealType: defaultMealType(), servings: 1 });
      haptic.success();
      await useStore.getState().refreshToday();
      useStore.getState().pushToast({
        kind: 'success',
        message: `Logged ${r.name} · ${fmt(created.totals.calories)} kcal`,
        durationMs: 5000,
        action: {
          label: 'Undo',
          onPress: async () => {
            try {
              await api.logs.remove(created._id);
              await useStore.getState().refreshToday();
            } catch (err) {
              useStore.getState().toastError(err);
            }
          },
        },
      });
      onLogged();
    } catch (err) {
      useStore.getState().toastError(err);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    try {
      await api.recipes.remove(r._id);
      haptic.light();
      onDeleted(r._id);
    } catch (err) {
      useStore.getState().toastError(err);
    }
  };
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="headline" numberOfLines={1}>
            {r.name}
          </Txt>
          <Num variant="caption" muted>{`${mine ? (r.sharedWithSquad ? 'Shared' : 'Private') : `by ${r.ownerName}`} · ${r.servings} servings · ${r.ingredients.length} ingredients`}</Num>
          <Num variant="caption">
            <Num variant="caption" weight="600">{`${fmt(r.perServing.calories)} kcal`}</Num>
            <Num variant="caption" color={accents.protein}>{`  P ${fmt(r.perServing.protein_g)}`}</Num>
            <Num variant="caption" muted>{`  C ${fmt(r.perServing.carbs_g)}  F ${fmt(r.perServing.fat_total_g)}`}</Num>
            <Num variant="caption" color={accents.fiber}>{`  fib ${fmt(r.perServing.fiber_total_g, 1)}`}</Num>
          </Num>
        </View>
        {mine ? <IconButton icon="trash-outline" label={`Delete ${r.name}`} color={palette.muted} size={18} onPress={() => void remove()} /> : null}
        <Button label="Log 1" compact onPress={() => void log()} loading={busy} />
      </View>
    </Card>
  );
}

function Builder({ onSaved }: { onSaved: (r: Recipe) => void }) {
  const accents = useAccents();
  const [name, setName] = useState('');
  const [ingredients, setIngredients] = useState<(RecipeIngredient & { text: string })[]>([]);
  const [servings, setServings] = useState(1);
  const [shared, setShared] = useState(true);
  const [saving, setSaving] = useState(false);

  const total = useMemo(() => sumNutrients(ingredients.map((i) => nutrientsForGrams(i.per100g, i.grams))), [ingredients]);
  const per = useMemo(() => {
    const out = { ...total };
    for (const k of Object.keys(out) as (keyof typeof out)[]) {
      const v = out[k];
      out[k] = v === null ? null : v / servings;
    }
    return out;
  }, [total, servings]);

  const save = async () => {
    if (!name.trim() || ingredients.length === 0) return;
    setSaving(true);
    try {
      const { recipe } = await api.recipes.create({
        name: name.trim(),
        servings,
        sharedWithSquad: shared,
        ingredients: ingredients.filter((i) => i.grams > 0).map(({ text: _text, ...i }) => i),
      });
      haptic.success();
      useStore.getState().pushToast({ kind: 'success', message: `Saved ${recipe.name}` });
      setName('');
      setIngredients([]);
      setServings(1);
      onSaved(recipe);
    } catch (err) {
      useStore.getState().toastError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Bulk shake" maxLength={80} />
      <Card title="Per serving">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {[
            { l: 'kcal', v: per.calories, c: palette.ink },
            { l: 'Protein', v: per.protein_g, c: accents.protein },
            { l: 'Carbs', v: per.carbs_g, c: accents.carbs },
            { l: 'Fat', v: per.fat_total_g, c: palette.ink },
            { l: 'Fiber', v: per.fiber_total_g, c: accents.fiber },
          ].map((x) => (
            <View key={x.l}>
              <Txt variant="micro" muted>{x.l}</Txt>
              <Num variant="headline" color={x.c}>{fmt(x.v, x.l === 'Fiber' ? 1 : 0)}</Num>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.lg }}>
          <Txt>Servings</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: palette.line, borderRadius: radius.inner }}>
            <IconButton icon="remove" label="Fewer servings" onPress={() => setServings((s) => Math.max(1, s - 1))} />
            <Num variant="headline" style={{ minWidth: 28, textAlign: 'center' }}>{servings}</Num>
            <IconButton icon="add" label="More servings" onPress={() => setServings((s) => Math.min(50, s + 1))} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH }}>
          <Txt>Share with squad</Txt>
          <Switch value={shared} onValueChange={setShared} trackColor={{ true: palette.ink, false: palette.line }} thumbColor={shared ? palette.bg : palette.muted} />
        </View>
      </Card>

      <SectionLabel>{`Ingredients · ${fmt(ingredients.reduce((s, i) => s + i.grams, 0))} g total`}</SectionLabel>
      {ingredients.length > 0 ? (
        <Card padded={false}>
          {ingredients.map((ing, idx) => (
            <View key={`${ing.foodKey}-${idx}`} style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, minHeight: TOUCH + 8, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: palette.line, gap: space.sm }}>
              <Txt style={{ flex: 1 }} numberOfLines={1}>
                {ing.name}
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: palette.line, borderRadius: radius.chip, paddingHorizontal: space.sm, minHeight: 36 }}>
                <TextInput
                  value={ing.text}
                  keyboardType="decimal-pad"
                  selectionColor={palette.ink}
                  onChangeText={(t) => {
                    const v = Number.parseFloat(t.replace(',', '.'));
                    setIngredients((list) => list.map((x, j) => (j === idx ? { ...x, text: t, grams: Number.isFinite(v) && v > 0 ? Math.min(v, 5000) : 0 } : x)));
                  }}
                  style={{ color: palette.ink, minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'], paddingVertical: 0, fontSize: 15 }}
                  accessibilityLabel={`${ing.name} grams`}
                />
                <Txt variant="caption" muted>{' g'}</Txt>
              </View>
              <IconButton icon="close" label={`Remove ${ing.name}`} color={palette.muted} size={18} onPress={() => setIngredients((list) => list.filter((_, j) => j !== idx))} />
            </View>
          ))}
        </Card>
      ) : (
        <Txt variant="caption" muted>Search below and tap a food to add it.</Txt>
      )}
      <FoodSearchList
        placeholder="Add ingredient — oats, milk, whey…"
        onPick={(r) => {
          haptic.light();
          const g = r.servingSizes[0]?.grams ?? 100;
          setIngredients((list) => [...list, { name: r.name, grams: g, text: String(g), foodKey: r.key, per100g: r.per100g }]);
        }}
      />
      <Button label="Save recipe" icon="checkmark" onPress={() => void save()} loading={saving} disabled={!name.trim() || ingredients.length === 0} />
    </View>
  );
}

export default function Recipes() {
  const [tab, setTab] = useState<Tab>('mine');
  const [mine, setMine] = useState<Recipe[] | null>(null);
  const [squad, setSquad] = useState<Recipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.recipes.list();
      setMine(res.mine);
      setSquad(res.squad);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const list = tab === 'mine' ? mine : squad;

  return (
    <Screen
      header={<Header back title="Recipes" />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <SegmentedControl
        options={[
          { value: 'mine', label: `Mine${mine ? ` · ${mine.length}` : ''}` },
          { value: 'squad', label: `Squad${squad ? ` · ${squad.length}` : ''}` },
          { value: 'new', label: 'New' },
        ]}
        value={tab}
        onChange={(v) => setTab(v as Tab)}
      />
      {tab === 'new' ? (
        <Builder
          onSaved={(r) => {
            setMine((m) => [r, ...(m ?? [])]);
            setTab('mine');
          }}
        />
      ) : (
        <>
          {error && !list ? <ErrorState message={error} onRetry={() => void load()} /> : null}
          {!list && !error ? (
            <>
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
            </>
          ) : null}
          {list && list.length === 0 ? (
            tab === 'mine' ? (
              <EmptyState icon="flask-outline" title="No recipes yet" body="Build your shake or overnight oats once, log it in one tap forever." actionLabel="Create recipe" onAction={() => setTab('new')} />
            ) : (
              <EmptyState icon="people-outline" title="Nothing shared yet" body="Recipes your squad shares appear here." actionLabel="Share one of yours" onAction={() => setTab('new')} />
            )
          ) : null}
          {list?.map((r) => (
            <RecipeCard key={r._id} r={r} mine={tab === 'mine'} onLogged={() => undefined} onDeleted={(id) => setMine((m) => (m ?? []).filter((x) => x._id !== id))} />
          ))}
        </>
      )}
    </Screen>
  );
}
