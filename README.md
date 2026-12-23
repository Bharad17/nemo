# Nemo

Nemo is an Android personal finance app built with Expo, Supabase, and a Node.js API.

## Services and configuration

### Supabase

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL editor.
2. Keep row-level security enabled. Configure email confirmation and SMTP for the sign-in experience you want to ship.
3. Use the project URL and publishable/anon key in the app. Never put a Supabase service-role key in the app.

### API backend

The Render Blueprint is in [`render.yaml`](render.yaml). Create the service from that file and set these secrets in Render:

- `GEMINI_API_KEY`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `GEMINI_MODEL` (the Blueprint defaults to `gemini-3.5-flash-lite`)
- `ALLOW_UNAUTHENTICATED_DEV=false`

The service exposes `/health` for Render health checks. Keep the Gemini key on the backend; the app should only receive the public API URL and Supabase publishable/anon key.

### App environment

Create a local `.env` from [`.env.example`](.env.example). `http://10.0.2.2:8787` is for the Android emulator only. For a physical phone or a release build, set `EXPO_PUBLIC_API_URL` to the HTTPS URL of the deployed backend.

For EAS builds, add these values to the matching `preview` and `production` environments in the Expo dashboard:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_API_URL`

These `EXPO_PUBLIC_` values are bundled into the app and must not contain server secrets.

## Local development

Install dependencies and start the Android emulator app:

```powershell
npm ci
npx expo start --android
```

For the backend, from `backend/`:

```powershell
npm ci
npm start
```

## Android builds

1. Sign in to Expo with `npx eas login`.
2. Link this project to your Expo account with `npx eas init` if it has not been linked before. This writes the account owner and project ID into app configuration.
3. Set the EAS environment variables above.
4. Build an installable internal APK:

```powershell
npx eas build -p android --profile preview
```

5. Build an Android App Bundle for Google Play:

```powershell
npx eas build -p android --profile production
```

The preview profile produces an APK. The production profile produces an AAB and increments the remote build version.

## Release checks

- Verify the production API URL and all EAS environment values before building.
- Test sign-in, onboarding, finance actions, statement import, and Nemo chat on a physical Android phone.
- Complete the Play Console store listing, privacy policy, data-safety form, content rating, and app-access instructions before submission.
- Confirm the generated Android target API and complete a Play Console review before submitting.

The app uses Expo SDK 58. Expo Go supports the latest SDK, while development and release builds use EAS profiles. Google Play requires API level 36 for new apps and updates submitted from August 31, 2026; confirm the generated target API in the EAS build before submission.
