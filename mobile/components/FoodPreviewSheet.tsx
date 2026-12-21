/**
 * Every food path ends here: per-item gram slider + numeric input, live-recalculated
 * nutrients, confidence badge, "~" marker on AI-estimated values, meal-type picker, Save.
 */
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import { MEAL_TYPES, type FoodItem, type FoodLog, type MealType, type NutrientKey } from '@/lib/types';
import { api } from '@/lib/api';
import { useStore } from '@/lib/store';
import { haptic } from '@/lib/haptics';
import { palette, radius, space, useAccents, TOUCH } from '@/lib/theme';
import { DASH, MEAL_LABELS, defaultMealType, fmt, nutrientsForGrams, sumNutrients, todayKey } from '@/lib/units';
import { Sheet } from './Sheet';
import { Button, Chip, IconButton, Num, Txt } from './ui';

interface Draft {
  key: string;
  item: FoodItem;
  grams: number;
  text: string;
}

const round5 = (v: number) => Math.max(0, Math.round(v / 5) * 5);

function confidenceLabel(c: number): { label: string; color: string } {
  if (c >= 0.8) return { label: 'High', color: palette.ink };
  if (c >= 0.5) return { label: 'Medium', color: palette.muted };
  return { label: 'Low', color: '#FF9F0A' };
}

const SOURCE_LABEL: Record<FoodItem['metadata']['source'], string> = {
  seed: 'KILO database',
  off: 'Open Food Facts',
  ai_text: 'AI estimate',
  ai_photo: 'AI photo estimate',
  recipe: 'Recipe',
  manual: 'Manual',
};

function Macro({ label, value, unit, estimated, color }: { label: string; value: number | null; unit: string; estimated: boolean; color?: string }) {
  return (
    <View style={{ minWidth: 56 }}>
      <Txt variant="micro" muted>
        {label}
      </Txt>
      <Num weight="600" color={color}>
        {value === null ? DASH : `${fmt(value, value < 10 ? 1 : 0)}${unit}`}
        {estimated && value !== null ? <Txt variant="caption" muted>~</Txt> : null}
      </Num>
    </View>
  );
}

