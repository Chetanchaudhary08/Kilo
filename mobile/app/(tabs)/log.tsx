/**
 * Multimodal logger: AI Text | Photo | Barcode | Search | Hydration.
 * Reads the `mode` route param. Every food path ends in FoodPreviewSheet.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { HYDRATION_TYPES, LOG_MODES, type FoodItem, type HydrationDay, type HydrationType, type LogMode, type MealType } from '@/lib/types';
import { api, errorMessage } from '@/lib/api';
import { useStore } from '@/lib/store';
import { haptic } from '@/lib/haptics';
import { itemFromSearch } from '@/lib/foodItems';
import { palette, radius, space, TOUCH, useAccents } from '@/lib/theme';
import { DASH, fmt, todayKey } from '@/lib/units';
import { Card } from '@/components/Card';
import { FoodPreviewSheet } from '@/components/FoodPreviewSheet';
import { FoodSearchList } from '@/components/FoodSearchList';
import { ProgressBar } from '@/components/ProgressBar';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Button, Chip, EmptyState, ErrorState, Field, Header, IconButton, Num, Screen, SectionLabel, SkeletonCard, Txt } from '@/components/ui';

const MODE_OPTIONS: { value: LogMode; label: string }[] = [
  { value: 'text', label: 'AI Text' },
  { value: 'camera', label: 'Photo' },
  { value: 'barcode', label: 'Barcode' },
  { value: 'search', label: 'Search' },
  { value: 'hydration', label: 'Hydration' },
];

const isMode = (m: unknown): m is LogMode => typeof m === 'string' && (LOG_MODES as readonly string[]).includes(m);

interface Preview {
  items: FoodItem[];
  mealType?: MealType;
  title: string;
}

/* ------------------------------------------------------------------ */
/* AI text                                                             */
/* ------------------------------------------------------------------ */

