# KILO — Notes, Deployment & APK Guide

KILO is a private Android app for a small squad of athletes. It tracks calories, macros, fat breakdown, fiber ("roughage"), micronutrients, hydration and creatine, and bodyweight. It also has AI meal parsing and an AI command router.

```
backend/   Node 20 + Express 5 + TypeScript + Mongoose → MongoDB Atlas, deployed on Railway
mobile/    Expo SDK 54 + Expo Router (typed routes) + NativeWind v4 + Zustand → APK via EAS
scripts/   sync-types.mjs: generates mobile/lib/types.ts from backend/src/types
```

---

## 1. Deploy it (copy-paste steps)

You need: a GitHub account with this repo, Node 20+, and free accounts on MongoDB Atlas, Railway, Expo (EAS) and Google AI Studio (for `GEMINI_API_KEY`).

### 1.1 MongoDB Atlas (free M0 cluster)

1. Go to <https://cloud.mongodb.com> → **Create** → **M0 Free**. Pick any provider, and a region close to your Railway region (e.g. AWS Mumbai `ap-south-1`) → **Create Deployment**.
2. In the "Connect to Cluster0" dialog, **create a database user**:
   - Username: `kilo_app`
   - Password: click **Autogenerate** and copy it somewhere safe.
   - **Create Database User**.
3. Left sidebar → **Security → Network Access → Add IP Address → Allow access from anywhere** (`0.0.0.0/0`) → **Confirm**.
   > **Why:** Railway runs your container on shared infrastructure, and its outbound IP addresses aren't fixed on the free/hobby plans. Atlas would reject connections from any IP it doesn't know. Access is still protected by the DB username and password, and every connection is TLS-encrypted.
4. **Database → Connect → Drivers** → copy the connection string. It looks like:
   ```
   mongodb+srv://kilo_app:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
   ```
5. Replace `<db_password>` with the real password, and **insert the database name `kilo` before the `?`**:
   ```
   mongodb+srv://kilo_app:YOUR_PASSWORD@cluster0.abcde.mongodb.net/kilo?retryWrites=true&w=majority&appName=Cluster0
   ```
   This is your `MONGODB_URI`. If the password contains special characters (`@ : / ? # [ ]`), URL-encode them, or regenerate a password with letters and digits only.

### 1.2 Gemini API key

<https://aistudio.google.com/apikey> → **Create API key** → copy it. This is `GEMINI_API_KEY`. It lives only in Railway and never goes into the app.

### 1.3 Railway (backend)

1. <https://railway.com> → **New Project → Deploy from GitHub repo** → pick this repo (authorize the Railway GitHub app if asked).
2. Open the new service → **Settings**:
   - **Source → Root Directory:** `backend`
   - **Source → Branch:** `main`. Railway deploys whatever is on this branch. Use `developer` instead if you want a staging service.
   - **Config-as-code → Railway Config File:** `/backend/railway.json`. Railway does **not** look inside the root directory for this file automatically, so the absolute path is required. It sets the Dockerfile builder, the `/health` healthcheck, and restart-on-failure.
