/** Physique: weight + waist logger, 7-day moving average over raw points, kg/week rate, phase switcher. */
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { PHASES, type Phase, type PhysiqueResponse } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { useStore } from '@/lib/store';
import { haptic } from '@/lib/haptics';
import { PHASE_LABELS, PHASE_RATE_HINT } from '@/lib/labels';
import { space, useAccents } from '@/lib/theme';
import { displayLength, displayWeight, fmt, kgToLb, lengthUnit, parseLengthToCm, parseWeightToKg, shortDate, todayKey, weightUnit } from '@/lib/units';
import { Card } from '@/components/Card';
import { LineChart } from '@/components/Charts';
import { Button, Chip, EmptyState, ErrorState, Field, Header, Num, Row, Screen, SectionLabel, SkeletonCard, Txt } from '@/components/ui';

const dayIndex = (key: string) => Math.round(new Date(`${key}T00:00:00Z`).getTime() / 86_400_000);

export default function Physique() {
  const accents = useAccents();
  const user = useStore((s) => s.activeUser);
  const units = user?.units ?? 'metric';
  const [data, setData] = useState<PhysiqueResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [saving, setSaving] = useState(false);
  const [phaseBusy, setPhaseBusy] = useState<Phase | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.analytics.physique());
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    const kg = parseWeightToKg(weight, units);
    if (kg === null || kg < 30 || kg > 300) {
      useStore.getState().pushToast({ kind: 'error', message: `Enter weight in ${weightUnit(units)}` });
      return;
    }
    const cm = waist.trim() ? parseLengthToCm(waist, units) : null;
    if (waist.trim() && (cm === null || cm < 40 || cm > 200)) {
      useStore.getState().pushToast({ kind: 'error', message: `Enter waist in ${lengthUnit(units)}` });
      return;
    }
    setSaving(true);
    try {
      const res = await api.weight.log({ dateKey: todayKey(), weightKg: kg, waistCm: cm });
      haptic.success();
      useStore.getState().setUser(res.user);
      setWeight('');
      setWaist('');
      useStore.getState().pushToast({ kind: 'success', message: `Logged ${displayWeight(kg, units)} ${weightUnit(units)}` });
      await Promise.all([load(), useStore.getState().refreshToday()]);
    } catch (err) {
      useStore.getState().toastError(err);
    } finally {
      setSaving(false);
    }
  };

  const switchPhase = async (phase: Phase) => {
    if (!user || phase === user.phase) return;
    setPhaseBusy(phase);
    try {
      const res = await api.users.update(user._id, { phase });
      haptic.success();
      useStore.getState().setUser(res.user);
      useStore.getState().pushToast({ kind: 'success', message: `${PHASE_LABELS[phase]} · ${res.user.targets.calories} kcal, ${res.user.targets.protein_g} g protein` });
      await Promise.all([load(), useStore.getState().refreshToday()]);
    } catch (err) {
      useStore.getState().toastError(err);
    } finally {
      setPhaseBusy(null);
    }
  };

  const conv = (kg: number) => (units === 'imperial' ? kgToLb(kg) : kg);
  const points = data?.points ?? [];
  const latestWaist = [...points].reverse().find((p) => p.waistCm !== null)?.waistCm ?? null;
  const ma = data?.movingAverage ?? [];
  const xLabels = points.length
    ? [points[0], points[Math.floor(points.length / 2)], points[points.length - 1]]
        .filter((p, i, arr) => arr.findIndex((q) => q.dateKey === p.dateKey) === i)
        .map((p) => ({ x: dayIndex(p.dateKey), label: shortDate(p.dateKey) }))
    : [];

  return (
    <Screen
      header={<Header back title="Physique" subtitle="Weight trend" />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <Card title="Log today">
        <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Field label={`Weight (${weightUnit(units)})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder={displayWeight(user?.weightKg ?? null, units)} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={`Waist (${lengthUnit(units)})`} value={waist} onChangeText={setWaist} keyboardType="decimal-pad" placeholder="optional" />
          </View>
        </View>
        <Button label="Save weigh-in" onPress={() => void save()} loading={saving} disabled={!weight} style={{ marginTop: space.md }} />
        <Txt variant="caption" muted style={{ marginTop: space.sm }}>
          Re-logging today replaces today’s entry. Your latest weight updates your targets.
        </Txt>
      </Card>

      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!data && !error ? <SkeletonCard height={180} lines={2} /> : null}
      {data ? (
        points.length === 0 ? (
          <EmptyState icon="trending-up-outline" title="No weigh-ins yet" body="Weigh in each morning after the bathroom, before food. The 7-day average smooths water swings." />
        ) : (
          <>
            <Card title="Last 120 days">
              <LineChart
                color={accents.protein}
                unitLabel={weightUnit(units)}
                points={points.map((p) => ({ x: dayIndex(p.dateKey), y: conv(p.weightKg) }))}
                line={ma.map((p) => ({ x: dayIndex(p.dateKey), y: conv(p.value) }))}
                xLabels={xLabels}
              />
              <Txt variant="caption" muted style={{ marginTop: space.sm }}>
                Dots: daily weigh-ins · Line: 7-day moving average
              </Txt>
            </Card>
            <Card>
              <Row label="Latest" value={displayWeight(data.latest?.weightKg ?? null, units)} unit={weightUnit(units)} />
              <Row label="7-day average" value={displayWeight(ma[ma.length - 1]?.value ?? null, units)} unit={weightUnit(units)} />
              <Row
                label="Rate (14-day regression)"
                value={data.ratePerWeekKg === null ? '—' : `${data.ratePerWeekKg > 0 ? '+' : ''}${displayWeight(data.ratePerWeekKg, units, 2)}`}
                unit={`${weightUnit(units)}/wk`}
              />
              <Row label="Waist" value={displayLength(latestWaist, units)} unit={lengthUnit(units)} />
              <Txt variant="caption" muted style={{ marginTop: space.sm }}>{`Expected for ${PHASE_LABELS[data.phase].toLowerCase()}: ${PHASE_RATE_HINT[data.phase]}`}</Txt>
            </Card>
          </>
        )
      ) : null}

      <SectionLabel>Phase</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {PHASES.map((p) => (
          <Chip key={p} label={phaseBusy === p ? '…' : PHASE_LABELS[p]} selected={user?.phase === p} onPress={() => void switchPhase(p)} disabled={phaseBusy !== null} />
        ))}
      </View>
      {user ? (
        <Num variant="caption" muted>{`Targets: ${fmt(user.targets.calories)} kcal · P ${user.targets.protein_g} g · C ${user.targets.carbs_g} g · F ${user.targets.fat_g} g`}</Num>
      ) : null}
    </Screen>
  );
}
