import { useState } from 'react';
import { View } from 'react-native';
import { Pressable } from './Pressable';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import type { FoodItem, FoodLog, MealBreakdown } from '@/lib/types';
import { palette, radius, space, TOUCH, useAccents } from '@/lib/theme';
import { DASH, MEAL_LABELS, fmt } from '@/lib/units';
import { Num, Txt } from './ui';

type LogItem = FoodItem & { _id: string };

function ItemRow({ log, item, onDelete }: { log: FoodLog; item: LogItem; onDelete: (log: FoodLog, item: LogItem) => void }) {
  const accents = useAccents();
  const estimated = item.metadata.estimatedFields.length > 0;
  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={56}
      overshootRight={false}
      renderRightActions={(_progress, _drag, methods) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${item.name}`}
          onPress={() => {
            methods.close();
            onDelete(log, item);
          }}
          style={{ width: 88, backgroundColor: palette.danger, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="trash" size={18} color="#FFFFFF" />
          <Txt variant="caption" weight="600" color="#FFFFFF">
            Delete
          </Txt>
        </Pressable>
      )}
      onSwipeableOpen={(direction) => {
        // Full swipe left deletes directly.
        if (direction === 'right') onDelete(log, item);
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: TOUCH + 12, paddingHorizontal: space.lg, backgroundColor: palette.card, gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Txt numberOfLines={1}>{item.name}</Txt>
          <Num variant="caption" muted>
            {`${fmt(item.grams)} g · P ${fmt(item.nutrients.protein_g)} · Fib ${fmt(item.nutrients.fiber_total_g, 1)}${estimated ? ' · ~est' : ''}`}
          </Num>
        </View>
        <Num weight="600" color={item.nutrients.calories === null ? palette.muted : accents.protein}>
          {item.nutrients.calories === null ? DASH : fmt(item.nutrients.calories)}
        </Num>
      </View>
    </ReanimatedSwipeable>
  );
}

/** Collapsible meal group with swipe-to-delete items. */
export function MealSection({ meal, onDeleteItem, initiallyOpen = true }: { meal: MealBreakdown; onDeleteItem: (log: FoodLog, item: LogItem) => void; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const items = meal.logs.flatMap((l) => l.items.map((i) => ({ log: l, item: i })));
  return (
    <Animated.View layout={LinearTransition.duration(200)} style={{ backgroundColor: palette.card, borderColor: palette.line, borderWidth: 1, borderRadius: radius.card, overflow: 'hidden' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${MEAL_LABELS[meal.mealType]}, ${fmt(meal.totals.calories)} kilocalories`}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: TOUCH + 8, paddingHorizontal: space.lg, gap: space.sm, opacity: pressed ? 0.7 : 1 })}
      >
        <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={16} color={palette.muted} />
        <Txt variant="headline" style={{ flex: 1 }}>
          {MEAL_LABELS[meal.mealType]}
        </Txt>
        <Num variant="caption" muted>
          {`P ${fmt(meal.totals.protein_g)} g`}
        </Num>
        <Num weight="600">{`${fmt(meal.totals.calories)} kcal`}</Num>
      </Pressable>
      {open ? (
        <Animated.View entering={FadeIn.duration(180)}>
          {items.map(({ log, item }) => (
            <View key={item._id} style={{ borderTopWidth: 1, borderTopColor: palette.line }}>
              <ItemRow log={log} item={item} onDelete={onDeleteItem} />
            </View>
          ))}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
