/**
 * Settings: biometrics, phase, calorie override, kg/lbs (stored metric), monochrome,
 * PIN, backend URL override (validated via /health), switch profile, read-only targets.
 */
import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useRouter } from 'expo-router';
import { PHASES, SEXES, type Phase, type Sex, type UpdateUserRequest } from '@/lib/types';
import { api, errorMessage, normalizeBaseUrl } from '@/lib/api';
import { useStore } from '@/lib/store';
import { haptic } from '@/lib/haptics';
import { ACTIVITY_LEVELS, PHASE_LABELS, WEEKDAY_LETTERS, WEEKDAY_NAMES } from '@/lib/labels';
import { palette, space, TOUCH } from '@/lib/theme';
import { detectTimezone, fmt, lengthUnit, parseLengthToCm, parseWeightToKg, toInputLength, toInputWeight, weightUnit } from '@/lib/units';
import { Card } from '@/components/Card';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Button, Chip, Divider, Field, Header, Row, Screen, SectionLabel, Txt } from '@/components/ui';

export default function Settings() {
  const router = useRouter();
  const user = useStore((s) => s.activeUser);
  const backendUrl = useStore((s) => s.backendUrl);
  const squadCode = useStore((s) => s.squadCode);

  const [name, setName] = useState('');
  const [sex, setSex] = useState<Sex>('male');
  const [birthYear, setBirthYear] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [activity, setActivity] = useState(1.55);
  const [phase, setPhase] = useState<Phase>('maintain');
  const [trainingDays, setTrainingDays] = useState<number[]>([]);
  const [override, setOverride] = useState('');
  const [timezone, setTimezone] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [pin, setPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const [url, setUrl] = useState(backendUrl ?? process.env.EXPO_PUBLIC_API_URL ?? '');
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlMsg, setUrlMsg] = useState<string | null>(null);

  const units = user?.units ?? 'metric';

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setSex(user.sex);
    setBirthYear(String(user.birthYear));
    setHeight(toInputLength(user.heightCm, user.units));
    setWeight(toInputWeight(user.weightKg, user.units));
    setBodyFat(user.bodyFatPct === null ? '' : String(user.bodyFatPct));
    setActivity(user.activityLevel);
    setPhase(user.phase);
    setTrainingDays(user.trainingDays);
    setOverride(user.calorieOverride === null ? '' : String(user.calorieOverride));
    setTimezone(user.timezone);
    // Only re-seed the form when the profile or its unit system changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id, user?.units]);

  if (!user) return null;

  const patch = async (body: UpdateUserRequest, message?: string) => {
    const res = await api.users.update(user._id, body);
    useStore.getState().setUser(res.user);
    if (res.sessionToken) useStore.getState().setSessionToken(res.sessionToken);
    if (message) useStore.getState().pushToast({ kind: 'success', message });
    void useStore.getState().refreshToday();
    return res;
  };

  const saveProfile = async () => {
    setFormError(null);
    const heightCm = parseLengthToCm(height, units);
    const weightKg = parseWeightToKg(weight, units);
    const by = Number.parseInt(birthYear, 10);
    const bf = bodyFat.trim() ? Number.parseFloat(bodyFat) : null;
    const cal = override.trim() ? Number.parseInt(override, 10) : null;
    if (!name.trim()) return setFormError('Name can’t be empty.');
    if (!Number.isFinite(by)) return setFormError('Enter a valid birth year.');
    if (heightCm === null) return setFormError(`Enter height in ${lengthUnit(units)}.`);
    if (weightKg === null) return setFormError(`Enter weight in ${weightUnit(units)}.`);
    if (bf !== null && (!Number.isFinite(bf) || bf < 3 || bf > 60)) return setFormError('Body fat must be 3–60 %.');
    if (cal !== null && (!Number.isFinite(cal) || cal < 1000 || cal > 8000)) return setFormError('Calorie override must be 1000–8000, or empty for auto.');
    setSaving(true);
    try {
      await patch(
        { name: name.trim(), sex, birthYear: by, heightCm, weightKg, bodyFatPct: bf, activityLevel: activity, phase, trainingDays, calorieOverride: cal, timezone },
        'Profile saved · targets recalculated',
      );
      haptic.success();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const quick = async (body: UpdateUserRequest) => {
    try {
      await patch(body);
      haptic.select();
    } catch (err) {
      useStore.getState().toastError(err);
    }
  };

  const savePin = async (remove: boolean) => {
    if (!remove && !/^\d{4}$/.test(pin)) {
      useStore.getState().pushToast({ kind: 'error', message: 'PIN must be 4 digits' });
      return;
    }
    setPinBusy(true);
    try {
      await patch({ pin: remove ? null : pin }, remove ? 'PIN removed' : 'PIN set');
      if (remove) useStore.getState().setSessionToken(null);
      setPin('');
    } catch (err) {
      useStore.getState().toastError(err);
    } finally {
      setPinBusy(false);
    }
  };

  const saveUrl = async (reset: boolean) => {
    setUrlMsg(null);
    const envUrl = normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL ?? '');
    const target = reset ? envUrl : normalizeBaseUrl(url);
    if (!/^https?:\/\//.test(target)) {
      setUrlMsg('URL must start with https:// (or http:// on your LAN).');
      return;
    }
    setUrlBusy(true);
    try {
      const h = await api.health(target);
      if (!h.ok) {
        setUrlMsg('Server reachable but its database is down — not saved.');
        return;
      }
      useStore.getState().setBackendUrl(target === envUrl ? null : target);
      setUrl(target);
      setUrlMsg(`Connected · v${h.version}${h.ai.gemini ? ' · AI on' : ' · AI off'}`);
      haptic.success();
    } catch (err) {
      setUrlMsg(`Not saved: ${errorMessage(err)}`);
    } finally {
      setUrlBusy(false);
    }
  };

  const switchProfile = () => {
    useStore.getState().signOut();
    router.replace('/onboarding');
  };

  const t = user.targets;

  return (
    <Screen header={<Header back title="Settings" subtitle={`${user.name} · ${squadCode ?? ''}`} />}>
      <SectionLabel>Current targets</SectionLabel>
      <Card>
        <Row label="Calories" value={fmt(t.calories)} unit="kcal" />
        <Row label="Protein" value={fmt(t.protein_g)} unit="g" />
        <Row label="Carbs" value={fmt(t.carbs_g)} unit="g" />
        <Row label="Fat" value={fmt(t.fat_g)} unit="g" />
        <Row label="Fiber (soluble / insoluble)" value={`${fmt(t.fiber_g)} (${fmt(t.fiber_soluble_g)} / ${fmt(t.fiber_insoluble_g)})`} unit="g" />
        <Row label="Water rest / training" value={`${fmt(t.water_ml_rest / 1000, 1)} / ${fmt(t.water_ml_training / 1000, 1)}`} unit="L" />
        <Row label="Sodium limit" value={fmt(t.sodium_limit_mg)} unit="mg" />
        <Divider />
        <Row label="BMR" value={fmt(t.bmr)} unit="kcal" />
        <Row label="TDEE" value={fmt(t.tdee)} unit="kcal" />
        <Txt variant="caption" muted style={{ marginTop: space.xs }}>
          {t.formula === 'katch_mcardle' ? 'Katch-McArdle (uses your body fat %)' : 'Mifflin-St Jeor (add body fat % for Katch-McArdle)'}
          {user.calorieOverride !== null ? ' · calories manually overridden' : ''}
        </Txt>
      </Card>

      <SectionLabel>Display</SectionLabel>
      <Card>
        <View style={{ gap: space.md }}>
          <SegmentedControl
            options={[
              { value: 'metric', label: 'kg · cm' },
              { value: 'imperial', label: 'lb · in' },
            ]}
            value={user.units}
            onChange={(v) => void quick({ units: v as 'metric' | 'imperial' })}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH }}>
            <View style={{ flex: 1 }}>
              <Txt>Monochrome</Txt>
              <Txt variant="caption" muted>All accents in grayscale</Txt>
            </View>
            <Switch value={user.monochrome} onValueChange={(v) => void quick({ monochrome: v })} trackColor={{ true: palette.ink, false: palette.line }} thumbColor={user.monochrome ? palette.bg : palette.muted} />
          </View>
        </View>
      </Card>

      <SectionLabel>Body & goal</SectionLabel>
      <Card>
        <View style={{ gap: space.md }}>
          <Field label="Name" value={name} onChangeText={setName} maxLength={40} />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {SEXES.map((s) => (
              <Chip key={s} label={s === 'male' ? 'Male' : 'Female'} selected={sex === s} onPress={() => setSex(s)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Field label="Birth year" value={birthYear} onChangeText={setBirthYear} keyboardType="number-pad" maxLength={4} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={`Height (${lengthUnit(units)})`} value={height} onChangeText={setHeight} keyboardType="decimal-pad" />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Field label={`Weight (${weightUnit(units)})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Body fat %" value={bodyFat} onChangeText={setBodyFat} keyboardType="decimal-pad" placeholder="optional" />
            </View>
          </View>
          <Txt variant="micro" muted>Activity</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {ACTIVITY_LEVELS.map((a) => (
              <Chip key={a.value} label={`${a.label} · ${a.value}`} selected={activity === a.value} onPress={() => setActivity(a.value)} />
            ))}
          </View>
          <Txt variant="micro" muted>Phase</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {PHASES.map((p) => (
              <Chip key={p} label={PHASE_LABELS[p]} selected={phase === p} onPress={() => setPhase(p)} />
            ))}
          </View>
          <Txt variant="micro" muted>Training days</Txt>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {WEEKDAY_LETTERS.map((d, i) => {
              const on = trainingDays.includes(i);
              return (
                <Pressable
                  key={i}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={WEEKDAY_NAMES[i]}
                  onPress={() => setTrainingDays((td) => (on ? td.filter((x) => x !== i) : [...td, i].sort()))}
                  style={{ width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? palette.ink : palette.line, backgroundColor: on ? palette.ink : 'transparent' }}
                >
                  <Txt weight="600" color={on ? palette.bg : palette.muted}>
                    {d}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
          <Field label="Calorie override (kcal)" value={override} onChangeText={setOverride} keyboardType="number-pad" placeholder={`auto · ${t.calories}`} hint="Leave empty to use the calculated target." />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
            <Txt variant="caption" muted style={{ flex: 1 }}>{`Timezone: ${timezone}`}</Txt>
            <Button label="Detect" compact variant="secondary" onPress={() => setTimezone(detectTimezone())} />
          </View>
          {formError ? <Txt color={palette.danger}>{formError}</Txt> : null}
          <Button label="Save & recalculate" onPress={() => void saveProfile()} loading={saving} />
        </View>
      </Card>

      <SectionLabel>PIN</SectionLabel>
      <Card>
        <View style={{ gap: space.md }}>
          <Txt variant="caption" muted>{user.hasPin ? 'Your profile is PIN-protected.' : 'No PIN set — anyone with the squad code can open your profile.'}</Txt>
          <Field value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" secureTextEntry placeholder={user.hasPin ? 'New 4-digit PIN' : '4-digit PIN'} />
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Button label={user.hasPin ? 'Change PIN' : 'Set PIN'} onPress={() => void savePin(false)} loading={pinBusy} disabled={pin.length !== 4} style={{ flex: 1 }} variant="secondary" />
            {user.hasPin ? <Button label="Remove" variant="danger" onPress={() => void savePin(true)} disabled={pinBusy} /> : null}
          </View>
        </View>
      </Card>

      <SectionLabel>Server</SectionLabel>
      <Card>
        <View style={{ gap: space.md }}>
          <Field label="Backend URL" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://kilo.up.railway.app" />
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Button label="Test & save" variant="secondary" onPress={() => void saveUrl(false)} loading={urlBusy} style={{ flex: 1 }} />
            {backendUrl ? <Button label="Reset" variant="ghost" onPress={() => void saveUrl(true)} disabled={urlBusy} /> : null}
          </View>
          {urlMsg ? <Txt variant="caption" muted>{urlMsg}</Txt> : null}
          <Txt variant="caption" muted>{backendUrl ? 'Using a custom server.' : 'Using the server built into this APK.'}</Txt>
        </View>
      </Card>

      <View style={{ gap: space.md, marginTop: space.md }}>
        <Button label="Recipes" icon="flask-outline" variant="secondary" onPress={() => router.push('/recipes')} />
        <Button label="Squad leaderboard" icon="people-outline" variant="secondary" onPress={() => router.push('/squad')} />
        <Button label="Switch profile" icon="swap-horizontal" variant="ghost" onPress={switchProfile} />
      </View>
    </Screen>
  );
}
