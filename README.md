<<<<<<< HEAD
# Fitlane

Micro-SaaS for freelance fitness trainers. A trainer adds a client's stats, the
app auto-drafts a month of workout + diet, the trainer edits and publishes, and
the client views their plan via a private link and logs progress.

Built on **Next.js (App Router, TS) + Supabase + Tailwind**, deploys on **Vercel**.

This repo covers SPEC build-order steps 1–6 (the working core). See
`NOT_BUILT_YET.md` for what's stubbed (billing, WhatsApp, PDF, photos UI) and why.

---

## Run locally

```bash
npm install
cp .env.example .env.local      # then fill in your keys (see below)
npm run dev                     # http://localhost:3000
```

Unit tests (no backend needed):

```bash
npm run test:formula            # formula engine — 12 checks
npx tsx scripts/test-validation.ts   # AI validation + fallback — 16 checks
```

---

## Deploy — the part you run (≈10 min)

I can't deploy this for you: it needs **your** Supabase project, **your** Vercel
account, and **your** secret keys. Here's the exact sequence.

### 1. Create a Supabase project
1. supabase.com → New project. Note the project URL and the **anon** and
   **service-role** keys (Settings → API).
2. Apply the migrations. Either with the CLI:
   ```bash
   npx supabase link --project-ref <your-ref>
   npx supabase db push
   ```
   …or paste `supabase/migrations/0001_init.sql` then `0002_storage.sql` into the
   Supabase SQL editor and run them in order.
3. Auth → Providers: keep Email enabled. (Optionally turn off "Confirm email" for
   faster testing.)

### 2. Get an Anthropic API key
console.anthropic.com → API keys. This stays server-side only.

### 3. Set environment variables
Locally in `.env.local`, and in Vercel (Project → Settings → Environment Variables):

| Variable | Scope | Value |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client-safe | your project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client-safe | anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | service-role key |
| `ANTHROPIC_API_KEY` | **server only** | `sk-ant-...` |
| `NEXT_PUBLIC_SITE_URL` | client-safe | your deployed URL (for share links) |

⚠ Never prefix the service-role or Anthropic key with `NEXT_PUBLIC_`.

### 4. Deploy to Vercel
```bash
npm i -g vercel
vercel            # link/create the project
vercel --prod     # deploy
```
Or: push to GitHub and "Import Project" in the Vercel dashboard. Add the env vars
there, then redeploy. Set `NEXT_PUBLIC_SITE_URL` to the production URL once known.

---

## The RLS isolation test (run before trusting it)

From `CLAUDE.md` / SPEC §4 — verify the database, not just the UI, blocks cross-trainer access:

1. Sign up as Trainer A, add a client, note its `id` and share URL.
2. Sign up as Trainer B (different email).
3. As B, try to open `/clients/<A's client id>` → must 404.
4. As B, run a raw query in the browser console:
   ```js
   const { createClient } = supabase; // or import in a scratch file
   await sb.from('clients').select('*').eq('id', "<A's client id>");
   // -> must return [] (RLS blocking), not A's row.
   ```
If the raw query returns data, fix the **policy**, not the UI.

---

## Architecture notes
- **Formula stage is deterministic** (`src/lib/formula.ts`) and unit-tested. Computed
  numbers are stored on the plan so they don't drift.
- **AI stage is server-only** (`src/lib/ai/generatePlan.ts`): validates JSON, schema,
  ±10% calories, and banned foods per diet preference; retries once; falls back to a
  preference-safe static template — never blank.
- **Public client link** (`/p/[token]`) is the one RLS exception: a dedicated server
  route using the service-role key, scoped to a single `access_token`, returning only
  that client's active plan.