function TextMode({ onPreview }: { onPreview: (p: Preview) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parse = async () => {
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.ai.parseMeal({ text: text.trim(), dateKey: todayKey() });
      onPreview({ items: res.items, mealType: res.mealType, title: 'Review meal' });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: space.md }}>
      <Field
        value={text}
        onChangeText={setText}
        multiline
        placeholder="2 roti, 1 katori dal tadka, paneer bhurji and a glass of milk"
        style={{ minHeight: 120, paddingTop: space.md, textAlignVertical: 'top', fontSize: 16 }}
        maxLength={2000}
      />
      <Txt variant="caption" muted>
        Mention katoris, rotis, scoops or grams. Oil and ghee are counted automatically.
      </Txt>
      {error ? <ErrorState message={error} onRetry={() => void parse()} /> : null}
      <Button label={busy ? 'Reading your meal…' : 'Parse meal'} icon="sparkles" onPress={() => void parse()} loading={busy} disabled={!text.trim()} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Photo                                                               */
/* ------------------------------------------------------------------ */

const MAX_EDGE = 1024;

async function toUploadBase64(asset: ImagePicker.ImagePickerAsset): Promise<{ base64: string; uri: string }> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  const longest = Math.max(asset.width, asset.height);
  if (longest > MAX_EDGE) {
    ctx.resize(asset.width >= asset.height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }
  const rendered = await ctx.renderAsync();
  const out = await rendered.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  if (!out.base64) throw new Error('Could not encode the photo');
  return { base64: out.base64, uri: out.uri };
}

function PhotoMode({ onPreview }: { onPreview: (p: Preview) => void }) {
  const [uri, setUri] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastAsset = useRef<ImagePicker.ImagePickerAsset | null>(null);

  const analyze = async (asset: ImagePicker.ImagePickerAsset) => {
    lastAsset.current = asset;
    setBusy(true);
    setError(null);
    try {
      const img = await toUploadBase64(asset);
      setUri(img.uri);
      const res = await api.ai.parseMeal({ imageBase64: img.base64, text: caption.trim() || undefined, dateKey: todayKey() });
      onPreview({ items: res.items, mealType: res.mealType, title: 'Review photo' });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const pick = async (source: 'camera' | 'library') => {
    setError(null);
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError('Camera permission is needed to photograph meals.');
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false };
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]) return;
    setUri(res.assets[0].uri);
    await analyze(res.assets[0]);
  };

  return (
    <View style={{ gap: space.md }}>
      {uri ? (
        <View style={{ borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: palette.line }}>
          <Image source={{ uri }} style={{ width: '100%', aspectRatio: 4 / 3 }} resizeMode="cover" accessibilityLabel="Meal photo" />
          {busy ? (
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', gap: space.sm }}>
              <ActivityIndicator color={palette.ink} />
              <Txt>Estimating portions…</Txt>
            </View>
          ) : null}
        </View>
      ) : (
        <EmptyState icon="camera-outline" title="Photograph your plate" body="Shoot from above with the whole thali in frame. A spoon or katori in the shot helps with scale." />
      )}
      <Field value={caption} onChangeText={setCaption} placeholder="Optional note, e.g. “extra ghee on the roti”" maxLength={300} />
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Button label="Take photo" icon="camera" onPress={() => void pick('camera')} disabled={busy} style={{ flex: 1 }} />
        <Button label="Gallery" icon="images-outline" variant="secondary" onPress={() => void pick('library')} disabled={busy} style={{ flex: 1 }} />
      </View>
      {error ? <ErrorState message={error} onRetry={() => (lastAsset.current ? void analyze(lastAsset.current) : void pick('camera'))} /> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Barcode                                                             */
/* ------------------------------------------------------------------ */

function BarcodeMode({ active, onPreview }: { active: boolean; onPreview: (p: Preview) => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const locked = useRef(false);

  const lookup = async (code: string) => {
    locked.current = true;
    setBusy(true);
    setError(null);
    setLastCode(code);
    try {
      const { result } = await api.foods.barcode(code);
      haptic.success();
      onPreview({ items: [itemFromSearch(result)], title: 'Review product' });
    } catch (err) {
      haptic.warning();
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      setTimeout(() => {
        locked.current = false;
      }, 1500);
    }
  };

  const onScan = (r: BarcodeScanningResult) => {
    if (locked.current || busy || !r.data) return;
    void lookup(r.data);
  };

  if (!permission) return <SkeletonCard height={240} lines={0} />;
  if (!permission.granted) {
    return <EmptyState icon="barcode-outline" title="Camera access needed" body="KILO scans barcodes with your camera. Nothing is recorded." actionLabel="Allow camera" onAction={() => void requestPermission()} />;
  }
  return (
    <View style={{ gap: space.md }}>
      <View style={{ borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: palette.line, height: 300, backgroundColor: palette.card }}>
        {active ? (
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={busy ? undefined : onScan}
          />
        ) : null}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: '72%', height: 110, borderRadius: radius.inner, borderWidth: 2, borderColor: busy ? palette.muted : palette.ink }} />
          <Txt variant="caption" style={{ marginTop: space.md }}>
            {busy ? 'Looking up…' : 'Point at the barcode'}
          </Txt>
        </View>
      </View>
      {error ? <ErrorState message={`${error}${lastCode ? ` (${lastCode})` : ''}`} onRetry={() => (lastCode ? void lookup(lastCode) : setError(null))} /> : null}
      <Txt variant="caption" muted>
        Packaged foods come from Open Food Facts and are cached for 90 days.
      </Txt>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Hydration                                                           */
/* ------------------------------------------------------------------ */

const HYD_LABEL: Record<HydrationType, string> = { water: 'Water', electrolyte: 'Electrolyte', caffeine: 'Caffeine', creatine: 'Creatine' };
const HYD_UNIT: Record<HydrationType, string> = { water: 'mL', electrolyte: 'mL', caffeine: 'mg', creatine: 'g' };
const QUICK_HYD: { type: HydrationType; amount: number; label: string }[] = [
  { type: 'water', amount: 250, label: '+250 mL' },
  { type: 'water', amount: 500, label: '+500 mL' },
  { type: 'water', amount: 750, label: '+750 mL' },
  { type: 'electrolyte', amount: 500, label: 'Electrolyte 500 mL' },
  { type: 'caffeine', amount: 100, label: 'Caffeine 100 mg' },
  { type: 'creatine', amount: 5, label: 'Creatine 5 g' },
];

function HydrationMode() {
  const accents = useAccents();
  const summary = useStore((s) => s.todaySummary);
  const [day, setDay] = useState<HydrationDay | null>(null);
  const [streak, setStreak] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<HydrationType>('water');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [d, s] = await Promise.all([api.hydration.get(todayKey()), api.hydration.creatineStreak()]);
      setDay(d);
      setStreak(s.streak);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async (t: HydrationType, value: number) => {
    if (!Number.isFinite(value) || value <= 0) return;
    setBusy(true);
    try {
      const d = await api.hydration.add({ dateKey: todayKey(), type: t, amount: value });
      haptic.success();
      setDay(d);
      setAmount('');
      if (t === 'creatine') setStreak((await api.hydration.creatineStreak()).streak);
      void useStore.getState().refreshToday();
    } catch (err) {
      useStore.getState().toastError(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (entryId: string) => {
    if (!day) return;
    const prev = day;
    setDay({ ...day, entries: day.entries.filter((e) => e._id !== entryId) });
    haptic.light();
    try {
      setDay(await api.hydration.removeEntry(entryId));
      void useStore.getState().refreshToday();
    } catch (err) {
      setDay(prev);
      useStore.getState().toastError(err);
    }
  };

  if (error && !day) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!day) return <SkeletonCard lines={3} />;
  const target = summary?.targets.water_ml ?? 3000;

  return (
    <View style={{ gap: space.md }}>
      <Card>
        <View style={{ gap: space.md }}>
          <ProgressBar label="Water" value={day.totals.water_ml} target={target} unit="mL" color={accents.water} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Num variant="caption" muted>{`Creatine ${fmt(day.totals.creatine_g)} g`}</Num>
            <Num variant="caption" muted>{`Caffeine ${fmt(day.totals.caffeine_mg)} mg`}</Num>
            <Num variant="caption" muted>{`Streak ${streak === null ? DASH : streak} d`}</Num>
          </View>
        </View>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {QUICK_HYD.map((q) => (
          <Chip key={q.label} label={q.label} onPress={() => void add(q.type, q.amount)} disabled={busy} />
        ))}
      </View>
      <SectionLabel>Custom</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {HYDRATION_TYPES.map((t) => (
          <Chip key={t} label={HYD_LABEL[t]} selected={type === t} onPress={() => setType(t)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={`Amount (${HYD_UNIT[type]})`} />
        </View>
        <Button label="Add" onPress={() => void add(type, Number.parseFloat(amount.replace(',', '.')))} disabled={busy || !amount} />
      </View>
      <SectionLabel>Today</SectionLabel>
      {day.entries.length === 0 ? (
        <EmptyState icon="water-outline" title="No drinks logged" body="Tap +500 mL after every meal and you’re most of the way there." />
      ) : (
        <Card padded={false}>
          {[...day.entries].reverse().map((e, i) => (
            <View key={e._id} style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, minHeight: TOUCH + 4, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: palette.line }}>
              <Txt style={{ flex: 1 }}>{HYD_LABEL[e.type]}</Txt>
              <Num muted>{`${fmt(e.amount)} ${HYD_UNIT[e.type]} · ${new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}</Num>
              <IconButton icon="close" label="Delete entry" color={palette.muted} size={18} onPress={() => void remove(e._id)} />
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

export default function LogScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<LogMode>(isMode(params.mode) ? params.mode : 'text');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [focused, setFocused] = useState(true);

  useEffect(() => {
    if (isMode(params.mode)) setMode(params.mode);
  }, [params.mode]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  return (
    <Screen inTabs header={<Header title="Log" />}>
      <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={(v) => setMode(v)} />
      <View style={{ height: space.sm }} />
      {mode === 'text' ? <TextMode onPreview={setPreview} /> : null}
      {mode === 'camera' ? <PhotoMode onPreview={setPreview} /> : null}
      {mode === 'barcode' ? <BarcodeMode active={focused && !preview} onPreview={setPreview} /> : null}
      {mode === 'search' ? <FoodSearchList onPick={(r) => setPreview({ items: [itemFromSearch(r)], title: 'Add food' })} /> : null}
      {mode === 'hydration' ? <HydrationMode /> : null}

      <FoodPreviewSheet
        visible={preview !== null}
        items={preview?.items ?? []}
        initialMealType={preview?.mealType}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </Screen>
  );
}
