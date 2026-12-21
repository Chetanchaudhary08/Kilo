import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Pressable } from './Pressable';
import { Ionicons } from '@expo/vector-icons';
import type { FoodSearchResult } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { palette, space, TOUCH } from '@/lib/theme';
import { fmt } from '@/lib/units';
import { Card } from './Card';
import { EmptyState, ErrorState, Field, Num, SkeletonCard, Txt } from './ui';

/** Debounced food search (seed DB → cache → Open Food Facts). */
export function FoodSearchList({ onPick, placeholder = 'Search foods — paneer, oats, amul…' }: { onPick: (r: FoodSearchResult) => void; placeholder?: string }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<FoodSearchResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const run = useCallback(async (query: string) => {
    const id = ++seq.current;
    if (query.trim().length < 2) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.foods.search(query.trim());
      if (id === seq.current) setResults(res.results);
    } catch (err) {
      if (id === seq.current) setError(errorMessage(err));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void run(q), 350);
    return () => clearTimeout(t);
  }, [q, run]);

  return (
    <View style={{ gap: space.md }}>
      <Field value={q} onChangeText={setQ} placeholder={placeholder} autoCorrect={false} returnKeyType="search" />
      {loading && !results ? <SkeletonCard lines={3} /> : null}
      {error ? <ErrorState message={error} onRetry={() => void run(q)} /> : null}
      {results && results.length === 0 && !loading ? <EmptyState icon="search-outline" title="No matches" body="Try a simpler name, or describe it in AI Text." /> : null}
      {results && results.length > 0 ? (
        <Card padded={false}>
          {results.map((r, i) => (
            <Pressable
              key={r.key}
              accessibilityRole="button"
              accessibilityLabel={`Add ${r.name}`}
              onPress={() => onPick(r)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TOUCH + 12, paddingHorizontal: space.lg, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: palette.line, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flex: 1 }}>
                <Txt numberOfLines={1}>{r.name}</Txt>
                <Num variant="caption" muted numberOfLines={1}>
                  {`${r.brand ? `${r.brand} · ` : ''}per 100 g: ${fmt(r.per100g.calories)} kcal · P ${fmt(r.per100g.protein_g, 1)} · fiber ${fmt(r.per100g.fiber_total_g, 1)}`}
                </Num>
              </View>
              <Txt variant="micro" muted>
                {r.source === 'seed' ? 'KILO' : r.source === 'off' ? 'OFF' : ''}
              </Txt>
              <Ionicons name="add-circle-outline" size={22} color={palette.ink} />
            </Pressable>
          ))}
        </Card>
      ) : null}
    </View>
  );
}
