# Fitlane — Project Guide for Claude Code

Fitlane is a micro-SaaS for freelance fitness/gym trainers. A trainer adds a client's stats, the app auto-drafts a month of workout + diet, the trainer edits and publishes, and the client views their plan via a private link and logs progress.

**`docs/SPEC.md` is the source of truth.** Read it before implementing a feature. This file is the short version + the rules you must never break.

## Stack

- **Next.js** (App Router, TypeScript) — homepage, trainer dashboard, server routes.
- **Supabase** — Postgres database, Auth (email/password), Storage (progress photos), Row Level Security.
- **Tailwind CSS** for styling. Brand: charcoal `#16191F`, electric lime `#A3E635`, white; lime used sparingly as the accent.
- **Deployment:** Vercel (app) + Supabase (DB). 
- **Auth integration:** `@supabase/ssr` for cookie-based sessions across server components and route handlers.

## Non-negotiable rules

1. **Row Level Security on every table.** Enable RLS on `trainers`, `clients`, `plans`, `progress_logs`, `progress_photos`, `workout_completions`, `reminders`. A trainer may only read/write rows that belong to them (`clients.trainer_id = auth.uid()`; child tables check ownership through their parent client). Deny by default. See SPEC.md §4 for the exact policies.
2. **The Supabase `service-role` key is server-only.** Never import it into client components or expose it in the browser bundle. The browser uses the `anon` key, which is safe because RLS gates every row.
3. **The Claude API call for plan generation runs only in a server route / server action.** The Anthropic API key never reaches the browser. Validate the AI output (valid JSON, calories within ±10%, and no foods banned by the client's diet preference) before saving; retry once, then fall back to a preference-safe static template. See SPEC.md §1 and Appendix A.
4. **The public client link is read-only and token-based.** Serve `/p/[access_token]` via a dedicated server route that returns only that one client's published plan — never the dashboard or other clients.
5. **A plan is a draft until the trainer publishes it.** The client only ever sees `active` plans.

## Data model (summary — full detail in SPEC.md §2)

`trainers` (id == auth.users.id, profile) · `clients` (trainer_id, stats, goal, diet_preference, medical_notes, access_token) · `plans` (client_id, calories/macros, workout_json, diet_json, status) · `progress_logs` · `progress_photos` · `workout_completions` · `reminders`. Plan content is JSONB.

## Build order (follow this sequence — SPEC.md §8)

1. Next.js + Supabase project skeleton. Homepage (SPEC §3), Supabase Auth (sign up / log in / log out), data model migrations, **and RLS policies on every table.** Verify isolation before moving on.
2. Add-client intake form + dashboard list (trainer's own clients only).
3. Formula engine (BMR → TDEE → goal adjust → macros) — deterministic, no AI yet (SPEC §1 Stage 1).
4. Plan editor: render a static template plan; trainer edits + publishes.
5. Public client view via `access_token`; client logs progress + checks off workouts.
6. AI generation (Stage 2) feeding the editor — server-side only.
7. Billing (Razorpay/Stripe) + paid gates, PDF reports, branding. Deploy.

## Conventions

- TypeScript everywhere; prefer server components, use client components only for interactivity.
- Keep DB schema in versioned SQL migrations (Supabase migrations), not ad-hoc dashboard edits, so RLS policies are reviewable and reproducible.
- Money in paise/cents as integers. Store calories/macros as integers (SPEC computes them).
- Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (client-safe); `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY` (server-only — never `NEXT_PUBLIC_`).

## Commands

```bash
npm run dev          # local dev server
npm run build        # production build
npm run lint         # lint
npx supabase start   # local Supabase stack
npx supabase migration new <name>   # create a migration
npx supabase db push                # apply migrations
```

## Definition of done for any data feature

Before calling a feature complete, run the isolation test from SPEC.md §4: sign in as Trainer A, note a client's id/URL, sign in as Trainer B, and attempt to fetch it directly — both through the UI and with a raw Supabase query. B must get nothing. If the raw query returns data, the RLS policy is wrong; fix the policy, not the UI.
