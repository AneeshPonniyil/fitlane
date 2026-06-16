# What this build covers vs. what's stubbed

This repo implements **SPEC build order steps 1–6** — a working product a trainer
can run a whole roster on. Verified locally: the formula engine (12 unit checks)
and the AI validation/fallback logic (16 checks).

## Built & working
- Homepage (SPEC §3)
- Supabase Auth: sign up / log in / log out, cookie sessions via `@supabase/ssr`
- Full schema + **RLS on every table**, deny-by-default, child-through-parent (SPEC §4)
- Trainer-profile auto-creation trigger
- Add-client intake form (SPEC §5.2)
- Dashboard / client list with free-tier cap (SPEC §5.1, §7)
- Stage 1 formula engine: BMR→TDEE→goal→macros, split, age/gender notes (SPEC §1)
- Stage 2 AI generation, **server-only**, with JSON/schema/±10% kcal/banned-food
  validation, retry-once, preference-safe static fallback (SPEC §1 + Appendix A)
- Plan editor: edit macros/workout/diet, save draft, publish, regenerate, copy link
- Public client view via `access_token` (read-only, active plan only) + progress logging
- Health disclaimer (stronger variant for medical notes / age 60+)
- Progress-photo storage bucket + path-scoped policies (migration 0002)

## Stubbed / not built (need third-party accounts or are later-phase)
These are SPEC build-order step 7 and v1.5 paid features. Each needs an external
account/key and is intentionally left for after the core is deployed and tested:
- **Billing (Razorpay/Stripe)** + paid gates beyond the client cap — needs a payments account.
- **WhatsApp reminders** — needs WhatsApp Cloud API credentials.
- **PDF monthly reports** — straightforward to add (e.g. @react-pdf/renderer) once data flows.
- **Progress photos UI + before/after compare** — storage policy is ready; upload UI is TODO.
- **Workout check-off / adherence %** — `workout_completions` table + RLS exist; client UI is TODO.
- **Self-intake public form** — `intake_token` column exists; public form route is TODO.

Nothing here can be *deployed* for you: deployment needs your Vercel + Supabase
accounts and secret keys. See README.md "Deploy" for the exact steps.