export function FoodPreviewSheet({
  visible,
  items,
  initialMealType,
  title = 'Review & log',
  onClose,
  onSaved,
}: {
  visible: boolean;
  items: FoodItem[];
  initialMealType?: MealType;
  title?: string;
  onClose: () => void;
  onSaved?: (log: FoodLog) => void;
}) {
  const accents = useAccents();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [mealType, setMealType] = useState<MealType>(initialMealType ?? defaultMealType());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setDrafts(items.map((item, i) => ({ key: `${i}-${item.name}`, item, grams: item.grams, text: String(Math.round(item.grams)) })));
      setMealType(initialMealType ?? defaultMealType());
    }
  }, [visible, items, initialMealType]);

  const computed = useMemo(() => drafts.map((d) => nutrientsForGrams(d.item.per100g, d.grams)), [drafts]);
  const totals = useMemo(() => sumNutrients(computed), [computed]);

  const update = (key: string, grams: number, text?: string) =>
    setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, grams, text: text ?? String(Math.round(grams)) } : d)));

  const save = async () => {
    const kept = drafts.filter((d) => d.grams > 0);
    if (kept.length === 0) return;
    setSaving(true);
    const { refreshToday, pushToast, toastError } = useStore.getState();
    try {
      const { log } = await api.logs.create({
        dateKey: todayKey(),
        mealType,
        items: kept.map((d) => ({
          name: d.item.name,
          grams: d.grams,
          servings: d.item.grams > 0 ? Math.round(((d.item.servings * d.grams) / d.item.grams) * 10) / 10 : d.item.servings,
          foodKey: d.item.foodKey,
          per100g: d.item.per100g,
          metadata: d.item.metadata,
        })),
      });
      haptic.success();
      onSaved?.(log);
      onClose();
      await refreshToday();
      pushToast({
        kind: 'success',
        message: `Logged ${kept.length === 1 ? kept[0].item.name : `${kept.length} items`} · ${fmt(log.totals.calories)} kcal`,
        durationMs: 5000,
        action: {
          label: 'Undo',
          onPress: async () => {
            try {
              await api.logs.remove(log._id);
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
      setSaving(false);
    }
  };

  const est = (d: Draft, k: NutrientKey) => d.item.metadata.estimatedFields.includes(k);

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt variant="title">{title}</Txt>
          <IconButton icon="close" label="Close" onPress={onClose} />
        </View>
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-end' }}>
          <View>
            <Num variant="largeTitle">{fmt(totals.calories)}</Num>
            <Txt variant="micro" muted>
              kcal total
            </Txt>
          </View>
          <Macro label="Protein" value={totals.protein_g} unit="g" estimated={false} color={accents.protein} />
          <Macro label="Carbs" value={totals.carbs_g} unit="g" estimated={false} color={accents.carbs} />
          <Macro label="Fat" value={totals.fat_total_g} unit="g" estimated={false} />
          <Macro label="Fiber" value={totals.fiber_total_g} unit="g" estimated={false} color={accents.fiber} />
        </View>
      </View>

      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.md }} keyboardShouldPersistTaps="handled">
        {drafts.length === 0 ? (
          <Txt muted>No items left. Close and try again.</Txt>
        ) : (
          drafts.map((d, i) => {
            const n = computed[i];
            const conf = confidenceLabel(d.item.metadata.confidence_score);
            const max = Math.max(500, round5(d.item.grams * 3));
            return (
              <View key={d.key} style={{ borderWidth: 1, borderColor: palette.line, borderRadius: radius.inner, padding: space.md, gap: space.sm, backgroundColor: palette.bg }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <Txt variant="headline" numberOfLines={2}>
                      {d.item.name}
                    </Txt>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                      <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, borderWidth: 1, borderColor: palette.line }}>
                        <Txt variant="micro" color={conf.color}>
                          {`${conf.label} · ${Math.round(d.item.metadata.confidence_score * 100)}%`}
                        </Txt>
                      </View>
                      <Txt variant="caption" muted>
                        {SOURCE_LABEL[d.item.metadata.source]}
                      </Txt>
                    </View>
                  </View>
                  <IconButton
                    icon="trash-outline"
                    label={`Remove ${d.item.name}`}
                    color={palette.muted}
                    size={18}
                    onPress={() => {
                      haptic.light();
                      setDrafts((ds) => ds.filter((x) => x.key !== d.key));
                    }}
                  />
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <Slider
                    style={{ flex: 1, height: TOUCH }}
                    minimumValue={0}
                    maximumValue={max}
                    step={5}
                    value={Math.min(d.grams, max)}
                    onValueChange={(v: number) => update(d.key, v)}
                    minimumTrackTintColor={palette.ink}
                    maximumTrackTintColor={palette.line}
                    thumbTintColor={palette.ink}
                    accessibilityLabel={`${d.item.name} grams`}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: palette.line, borderRadius: radius.chip, paddingHorizontal: space.sm, minHeight: TOUCH }}>
                    <TextInput
                      value={d.text}
                      keyboardType="decimal-pad"
                      selectionColor={palette.ink}
                      onChangeText={(t) => {
                        const v = Number.parseFloat(t.replace(',', '.'));
                        update(d.key, Number.isFinite(v) && v >= 0 ? Math.min(v, 5000) : 0, t);
                      }}
                      style={{ color: palette.ink, fontSize: 16, minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'], paddingVertical: 0 }}
                      accessibilityLabel={`${d.item.name} grams input`}
                    />
                    <Txt muted variant="caption">
                      {' g'}
                    </Txt>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Macro label="kcal" value={n.calories} unit="" estimated={est(d, 'calories')} />
                  <Macro label="Protein" value={n.protein_g} unit="g" estimated={est(d, 'protein_g')} />
                  <Macro label="Carbs" value={n.carbs_g} unit="g" estimated={est(d, 'carbs_g')} />
                  <Macro label="Fat" value={n.fat_total_g} unit="g" estimated={est(d, 'fat_total_g')} />
                  <Macro label="Fiber" value={n.fiber_total_g} unit="g" estimated={est(d, 'fiber_total_g')} />
                </View>
                {d.item.metadata.estimatedFields.length > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="sparkles-outline" size={12} color={palette.muted} />
                    <Txt variant="caption" muted>
                      {`~ estimated by AI (${d.item.metadata.estimatedFields.length} values)`}
                    </Txt>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      <View style={{ paddingHorizontal: space.lg, gap: space.md, paddingTop: space.sm }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {MEAL_TYPES.map((m) => (
            <Chip key={m} label={MEAL_LABELS[m]} selected={m === mealType} onPress={() => setMealType(m)} />
          ))}
        </ScrollView>
        <Button label={`Save to ${MEAL_LABELS[mealType]}`} icon="checkmark" onPress={save} loading={saving} disabled={drafts.every((d) => d.grams <= 0)} />
      </View>
    </Sheet>
  );
}