3. **Variables** tab → **Raw Editor** → paste and fill in:
   ```
   MONGODB_URI=mongodb+srv://kilo_app:YOUR_PASSWORD@cluster0.abcde.mongodb.net/kilo?retryWrites=true&w=majority&appName=Cluster0
   GEMINI_API_KEY=your-gemini-key
   GEMINI_MODEL=gemini-flash-lite-latest
   GEMINI_FALLBACK_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash,gemini-flash-latest,gemini-3.6-flash
   OPENAI_API_KEY=
   SQUAD_DEFAULT_CODE=IRONHOSTEL
   NODE_ENV=production
   ```
   - Gemini models are often busy (503 "high demand"), and Google retires old ones for new keys (404). The server tries `GEMINI_MODEL`, then each model in `GEMINI_FALLBACK_MODELS`, and skips a failing model for a minute. If AI calls start failing, check the Railway logs for `[ai] ... failed`, then swap in a model your key can use.
   - On the free Gemini tier, the "lite" models answer fastest and fail fast when busy, so they come first. The bigger models can stall for minutes, so each call is cut off after 10 s.
   - `OPENAI_API_KEY` is optional. It's a last-resort fallback after every Gemini model has failed; leave it empty to disable. It needs prepaid credit on OpenAI.
   - Free alternative: any OpenAI-compatible service works. For example, with Groq's free tier set `OPENAI_BASE_URL=https://api.groq.com/openai/v1`, `OPENAI_MODEL=llama-3.3-70b-versatile` and `OPENAI_API_KEY=<your Groq key>`.
   - `SQUAD_DEFAULT_CODE` is the code your friends type in. Choose something unguessable, like `IRONHOSTEL-7Q2`.
   - Optionally add `ALLOWED_SQUAD_CODES=CODE2,CODE3` to allow extra squads.
   - **Don't set `PORT`.** Railway injects it, and the server listens on it.
4. **Settings → Networking → Generate Domain**. You get something like `https://kilo-production-1a2b.up.railway.app`.
5. Wait for the deploy to turn green (the healthcheck waits for MongoDB), then verify:
   ```bash
   curl https://kilo-production-1a2b.up.railway.app/health
   # {"ok":true,"db":"up","ai":{"gemini":true,"openai":false},"version":"1.0.0","time":"…"}
   ```
6. **Seed the food database (one time; safe to re-run).** This runs locally but uses Railway's variables:
   ```bash
   npm i -g @railway/cli
   railway login
   cd backend
   npm install            # seed:dev needs tsx (a dev dependency)
   railway link           # pick the project + the backend service
   railway run npm run seed:dev
   # [seed] upserted 64, updated 0, seed foods in DB: 64
   ```
   Seeding is an idempotent upsert, so running it again just refreshes values. Seeded foods never expire. Open Food Facts cache entries expire after 90 days via a TTL index.

### 1.4 EAS (build the APK)

1. Put your backend URL and squad code in `mobile/eas.json` → `build.preview.env`:
   ```json
   "env": {
     "EXPO_PUBLIC_API_URL": "https://kilo-production-1a2b.up.railway.app",
     "EXPO_PUBLIC_SQUAD_CODE": "IRONHOSTEL"
   }
   ```
   These are baked into the APK at build time. They're not secrets: the squad code only pre-fills the onboarding field.
2. Build:
   ```bash
   npm i -g eas-cli
   eas login
   cd mobile
   npm install
   eas init                  # creates the Expo project, writes extra.eas.projectId into app.json
   eas build -p android --profile preview
   ```
   - Let EAS **generate a new Android keystore** when it asks. EAS stores it, and every later build reuses it, so updates install over the old app.
   - The build runs in the cloud (about 10–20 minutes) and ends with a link like `https://expo.dev/accounts/<you>/projects/kilo/builds/<id>` that has an **Install / Download** button for the `.apk`.
3. **Share the APK link** in the group chat. Each friend installs it like this:
   1. Open the link on the Android phone → **Download**.
   2. Tap the downloaded file. Android will say *"For your security, your phone is not allowed to install unknown apps from this source"* → **Settings** → turn on **Allow from this source** for the browser (Chrome) or file manager → back → **Install**.
      - Path on most phones: **Settings → Apps → Special app access → Install unknown apps → Chrome → Allow**.
      - Xiaomi/MIUI: also turn off "MIUI optimization" prompts if it blocks the install. Samsung: **Settings → Biometrics and security → Install unknown apps**.
   3. If Play Protect warns about an unknown developer → **More details → Install anyway**. This is expected for an app that isn't on the Play Store.
   4. Open **KILO** → the squad code is pre-filled → **Continue** → **New profile**.

### 1.5 Updating

