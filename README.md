# AniScroll Chat

A lightweight, account-free chat for the AniScroll community.

Open the page, pick a name, start talking. There is no sign-up form. Behind the
scenes the browser gets a Supabase **anonymous session**, and the public handle
(`AS-XXXX-XXXX-XXXX-XXXX`) matches the ID style used by the AniScroll Android app.

> **Status:** early but functional. The app runs in a fully usable local demo
> mode out of the box. Connect a Supabase project to make messages shared and
> real-time.

---

## Features

- Anonymous chat — no email, password, or sign-up
- Three rooms: The Lounge, Anime, Manga & Novels
- Real-time messages, online count, typing indicator
- Message history and "jump to latest"
- Delete your own messages
- Editable display name
- Public `AS-…` handle, the same format as AniScroll on Android
- Responsive, mobile-first dark UI matching the AniScroll website
- Local demo mode when Supabase is not configured
- Row Level Security on every table

## Quick start (demo mode)

```bash
npm install
npm run dev
```

That's it. Without environment variables the app uses a local demo backend:
messages are stored in `localStorage` and sync across tabs on the same browser.
Nothing is sent anywhere.

Open the printed URL (usually <http://localhost:5173>).

## Connect Supabase

### 1. Create a project

1. Go to <https://supabase.com/dashboard> and create a project.
2. Wait for the database to finish provisioning.

### 2. Enable anonymous sign-ins

In the dashboard: **Authentication → Providers → Anonymous** → enable it → save.

This is what lets people chat without creating an account. Without it the app
will show a clear setup error.

### 3. Create the tables

Open **SQL Editor** and run these two files in order:

1. [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql)
2. [`supabase/seed.sql`](supabase/seed.sql)

Or, with the Supabase CLI (after `npx supabase init` and `npx supabase link
--project-ref <your-project-ref>`):

```bash
npx supabase db push
```

### 4. Add the keys

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Then fill in **Project Settings → API**:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

Both values are safe in a browser bundle. Security comes from the RLS policies,
not from hiding the anon key. **Never put the `service_role` key in the
frontend.**

Restart `npm run dev`. The demo banner disappears and messages are now shared.

Before opening the app, you can verify the whole backend from the terminal:

```bash
npm run check:supabase
npm run check:realtime
```

`check:supabase` signs in anonymously, reads rooms, creates your profile, sends
a message, and deletes it. `check:realtime` uses two clients to verify that
Realtime INSERT events actually arrive. Any missing table, RLS mistake, disabled
anonymous provider, or missing publication is reported clearly.

### 5. Deploy to GitHub Pages

The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
builds and deploys on every push to `main`.

1. In the GitHub repo: **Settings → Pages → Build and deployment → Source:
   GitHub Actions**.
2. Add the two repository secrets under **Settings → Secrets and variables →
   Actions**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Push to `main`.

The site will be at `https://<user>.github.io/aniscroll-chat/`. The workflow
sets `BASE_PATH=/aniscroll-chat/` for that subpath. If you use a custom domain,
change or remove `BASE_PATH` in the workflow.

Without the secrets the deploy still succeeds, but it stays in demo mode.

## How identity works

This is the important design decision.

| Layer | What it is | Why |
| --- | --- | --- |
| `auth.uid()` | Supabase anonymous user | Secure identity. RLS uses it to decide who may write what. |
| `profiles.visible_user_id` | `AS-XXXX-XXXX-XXXX-XXXX` | Public, human-readable handle. Unique and permanent. |
| `profiles.display_name` | Chosen nickname | What people see in chat. Editable. |

The `AS-…` ID is generated with 80 bits of `SecureRandom` in the same Crockford
Base32 format as
[`VisibleUserId.kt`](https://github.com/aryannayak-real/AniScroll/blob/main/domain/src/main/java/mihon/domain/profile/VisibleUserId.kt)
in the Android app.

It is **not** a password. It is shown to other people and can be copied, so it
must never be used alone to prove identity. The anonymous session is what
authorises writes. A database trigger makes the handle permanent once claimed.

**Trade-off:** identity lives on the device/browser. Clearing site data starts a
fresh identity. Account linking (Google/email) can be added later to make it
portable without changing the schema.

## Moderation

Full moderation is intentionally deferred. The foundation already includes:

- A maximum message length of 2000 characters (database + UI)
- A per-user rate limit of 12 messages/minute (database trigger)
- Messages are immutable and only the sender can delete their own
- RLS prevents posting as anyone else

Later additions would be: reporting, blocking, mute/ban, profanity filters, and
CAPTCHA on anonymous sign-in (Supabase supports Turnstile/hCaptcha).

## Project structure

```
src/
  App.tsx                     layout and screens
  components/                 sidebar, messages, composer, profile, toast
  hooks/useChat.ts            state, subscriptions, room switching
  lib/
    id.ts                     AS-… handle generator (port of the Android code)
    identity.ts               local identity storage
    supabase.ts               client + configuration check
    supabase-backend.ts       auth, profiles, messages, Realtime
    demo.ts                   localStorage/BroadcastChannel demo backend
    types.ts                  shared types and ChatBackend interface
supabase/
  migrations/0001_init.sql    schema, RLS, rate limit, Realtime
  seed.sql                    default rooms
```

The UI only talks to the `ChatBackend` interface, so the demo and Supabase
implementations are interchangeable.

## Data model

```
profiles (id → auth.users, visible_user_id unique, display_name, avatar_url)
rooms    (id text, name, description, position)
messages (id, room_id → rooms, sender_id → profiles, body, created_at)
```

RLS summary:

- Profiles and rooms are readable by everyone.
- A user may insert only their own profile and update only their own profile.
- A user may insert messages only as themselves, and delete only their own.
- Messages cannot be edited.

## Adding it to the AniScroll Android app

The web app and the Android app can share the same Supabase project, so they
share users and rooms.

1. Add the Kotlin SDK to AniScroll:
   `auth-kt`, `postgrest-kt`, `realtime-kt` (minimum SDK 26, which AniScroll
   already targets).
2. On opening the chat screen, call `signInAnonymously()` if there is no session.
3. Read the existing handle from `VisibleUserIdRepository.getOrCreate()` and
   upsert `profiles` with that `visible_user_id` and the user's display name.
4. Subscribe to `messages` for the selected room with `realtime-kt`, or use
   Broadcast + Presence for typing and online counts.
5. Never ship the `service_role` key in the APK. Use only the anon key plus RLS.

The Android app's existing ID generation is the source of truth for the handle
format; `src/lib/id.ts` is a byte-for-byte port of it.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | Type-check only |
| `npm run check:supabase` | End-to-end backend check against `.env` |
| `npm run check:realtime` | Verify Realtime delivery with two clients |

## License

GNU General Public License v3.0 — see [LICENSE](LICENSE). Same license as
AniScroll.
