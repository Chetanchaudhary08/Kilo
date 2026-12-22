/**
 * Onboarding: squad code (pre-filled from env) → profile list → tap to enter
 * (PIN pad if set) or "New profile" form. Timezone is auto-detected.
 */
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated';
import { PHASES, SEXES, type Phase, type PublicUser, type Sex, type UnitSystem } from '@/lib/types';
import { api, errorMessage, normalizeBaseUrl } from '@/lib/api';
import { useStore } from '@/lib/store';
import { haptic } from '@/lib/haptics';
import { useKeyboardHeight } from '@/lib/keyboard';
import { palette, radius, space, TOUCH } from '@/lib/theme';
import { detectTimezone, parseLengthToCm, parseWeightToKg, weightUnit, lengthUnit } from '@/lib/units';
import { ACTIVITY_LEVELS, PHASE_LABELS, WEEKDAY_LETTERS } from '@/lib/labels';
import { Card } from '@/components/Card';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Button, Chip, EmptyState, ErrorState, Field, IconButton, Num, SkeletonCard, Txt } from '@/components/ui';

type Step = 'squad' | 'profiles' | 'pin' | 'create';

/* ------------------------------------------------------------------ */
/* PIN pad                                                             */
/* ------------------------------------------------------------------ */

function PinPad({ name, onSubmit, onBack, busy, error }: { name: string; onSubmit: (pin: string) => void; onBack: () => void; busy: boolean; error: string | null }) {
  const [pin, setPin] = useState('');
  useEffect(() => {
    if (error) setPin('');
  }, [error]);
  const press = (d: string) => {
    if (busy) return;
    haptic.select();
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) onSubmit(next);
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return (
    <Animated.View entering={FadeInRight.duration(220)} style={{ gap: space.xl, alignItems: 'center' }}>
      <View style={{ alignSelf: 'stretch' }}>
        <IconButton icon="chevron-back" label="Back" onPress={onBack} />
      </View>
      <View style={{ alignItems: 'center', gap: space.sm }}>
        <Txt variant="title">{`Hi ${name}`}</Txt>
        <Txt muted>{busy ? 'Checking…' : 'Enter your 4-digit PIN'}</Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: space.lg }} accessibilityLabel={`${pin.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: error ? palette.danger : palette.ink, backgroundColor: i < pin.length ? palette.ink : 'transparent' }} />
        ))}
      </View>
      {error ? <Txt color={palette.danger}>{error}</Txt> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 3 * 84, gap: 0 }}>
        {keys.map((k, i) => (
          <View key={i} style={{ width: 84, height: 72, alignItems: 'center', justifyContent: 'center' }}>
            {k === '' ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={k === '⌫' ? 'Delete digit' : k}
                onPress={() => (k === '⌫' ? setPin((p) => p.slice(0, -1)) : press(k))}
                style={({ pressed }) => ({ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? palette.raised : 'transparent', borderWidth: k === '⌫' ? 0 : 1, borderColor: palette.line })}
              >
                {k === '⌫' ? <Ionicons name="backspace-outline" size={24} color={palette.ink} /> : <Num variant="title">{k}</Num>}
              </Pressable>
            )}
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ */
/* New profile form                                                    */
/* ------------------------------------------------------------------ */

function CreateProfile({ onCreated, onBack }: { onCreated: (u: PublicUser, token: string | null) => void; onBack: () => void }) {
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [sex, setSex] = useState<Sex>('male');
  const [birthYear, setBirthYear] = useState('2005');
  const [units, setUnits] = useState<UnitSystem>('metric');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [activity, setActivity] = useState(1.55);
  const [phase, setPhase] = useState<Phase>('clean_bulk');
  const [trainingDays, setTrainingDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timezone = useMemo(() => detectTimezone(), []);

  const submit = async () => {
    setError(null);
    const heightCm = parseLengthToCm(height, units);
    const weightKg = parseWeightToKg(weight, units);
    const by = Number.parseInt(birthYear, 10);
    const bf = bodyFat.trim() ? Number.parseFloat(bodyFat) : null;
    if (!name.trim()) return setError('Enter a name.');
    if (pin && !/^\d{4}$/.test(pin)) return setError('PIN must be exactly 4 digits (or leave it empty).');
    if (!Number.isFinite(by) || by < 1940 || by > new Date().getFullYear() - 12) return setError('Enter a valid birth year.');
    if (heightCm === null || heightCm < 100 || heightCm > 250) return setError(`Enter height in ${lengthUnit(units)}.`);
    if (weightKg === null || weightKg < 30 || weightKg > 300) return setError(`Enter weight in ${weightUnit(units)}.`);
    if (bf !== null && (!Number.isFinite(bf) || bf < 3 || bf > 60)) return setError('Body fat must be between 3 and 60 %.');
    setBusy(true);
    try {
      const res = await api.users.create({
        name: name.trim(),
        pin: pin || null,
        sex,
        birthYear: by,
        heightCm,
        weightKg,
        bodyFatPct: bf,
        activityLevel: activity,
        phase,
        trainingDays,
        units,
        timezone,
      });
      haptic.success();
      onCreated(res.user, res.sessionToken);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Animated.View entering={FadeInRight.duration(220)} style={{ gap: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -space.md }}>
        <IconButton icon="chevron-back" label="Back" onPress={onBack} />
        <Txt variant="title">New profile</Txt>
      </View>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Arjun" autoCapitalize="words" maxLength={40} />
      <Field label="PIN (optional)" value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 4))} placeholder="4 digits" keyboardType="number-pad" secureTextEntry hint="Protects your profile from squad mates. You’ll enter it each time you open the app." />

      <View style={{ gap: 6 }}>
        <Txt variant="micro" muted>Sex</Txt>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {SEXES.map((s) => (
            <Chip key={s} label={s === 'male' ? 'Male' : 'Female'} selected={sex === s} onPress={() => setSex(s)} />
          ))}
        </View>
      </View>

      <SegmentedControl
        options={[
          { value: 'metric', label: 'kg · cm' },
          { value: 'imperial', label: 'lb · in' },
        ]}
        value={units}
        onChange={(v) => setUnits(v as UnitSystem)}
      />
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Field label="Birth year" value={birthYear} onChangeText={setBirthYear} keyboardType="number-pad" maxLength={4} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={`Height (${lengthUnit(units)})`} value={height} onChangeText={setHeight} keyboardType="decimal-pad" placeholder={units === 'metric' ? '175' : '69'} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Field label={`Weight (${weightUnit(units)})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder={units === 'metric' ? '72' : '160'} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Body fat % (optional)" value={bodyFat} onChangeText={setBodyFat} keyboardType="decimal-pad" placeholder="15" />
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Txt variant="micro" muted>Activity</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {ACTIVITY_LEVELS.map((a) => (
            <Chip key={a.value} label={`${a.label} · ${a.value}`} selected={activity === a.value} onPress={() => setActivity(a.value)} />
          ))}
        </View>
        <Txt variant="caption" muted>{ACTIVITY_LEVELS.find((a) => a.value === activity)?.hint}</Txt>
      </View>

      <View style={{ gap: 6 }}>
        <Txt variant="micro" muted>Phase</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {PHASES.map((p) => (
            <Chip key={p} label={PHASE_LABELS[p]} selected={phase === p} onPress={() => setPhase(p)} />
          ))}
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Txt variant="micro" muted>Training days</Txt>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {WEEKDAY_LETTERS.map((d, i) => {
            const on = trainingDays.includes(i);
            return (
              <Pressable
                key={i}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]}
                onPress={() => setTrainingDays((t) => (on ? t.filter((x) => x !== i) : [...t, i].sort()))}
                style={{ width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? palette.ink : palette.line, backgroundColor: on ? palette.ink : 'transparent' }}
              >
                <Txt weight="600" color={on ? palette.bg : palette.muted}>
                  {d}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Txt variant="caption" muted>{`Timezone: ${timezone} (detected)`}</Txt>
      {error ? <Txt color={palette.danger}>{error}</Txt> : null}
      <Button label="Create profile" onPress={submit} loading={busy} />
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const router = useRouter();
  const params = useLocalSearchParams<{ profile?: string }>();
  const storedSquad = useStore((s) => s.squadCode);
  const backendUrl = useStore((s) => s.backendUrl);
  const [step, setStep] = useState<Step>('squad');
  const [code, setCode] = useState(storedSquad ?? process.env.EXPO_PUBLIC_SQUAD_CODE ?? '');
  const [users, setUsers] = useState<PublicUser[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PublicUser | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);
  const [showServer, setShowServer] = useState(false);
  const [serverUrl, setServerUrl] = useState(backendUrl ?? process.env.EXPO_PUBLIC_API_URL ?? '');
  const [serverMsg, setServerMsg] = useState<string | null>(null);

  const loadProfiles = async (squad: string) => {
    const c = squad.trim().toUpperCase();
    if (c.length < 3) {
      setError('Squad code is at least 3 characters.');
      return;
    }
    setLoading(true);
    setError(null);
    useStore.getState().setSquadCode(c);
    try {
      const res = await api.users.list(c);
      setUsers(res.users);
      setStep('profiles');
      return res.users;
    } catch (err) {
      setError(errorMessage(err));
      return undefined;
    } finally {
      setLoading(false);
    }
  };

  // Deep-link from the root gate: profile needs its PIN.
  useEffect(() => {
    if (params.profile && storedSquad) {
      void loadProfiles(storedSquad).then((list) => {
        const p = list?.find((u) => u._id === params.profile);
        if (p) {
          setSelected(p);
          setStep('pin');
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.profile]);

  const enter = (u: PublicUser, token: string | null) => {
    useStore.getState().signIn(u, token);
    router.replace('/(tabs)');
  };

  const pick = (u: PublicUser) => {
    haptic.light();
    if (u.hasPin) {
      setSelected(u);
      setPinError(null);
      setStep('pin');
    } else {
      enter(u, null);
    }
  };

  const verify = async (pin: string) => {
    if (!selected) return;
    setPinBusy(true);
    setPinError(null);
    try {
      const res = await api.users.verifyPin(selected._id, pin);
      haptic.success();
      enter(res.user, res.sessionToken);
    } catch (err) {
      haptic.warning();
      setPinError(errorMessage(err));
    } finally {
      setPinBusy(false);
    }
  };

  const saveServer = async () => {
    setServerMsg(null);
    const url = normalizeBaseUrl(serverUrl);
    if (!/^https?:\/\//.test(url)) return setServerMsg('URL must start with https://');
    try {
      const h = await api.health(url);
      if (!h.ok) return setServerMsg('Server is up but its database is down.');
      useStore.getState().setBackendUrl(url === normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL ?? '') ? null : url);
      setServerMsg('Connected ✓');
      setShowServer(false);
    } catch (err) {
      setServerMsg(errorMessage(err));
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ paddingTop: insets.top + space.xl, paddingBottom: (keyboard > 0 ? keyboard : insets.bottom) + space.xxxl, paddingHorizontal: space.lg, gap: space.xl }} keyboardShouldPersistTaps="handled">
      {step === 'squad' ? (
        <Animated.View entering={FadeIn.duration(250)} style={{ gap: space.xl }}>
          <View style={{ gap: space.sm, marginTop: space.xxxl }}>
            <Txt variant="hero">KILO</Txt>
            <Txt muted>Macros, fiber, micros and hydration for your squad.</Txt>
          </View>
          <Field label="Squad code" value={code} onChangeText={(t) => setCode(t.toUpperCase())} autoCapitalize="characters" autoCorrect={false} placeholder="IRONHOSTEL" onSubmitEditing={() => void loadProfiles(code)} returnKeyType="go" />
          {error ? <ErrorState message={error} onRetry={() => void loadProfiles(code)} /> : null}
          <Button label="Continue" onPress={() => void loadProfiles(code)} loading={loading} />
          <Pressable accessibilityRole="button" onPress={() => setShowServer((s) => !s)} style={{ minHeight: TOUCH, justifyContent: 'center' }}>
            <Txt variant="caption" muted>{showServer ? 'Hide server settings' : 'Server settings'}</Txt>
          </Pressable>
          {showServer ? (
            <View style={{ gap: space.md }}>
              <Field label="Backend URL" value={serverUrl} onChangeText={setServerUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://kilo.up.railway.app" />
              <Button label="Test & save" variant="secondary" onPress={() => void saveServer()} />
            </View>
          ) : null}
          {serverMsg ? <Txt variant="caption" muted>{serverMsg}</Txt> : null}
        </Animated.View>
      ) : null}

      {step === 'profiles' ? (
        <Animated.View entering={FadeInRight.duration(220)} style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -space.md }}>
            <IconButton icon="chevron-back" label="Back" onPress={() => setStep('squad')} />
            <View>
              <Txt variant="micro" muted>{`Squad ${useStore.getState().squadCode ?? ''}`}</Txt>
              <Txt variant="title">Who’s logging?</Txt>
            </View>
          </View>
          {loading && !users ? <SkeletonCard lines={2} /> : null}
          {users && users.length === 0 ? <EmptyState icon="people-outline" title="No profiles yet" body="Be the first in this squad." actionLabel="New profile" onAction={() => setStep('create')} /> : null}
          {users?.map((u) => (
            <Card key={u._id} onPress={() => pick(u)} accessibilityLabel={`Enter as ${u.name}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <View style={{ width: TOUCH, height: TOUCH, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt variant="headline">{u.name.slice(0, 1).toUpperCase()}</Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="headline">{u.name}</Txt>
                  <Num variant="caption" muted>{`${PHASE_LABELS[u.phase]} · ${u.targets.calories} kcal`}</Num>
                </View>
                <Ionicons name={u.hasPin ? 'lock-closed' : 'chevron-forward'} size={16} color={palette.muted} />
              </View>
            </Card>
          ))}
          {users && users.length > 0 ? <Button label="New profile" icon="add" variant="secondary" onPress={() => setStep('create')} /> : null}
        </Animated.View>
      ) : null}

      {step === 'pin' && selected ? <PinPad name={selected.name} onSubmit={(p) => void verify(p)} onBack={() => setStep('profiles')} busy={pinBusy} error={pinError} /> : null}

      {step === 'create' ? <CreateProfile onBack={() => setStep(users ? 'profiles' : 'squad')} onCreated={enter} /> : null}
    </ScrollView>
  );
}