- **Backend:** push to the branch Railway watches (`main`), and Railway rebuilds and redeploys automatically. Re-run the seed only when `backend/src/data/foods.ts` changes.
- **App:** bump `expo.version` (and `android.versionCode` by +1) in `mobile/app.json`, run `eas build -p android --profile preview` again, and share the new link. Installing over the old APK keeps nothing to lose: all data is in the cloud.
- **Optional over-the-air JS updates** (skips rebuilding for JS-only changes):
  ```bash
  cd mobile
  npx expo install expo-updates
  eas update:configure       # adds runtimeVersion + updates.url and channels to eas.json
  eas build -p android --profile preview   # one rebuild so the APK contains expo-updates
  # afterwards, for JS/asset-only changes:
  eas update --channel preview --message "fix fiber chart"
  ```
  Native changes (new native packages, `app.json` plugin changes) still need a fresh `eas build`.

### 1.6 Local development

```bash
# backend
cd backend && cp .env.example .env    # fill MONGODB_URI etc.
npm install && npm run seed:dev && npm run dev      # http://localhost:8080/health
npm test                                             # calculator unit tests

# mobile: open in Expo Go (SDK 54) on a phone on the same Wi-Fi, or use the APK
cd mobile && cp .env.example .env     # EXPO_PUBLIC_API_URL=http://<your-LAN-IP>:8080
npm install && npx expo start

# after changing backend/src/types/*.ts
node scripts/sync-types.mjs           # regenerates mobile/lib/types.ts
node scripts/sync-types.mjs --check   # CI-style check
```

Typecheck both packages with `npx tsc --noEmit` in `backend/` and in `mobile/`. Both pass with `strict: true`.

---

## 2. Assumptions

Where the spec was ambiguous, this is the default I chose.

**Platform & tooling**
- **Expo SDK 54** (React Native 0.81, Reanimated 4.1, Expo Router 6), not the newest SDK 58. NativeWind v4 is proven against SDK 54's Reanimated/worklets stack and unproven on 58, and the spec asks for "SDK 52+". All versions are pinned exactly to what `npx expo install --check` accepts, and `expo-doctor` passes 18/18.
- `babel-preset-expo` is a direct dev dependency. npm nests it under `expo/` otherwise, and Metro then can't find it.
- The Android package id is `com.kilo.squad`. Change it in `mobile/app.json` **before your first build** if you want another; changing it later installs a second app.

**Identity & auth**
- **What counts as a squad that "exists":** `SQUAD_DEFAULT_CODE`, any code in `ALLOWED_SQUAD_CODES`, or any code that already has at least one profile. Without this, nobody could ever create the first profile in a new squad. Codes are case-insensitive and stored upper-case.
- Profile names are unique within a squad (case-insensitive).
- **PIN sessions:** the session token is random (256-bit) and stored on the User as a SHA-256 hash. bcrypt adds nothing for a high-entropy token; the 4-digit PIN itself *is* bcrypt-hashed. There's one active session per profile, so verifying the PIN on a second phone signs out the first.
- **PIN on every launch:** the app may persist only the profile ID, squad code and backend URL. The session token is therefore memory-only, so PIN-protected profiles enter their PIN each time the app is cold-started. Profiles without a PIN go straight in.
- PIN brute force is limited to 10 attempts per profile per IP per 15 minutes.
- `bcryptjs` (the bcrypt algorithm in pure JS) is used instead of the native `bcrypt` package, so the Alpine Docker image needs no compiler toolchain.

**Dates**
- `dateKey` is always `YYYY-MM-DD`. The app sends the **device's local date** (the phone is in the user's timezone). When a date is omitted, the server computes it with the profile's IANA `timezone`. Nothing uses UTC midnight.
- A "training day" is one whose weekday (0 = Sunday) is in the profile's `trainingDays`. The default is Mon–Sat.

**Calculations**
- **Peak week:** carbs are fixed at 2 g/kg, protein at 2.2 g/kg, and **fat absorbs the remaining calories** of TDEE − 300 (floor 0.7 g/kg). Water uses the top of the range (45 mL/kg) on all days. A calorie override replaces the phase-based calorie target in every phase.
- Electrolyte drinks count toward water intake.
- **Unknown sums:** a total is `null` only if *every* contributing value is `null`; otherwise known values are summed. The UI shows `null` as "—", never 0.
- `net_carbs_g` is always derived as carbs − fiber, only when both are known.
- The micronutrient reference uses adults 19–30 (IOM/NIH ODS). Sodium is a 2,300 mg upper limit.
- **Weight trend:** a trailing 7-*calendar*-day moving average over whatever weigh-ins exist in each window. The weekly rate is an OLS slope over the last 14 days and needs at least 2 weigh-ins at least 2 days apart.
- Logging a weight that is your most recent weigh-in updates the profile weight and recomputes targets.

**Data model**
- Each `POST /api/logs` creates its own FoodLog document. The dashboard groups logs by `mealType`. This keeps Undo trivial: delete one document.
- Every food item stores `per100g` alongside `nutrients`. The server always recomputes `nutrients = per100g × grams`, so clients can't submit inconsistent numbers.
- `monochrome` and `units` are stored on the profile (server-side), because the app may only cache three values locally.

**AI**
- **parse-meal matching:** the AI is given the 64 seed food keys and asked to tag matches. The server then matches by key, by seed name/alias, or by cache alias. For matched items the database's per-100 g values win **field by field**. Gaps the database lacks are filled from the AI and listed in `estimatedFields`. Unmatched items are fully AI-estimated, so every non-null field is listed as estimated.
- AI-estimated foods are **not** written to FoodCache, so guesses never pollute search results.
- Gemini 2.5 Flash runs with `thinkingBudget: 0` for speed. With other models the default thinking is used. Transport errors get one plain retry; validation errors get one retry that includes the zod errors.
- **Daily insight:** the summary endpoint returns the cached AI sentence. Until one exists for today, it returns a rule-based sentence. The AI refresh runs in the background after a summary request, at most every 2 hours, and only when a log or hydration entry changed since the last insight. It does not count toward the user's AI rate limit.
- **Meal plan:** the AI picks foods (only seed keys) and grams. The server then scales each day deterministically to the calorie target, tops up protein with whey if it's more than 10% short, and rescales. If the AI is unavailable or returns unusable data, built-in rotating templates are used (`generatedBy: "template"`). Budget and "vegetarian" are passed to the AI; templates honour vegetarian. The grocery list is a deterministic sum with cooked → raw conversions (e.g. 250 g cooked rice → 100 g raw), counted in pieces for eggs and fruit. Mess-bought items (thali, idli, dosa, sambar, paratha) are excluded because they're prepaid.
- Meal-plan generation can take up to a minute, so the app allows 60 s for that one call (30 s for other AI routes, 10 s elsewhere).

**Seed data**
- Single foods come from USDA FoodData Central (SR Legacy/Foundation) and IFCT 2017. Composite Indian dishes (dal tadka, rajma, chole, sambar, poha, upma, mess thali, paratha) are recipe-weighted estimates from IFCT ingredients and typical hostel recipes. Fields the references don't report are `null`. Prices (₹/100 g) are rough 2025 retail or mess figures, used only for budgets and grocery estimates.

---

## 3. Deviations from the spec

| Spec | What was built | Why |
|---|---|---|
| AI Command Pill on every screen except onboarding | Pill also hidden on the **Assistant** tab | The Assistant has its own input wired to the same router; two stacked inputs overlapped the keyboard. |
| API table | **Extra endpoints:** `DELETE /api/logs/:id` (Undo), `DELETE /api/hydration/entries/:entryId` (Undo for water/creatine staples), `GET /api/ai/history` (load chat), `GET /api/users/me`, `DELETE /api/recipes/:id` | Needed for Undo, chat history and recipe management. |
| `POST /api/users` | Returns `{ user, sessionToken }` | Creating a PIN-protected profile signs you in immediately. |
| `PATCH /api/users/:id` | Also accepts `pin` (set/change/remove), `units`, `monochrome`, `calorieOverride`, `trainingDays`, `timezone` | Settings needs them. |
| `bcrypt` | `bcryptjs` | Same algorithm, with no native build in Alpine. |
| `mobile/lib/types.ts` "mirrors" backend | **Generated** by `scripts/sync-types.mjs` | Guarantees an exact mirror; `--check` catches drift. |
| Component list | Added `ui.tsx` (primitives and states), `Sheet.tsx`, `Charts.tsx`, `FoodSearchList.tsx`; lib adds `theme.ts`, `labels.ts`, `haptics.ts`, `foodItems.ts` | Shared code instead of duplication. |
| Backend services list | Added `aiTasks.ts`, `foodMatch.ts`, `planner.ts`, `serialize.ts`, `targets.ts`, `utils/dates.ts`, `data/foods.ts`, `types/schemas.ts` | Separation of concerns; `aiService.ts` holds the provider and retry layer. |
| Assistant tab label | Tab title is **Coach** (route stays `/(tabs)/assistant`) | Fits the tab bar. |

---

## 4. Known limitations

- **No offline mode.** By design all data is in the cloud. Without a connection, screens show their error state with Retry.
- **AI estimates are estimates.** Photo portions are the weakest link, so confidence is capped at 0.6 for photo items that don't match the database. Check the grams slider before saving.
- **Open Food Facts quality varies.** Many Indian products lack fiber splits and micros; those show as "—".
- **Rate limits and insight de-duplication are in-memory.** They reset on redeploy and assume a single Railway instance (fine for a friend group).
- **The squad is trust-based.** Anyone with the squad code can see the profile list and create profiles. A PIN protects a profile's data and edits, not its existence or name. Leaderboard percentages are visible to the whole squad.
- **The leaderboard uses one date for everyone** (the requester's today). Friends in different timezones are compared on the same calendar date.
- **Grocery quantities are approximate** (cooked → raw factors, piece weights) and so are prices.
- **Voice input** relies on the Android keyboard's dictation mic; there is no speech library.
- **Typed routes:** `.expo/types/router.d.ts` is generated by `npx expo start`. `tsc` passes without it (routes fall back to `string`); after `expo start`, route strings are fully type-checked.
- The APK is unsigned for the Play Store (internal distribution only) and isn't eligible for Play Protect verification, hence the "unknown developer" prompt.

---

## 5. Verification done

- `npx tsc --noEmit` passes in `backend/` and `mobile/` (strict; mobile also passes `--noUnusedLocals`).
- Backend calculator unit tests: 6/6 pass (`npm test`).
- A backend end-to-end smoke test against a real local MongoDB passed every check:
  - squad rejection, PIN create/verify/wrong PIN, duplicate names
  - staples, `null`-preserving totals, item delete and recompute, Undo
  - creatine streak, same-day weight upsert, roughage, micros (with fixes and Na:K), physique, food search
  - shared recipes across two profiles, template meal plan within ±1% of target calories, optimistic grocery toggle persisted
  - leaderboard with both profiles, target recompute on PATCH, cross-profile edit blocked, zod error shape, and a clear 502 when no AI key is configured
- AI reconciliation tested with mocked model output: database values replace AI guesses, gaps are marked estimated, unknown foods are fully estimated, and the toast label and calories are correct.
- `npx expo export --platform android` produces the Hermes bundle successfully. `expo-doctor`: 18/18 checks pass.
- **Not verified here:** live Gemini/OpenAI calls (no key in this environment), Railway/Atlas/EAS cloud builds, and on-device UI. Follow section 1, then run the definition-of-done checks on a phone: two profiles, the "Log 4 boiled eggs and 1 scoop whey post workout" pill command plus Undo, and "—" for unknown values.
