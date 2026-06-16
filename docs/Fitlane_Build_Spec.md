# Fitlane — Build Spec

A micro-SaaS for freelance fitness trainers to manage clients and auto-generate a starting workout + diet plan from each client's stats, which the trainer then tweaks before publishing.

**Core loop:** Trainer adds client with stats → system auto-generates a draft plan → trainer reviews/edits → trainer publishes → client opens their plan via a link and logs progress.

**Stack & deployment:** Next.js (App Router) for the homepage, the trainer dashboard, and server-side API routes; Supabase for the Postgres database, Auth (email/password), Storage (progress photos), and Row Level Security; the Claude API call for plan generation runs only in a Next.js server route / server action so the API key never reaches the browser. Deploy the app on Vercel and the database on Supabase. Use the Supabase **anon** key in the browser (RLS protects it) and the **service-role** key only in trusted server code, never client-side.

---

## 1. Plan auto-generation (the engine)

This is the heart of the product. It runs in two stages: a **formula stage** that computes the hard numbers, and an **AI stage** that turns those numbers into a readable, human-feeling plan. Keep the formula deterministic so calories/macros are always correct, and let the AI only fill in exercise selection, meal ideas, and structure.

### Stage 1 — Formula (deterministic)

**Calorie target (TDEE)** using Mifflin–St Jeor:

```
BMR (male)   = 10*weight_kg + 6.25*height_cm - 5*age + 5
BMR (female) = 10*weight_kg + 6.25*height_cm - 5*age - 161

TDEE = BMR * activity_factor
```

| activity_level   | factor |
|------------------|--------|
| sedentary        | 1.2    |
| light (1–3 d/wk) | 1.375  |
| moderate (3–5)   | 1.55   |
| active (6–7)     | 1.725  |
| very_active      | 1.9    |

**Goal adjustment** applied to TDEE. The client picks one of four goals during intake:

| goal (client picks) | adjustment | protein target | emphasis              |
|---------------------|------------|----------------|-----------------------|
| weight_loss         | −18%       | 1.8–2.2 g/kg   | preserve muscle in a deficit |
| stay_fit            | 0%         | 1.6 g/kg       | maintenance + general fitness |
| muscle_build        | +12%       | 2.0–2.2 g/kg   | hypertrophy, progressive overload |
| weight_gain         | +15%       | 1.6–1.8 g/kg   | overall mass, higher carbs |

The difference between `muscle_build` and `weight_gain`: muscle build keeps protein high and the surplus modest and lean; weight gain pushes a larger surplus with more carbs for clients who simply struggle to add weight.

**Macros** from the adjusted calorie target:

```
protein_g = 1.8 * weight_kg          (range 1.6–2.2; clamp by goal)
fat_g     = (0.25 * calories) / 9    (25% of calories from fat)
carbs_g   = (calories - protein_g*4 - fat_g*9) / 4
```

**Workout frequency** by goal (used to pick a split template):

| goal         | days/week | default split            |
|--------------|-----------|--------------------------|
| weight_loss  | 4–5       | full-body + cardio       |
| stay_fit     | 3–4       | upper / lower            |
| muscle_build | 4–6       | push / pull / legs (PPL) |
| weight_gain  | 3–4       | upper / lower, low cardio |

**Age & gender modifiers** (applied on top of the goal template):

| factor                | effect on the plan |
|-----------------------|--------------------|
| age < 30              | full volume, higher intensity allowed |
| age 30–45             | standard volume, 1 extra rest/recovery day |
| age 46–60             | lower impact, more warm-up, joint-friendly swaps (e.g. leg press over deep barbell squat), cap intensity |
| age 60+               | mobility + light resistance focus, longer rest, medical-clearance note shown to trainer |
| gender = female       | slightly higher lower-body volume by default; protein on the lower end of the goal range; same lifts, no watering down |
| gender = male         | slightly higher upper-body volume by default; protein on the higher end of the goal range |

These are *defaults the trainer can override*, not hard rules — they just make the first draft sensible instead of generic. Store all computed numbers on the plan record so they don't drift if the formula changes later.

### Stage 2 — AI prompt (structure + readability)

Feed the formula output into the model and ask for **JSON only** (you've done this pattern before with extraction — same idea). Example system + user prompt:

```
SYSTEM:
You are a certified strength & nutrition coach generating a one-month starter plan.
Respect the provided calorie and macro targets exactly — do not recalculate them.
Tailor exercise selection and intensity to the client's age and gender.
Build the diet ONLY from foods allowed by the client's diet_preference:
  - vegetarian: no meat, fish, or egg. Dairy OK (milk, paneer, curd, ghee).
  - non_veg: anything, incl. chicken, fish, egg, meat.
  - eggetarian: vegetarian + eggs allowed, but no meat or fish.
  - jain: strict vegetarian AND no onion, garlic, potato, or any root
          vegetable (no carrot, radish, beetroot, ginger). Use paneer, dal,
          legumes, grains, leafy veg, fruits, nuts. Prefer meals eaten before sunset.
Use simple Indian foods (roti, dal, paneer, oats, rice, sabzi, fruits, nuts; add
chicken/fish/egg only when the preference allows).
Respond with ONLY valid JSON matching the schema. No markdown, no preamble.

If medical_notes are present, AVOID any exercise or food that conflicts with them
(e.g. knee injury → no jumping/deep squats; diabetes → avoid sugar-heavy meals;
hypertension → no breath-holding heavy lifts). Add a short caution in exercise notes.

USER:
Client: {gender}, {age}y, {height_cm}cm, {weight_kg}kg
Goal: {goal} | Activity: {activity_level} | Diet: {diet_preference}
Targets: {calories} kcal/day, P {protein_g}g / C {carbs_g}g / F {fat_g}g
Workout: {days_per_week} days/week, split = {split}
Age/gender notes: {age_gender_modifier_text}
Medical notes / injuries / allergies: {medical_notes or "none"}

Generate workout, diet, and weekly_progression per the schema below.
- workout: respect age modifiers for intensity/impact and gender volume bias
- diet: every food MUST be allowed by diet_preference
```

See the full copy-paste-ready prompt, JSON schema, and validation code in **Appendix A**.

> Trainer always reviews before the client sees anything. The AI output lands as a **draft** the trainer edits and then **publishes**.

> Trainer always reviews before the client sees anything. The AI output lands as a **draft** the trainer edits and then **publishes**.

---

## 2. Data model

**Stack: Next.js (App Router) + Supabase (Postgres) + Vercel.** Supabase is Postgres, so the relational shape below drops straight in. Plan content (workout/diet) is stored as JSONB so the AI output renders without dozens of join tables. Auth is handled by Supabase Auth (the `auth.users` table); the `trainers` row is a profile linked to it, and **every table has Row Level Security enabled** (see Section 4).

```
trainers                           (profile row; id == auth.users.id)
  id              PK, uuid          (references auth.users.id — NOT a separate password)
  name
  email                            (mirror of auth email, for convenience)
  phone
  logo_url        (paid: shown on client view)
  intake_token    uuid             (v1.5: powers the public client self-intake form)
  plan_tier       enum(free, pro) default free
  created_at

clients
  id              PK
  trainer_id      FK -> trainers.id (== auth.uid() of the owner)
  name
  gender          enum(male, female, other)
  age             int
  height_cm       numeric
  weight_kg       numeric          (current; updated from latest progress log)
  phone
  goal            enum(weight_loss, stay_fit, muscle_build, weight_gain)
  diet_preference enum(vegetarian, non_veg, eggetarian, jain)
  activity_level  enum(sedentary, light, moderate, active, very_active)
  medical_notes   text             (injuries, conditions, allergies; shapes the plan)
  access_token    uuid             (unguessable; powers the no-login client link)
  status          enum(active, archived) default active
  created_at

plans
  id                 PK
  client_id          FK -> clients.id
  month              date           (first day of the plan month)
  status             enum(draft, active) default draft
  generated_by       enum(ai, manual)
  calories           int
  protein_g          int
  carbs_g            int
  fat_g              int
  workout_json       jsonb          (the workout array)
  diet_json          jsonb          (the diet array)
  progression_note   text
  created_at
  published_at       nullable

progress_logs
  id              PK
  client_id       FK -> clients.id
  log_date        date
  weight_kg       numeric
  measurements    jsonb            (optional: chest, waist, arms, etc.)
  notes           text
  created_at

progress_photos                    (v1.5)
  id              PK
  client_id       FK -> clients.id
  photo_url       text             (private storage; signed URLs only)
  pose            enum(front, side, back)
  taken_on        date
  created_at

workout_completions                (v1.5 — adherence / check-off)
  id              PK
  client_id       FK -> clients.id
  plan_id         FK -> plans.id
  workout_date    date
  day_label       text             (which day of the split was done)
  completed       boolean default false
  exercises_done  jsonb            (optional: per-exercise ticks)
  created_at

reminders                          (v1.5 — WhatsApp nudges)
  id              PK
  trainer_id      FK -> trainers.id
  client_id       FK -> clients.id nullable   (null = all clients)
  type            enum(daily_workout, weekly_weigh_in, plan_published)
  channel         enum(whatsapp)
  send_time       time
  active          boolean default true
```

> **Self-intake:** no new table needed — a client row can be created in a `pending` state from a public intake form (a per-trainer `intake_token` on the `trainers` table). The client fills their own stats; the row lands in the trainer's dashboard awaiting a generated draft.

**Key relationships**
- A trainer has many clients.
- A client has many plans (one per month) and many progress logs.
- The *latest* `active` plan is what the client sees; older ones form the history (paid feature).
- `clients.weight_kg` mirrors the most recent progress log so new-month plans regenerate against fresh numbers.

---

## 3. Homepage (public landing page)

The marketing page anyone lands on before signing up. One job: explain what Fitlane does and get a trainer to start.

- **Headline:** *Run your entire client roster from your phone.*
- **Sub-headline:** Personalised workout + diet plans, auto-built from each client's stats — you just review, tweak, and send.
- **Problem statement (short paragraph):** Freelance trainers keep client details, plans, and progress scattered across WhatsApp chats, notebooks, and spreadsheets. Nothing connects, plans get lost, and "what was their weight last month?" has no answer. Fitlane puts every client, plan, and result in one place built for trainers.
- **3 key benefits** (icon + title + one line each):
  1. **Auto-built plans** — a full month of workout + diet drafted from each client's age, gender, weight, goal, and food type.
  2. **Everything in one place** — client profiles, plans, progress photos, and adherence, instead of five scattered apps.
  3. **Clients stay on track** — each client gets a simple private link with today's workout, their diet, and a progress chart.
- **Primary call to action:** a **Get Started** button → goes to sign-up.
- Secondary: a **Log in** link in the top nav for returning trainers.
- Footer: short product name line, pricing link, contact.

Keep it to a single scroll: hero (headline + sub + Get Started) → problem → 3 benefits → closing Get Started. No login wall to view this page.

---

## 4. Accounts & access control

### Sign up / log in (email + password)

Use **Supabase Auth** — don't build auth by hand. It stores credentials in `auth.users` and hashes passwords for you; you never touch raw passwords or roll your own session logic.

- **Sign up:** `supabase.auth.signUp({ email, password })`. Then create the matching `trainers` profile row with `id = auth.user.id` (do this in a trigger on `auth.users`, or right after sign-up). Land on the dashboard.
- **Log in:** `supabase.auth.signInWithPassword({ email, password })`.
- **Log out:** `supabase.auth.signOut()` → back to the homepage.
- **Sessions:** Supabase issues a JWT and manages refresh; in Next.js use `@supabase/ssr` so the session lives in httpOnly cookies and works in server components and route handlers. A logged-out visitor only sees the homepage, sign-up, and log-in.
- Enforce a minimum password length and confirm email if you want; both are Supabase settings.

### Each trainer sees only their own data — enforced by Row Level Security

This is the core rule: **a trainer can only ever see and edit the clients (and their plans, progress, photos, adherence) that belong to their own account.** With Supabase you enforce it in the database with **Row Level Security**, so even a bug in app code can't leak another trainer's data.

How it's enforced:
- **Enable RLS on every table** (`clients`, `plans`, `progress_logs`, `progress_photos`, `workout_completions`, `reminders`, `trainers`). With RLS on and no policy, the table returns nothing — deny by default.
- **Owner policy on `clients`:** rows are visible/editable only when they belong to the logged-in trainer:
  ```sql
  alter table clients enable row level security;
  create policy "own clients" on clients
    for all
    using (trainer_id = auth.uid())
    with check (trainer_id = auth.uid());
  ```
- **Child tables check ownership through the parent.** A `plans` row is reachable only if its client belongs to you:
  ```sql
  create policy "own plans" on plans
    for all
    using (exists (select 1 from clients c
                   where c.id = plans.client_id and c.trainer_id = auth.uid()));
  ```
  Repeat the same pattern for `progress_logs`, `progress_photos`, and `workout_completions`. `reminders` filter on `trainer_id = auth.uid()` directly.
- **`trainers` table:** a trainer can read/update only their own profile (`id = auth.uid()`).
- **The browser uses the Supabase `anon` key**, which is safe precisely because RLS gates every row. The `service-role` key bypasses RLS and must live only in trusted server code (e.g. an admin task), never in the client bundle.
- **The public client link is the one deliberate exception** and is read-only: the client opens their own plan via an unguessable `access_token` without logging in. Serve this through a Next.js server route that looks up by token and returns only that client's published plan — never expose the trainer dashboard or other clients. (Don't try to express this path through normal RLS; handle it in a dedicated server route with the service-role key, scoped to the one token.)
- **Storage:** put progress photos in a Supabase Storage bucket with a policy that ties each file's path to the owning trainer, so signed URLs only resolve for the right account.

> Practical test before launch: log in as Trainer A, note a client's ID/URL, log in as Trainer B, and try to open it directly — B must get nothing. Then repeat the same fetch with the raw Supabase client to confirm RLS (not just the UI) is doing the blocking.

---

## 5. Trainer screens

1. **Dashboard / client list**
   - Searchable list of clients: name, goal, current weight, plan status badge (draft / active / needs update).
   - "Add client" button. Header shows client count vs. tier limit (e.g. *2 / 3 clients*).

2. **Add / edit client — the intake form**
   This is what generates the plan, so it captures everything the engine needs:

   | Field            | Type / options |
   |------------------|----------------|
   | Name             | text |
   | Phone            | text (also used for the client share link) |
   | Gender           | Male / Female / Other |
   | Age              | number |
   | Height           | cm |
   | Weight           | kg |
   | **Goal**         | Weight loss / Stay fit / Muscle build / Weight gain |
   | **Diet preference** | Vegetarian / Non-veg / Eggetarian / Jain |
   | Activity level   | Sedentary / Light / Moderate / Active / Very active |
   | **Medical notes** | free text — injuries, conditions (diabetes, BP), allergies |

   On save → trigger Stage 1 (formula) + Stage 2 (AI) → land on the plan editor with a draft. Goal drives the calorie direction and split; gender + age shape exercise selection and intensity; diet preference constrains every food in the meal plan; medical notes flag exercises/foods to avoid.

3. **Plan editor** (the main workspace)
   - Top: computed targets (calories + macros), editable if the trainer disagrees.
   - Workout section: days → exercises, each row editable (add/remove/reorder sets, reps, swap exercise).
   - Diet section: meals → food items, editable; running calorie total per meal and per day.
   - Buttons: **Regenerate** (re-run AI with same stats), **Save draft**, **Publish to client**.
   - "Copy share link" appears after publish.

4. **Client progress view**
   - Weight-over-time chart from progress logs.
   - Measurement history table.
   - **Progress photos** (v1.5): front/side/back thumbnails with a before↔after compare slider.
   - **Adherence** (v1.5): workouts-completed % for the month, pulled from `workout_completions`.
   - Quick "start next month's plan" → pre-fills from latest weight.

5. **Self-intake link** (v1.5)
   - "Invite client" → copies a public form link (per-trainer `intake_token`) to send over WhatsApp.
   - Submissions appear as `pending` clients; one tap generates their draft plan.

6. **Reminders** (v1.5)
   - Toggle daily workout nudge + weekly weigh-in nudge over WhatsApp, per client or all.

7. **Settings / billing**
   - Profile, logo upload (paid), subscription status, upgrade button.

---

## 6. Client screens

Keep this dead simple. Recommended: **no login** — the client opens their personal `access_token` link (sent over WhatsApp). Optionally gate with last-4-of-phone if you want light security.

1. **My plan**
   - Current month's targets (calories/macros) at the top.
   - Tabs: *Workout* and *Diet*.
   - Workout shown day by day; diet shown meal by meal.

2. **Today**
   - Auto-picks today's workout day so the client isn't hunting.
   - **Check off** each exercise as done; the day marks complete and feeds the trainer's adherence % (v1.5).

3. **Log progress**
   - Single quick form: today's weight + optional measurements + note.
   - **Add progress photo** (v1.5): front/side/back upload, private by default.

4. **My progress**
   - Same weight chart the trainer sees, motivational framing.
   - Before↔after photo compare (v1.5).

5. **Self-intake form** (v1.5, public)
   - Opened from the trainer's invite link; client fills their own stats (name, gender, age, height, weight, phone, goal, diet preference, activity, medical notes) → lands in the trainer's dashboard as a pending client.

Trainer's logo/name appears at the top on paid plans (free shows "Powered by Fitlane").

A persistent **health disclaimer** sits at the bottom of every client screen:
> *This plan is a general starting guide created by your trainer, not medical advice. Consult your trainer or a doctor before starting, especially if you have any injury or health condition. Stop and seek help if you feel unwell.*

Show a stronger version (and require the trainer to acknowledge it) when `medical_notes` is non-empty or age is 60+.

---

## 7. Free vs. Paid split

| Capability                          | Free            | Pro — ₹299/mo |
|-------------------------------------|-----------------|----------------|
| Clients                             | Up to 3         | Unlimited      |
| AI + manual plan generation         | ✅              | ✅             |
| Client share link + progress logging| ✅              | ✅             |
| Workout check-off + adherence %     | ✅              | ✅             |
| Self-intake invite link             | ✅              | ✅             |
| Progress photos + before/after compare | 1 client     | ✅ all clients |
| WhatsApp reminders (workout / weigh-in) | ❌          | ✅             |
| Plan history (past months)          | Current only    | Full history   |
| Monthly progress report (PDF)       | ❌              | ✅ auto-generated |
| Trainer branding (logo on client view) | ❌           | ✅             |
| Regenerate plan                     | Limited (e.g. 3/mo) | Unlimited  |
| Bulk "new month" for all clients    | ❌              | ✅             |

The wall sits at **client count + history + reports + branding** — the things a trainer with a real client base needs, so the free tier is genuinely usable for someone just starting out but starts pinching once they're earning from it.

---

## 8. Build order (suggested MVP path)

1. Next.js app + Supabase project: homepage, Supabase Auth (sign up / log in / log out), the data model, and **RLS policies on every table from day one** — verify isolation before building anything else.
2. Add-client form + dashboard list (the trainer's own clients only).
3. Formula engine (Stage 1) — get calories/macros right with no AI.
4. Plan editor rendering a static template plan; trainer can edit + publish.
5. Client view via access_token link + progress logging.
6. Layer in AI generation (Stage 2) feeding the editor — the Claude API call runs in a Next.js server route / server action, never the browser.
7. Billing + the paid gates (Razorpay/Stripe), then PDF reports + branding. Deploy on Vercel + Supabase.

Ship 1–5 first: a trainer can already run their whole client roster on it. AI in step 6 is the upgrade that makes onboarding feel instant. Build the per-trainer data scoping in step 1 — it's far harder to retrofit access control than to start with it.

---

## 9. Additional features worth considering

Grouped by impact. The top group genuinely changes how well the product works for an Indian freelance trainer; the lower groups are nice-to-haves once you have traction.

### High impact — strong fit for this product & market

- **Client self-intake link.** Instead of the trainer typing every client's stats, send the client a form link; they fill name/age/weight/goal/diet themselves and a draft plan is waiting for the trainer. Cuts trainer effort, reduces errors, and doubles as a growth loop (every client touches the product).
- **Progress photos (front/side/back).** The single biggest retention and motivation driver in fitness. Before/after pairs are also the exact content trainers post to Instagram — so this feeds your own distribution channel. Store privately; client controls sharing.
- **WhatsApp plan delivery + reminders.** Your whole audience lives on WhatsApp. Auto-send "today's workout," a weekly "log your weight" nudge, and the share link via WhatsApp Cloud API. (You've already worked with that API.) This is probably the highest-leverage paid feature.
- **Workout check-off + adherence %.** Client ticks exercises done each day; trainer sees an adherence number per client. Turns a static plan into a feedback loop and gives the trainer a reason to log in daily.
- **Exercise library with GIF/video demos.** Most clients don't know how to perform a "Romanian deadlift." Link each exercise name to a short demo clip. Massively improves the client experience for near-zero ongoing cost.

### Monetizable / business-side

- **Collect client fees through the app.** Freelance trainers chase payments manually. Let the trainer set a monthly fee per client and collect via UPI/Razorpay; the app tracks who's paid. This is a feature trainers will *pay* for because it makes *them* money — and it's a natural reason to charge a small transaction fee.
- **Branded PDF / shareable plan card.** One-tap export of the plan as a clean, logo'd PDF or image the client can save. Cheap to build, feels premium, reinforces the trainer's brand.
- **Plan templates (save & reuse).** Trainer saves a good plan as a template and applies it to similar clients in one tap. Big time-saver for trainers with many similar clients; pairs well with the AI draft.

### Engagement / retention (borrow from your StudyTrack DNA)

- **Streaks & gamification.** Workout-day streaks and weekly badges — the same mechanic as StudyTrack's streak tracker — keep clients opening the app.
- **Habit add-ons:** water intake, steps, and sleep check-ins on the client home screen. Lightweight, daily, sticky.
- **In-app trainer ↔ client notes/chat.** A thin comment thread on the plan so feedback doesn't get lost in WhatsApp scroll.

### Later / scale

- **Gym / multi-trainer mode.** One gym account with several trainers and a shared client pool — opens a higher-priced tier.
- **Auto monthly re-plan.** On the 1st, auto-generate next month's draft from the latest weight and adherence, waiting for trainer review.
- **Body-fat / BMI trends & smart-scale or wearable import.** Deeper progress analytics for data-minded trainers.
- **Multi-language client view** (Hindi, Tamil, Malayalam, etc.) — your client base isn't all English-first, and this lowers friction a lot.

**My pick for v1.5, right after the MVP:** client self-intake link, progress photos, WhatsApp reminders, and workout check-off. Those four do the most to make the product sticky and shareable without much extra build cost. Payment collection is the strongest *paid* addition once you have active trainers.

---

## Appendix A — Production AI prompt, JSON schema & validation

### Full prompt (copy-paste ready)

**System message:**

```
You are a certified strength & conditioning and nutrition coach generating a
one-month STARTER plan that a human trainer will review and edit before use.

HARD RULES:
1. Respect the provided calorie and macro targets exactly. Do NOT recalculate them.
   The day's meals must sum to within 10% of the calorie target.
2. Build the diet ONLY from foods allowed by diet_preference:
   - vegetarian : no meat, no fish, no egg. Dairy allowed (milk, paneer, curd, ghee).
   - non_veg    : anything allowed, including chicken, fish, egg, meat.
   - eggetarian : vegetarian + egg allowed; NO meat, NO fish.
   - jain       : strict vegetarian AND no onion, garlic, potato, or any root
                  vegetable (no carrot, radish, beetroot, ginger, sweet potato).
                  Use paneer, dal, legumes, grains, leafy & above-ground veg,
                  fruits, nuts, dairy. Prefer meals finished before sunset.
3. Tailor workout intensity and impact to age, and volume bias to gender, per the
   age/gender notes provided.
4. If medical notes are present, avoid contraindicated movements and foods and add
   a short caution in the relevant exercise/meal "notes" field.
5. Use simple, affordable Indian foods.
6. Output ONLY valid JSON matching the schema. No markdown, no code fences, no prose.
```

**User message (fill the {placeholders} from the client + formula output):**

```
Client: {gender}, {age}y, {height_cm} cm, {weight_kg} kg
Goal: {goal}
Activity: {activity_level}
Diet preference: {diet_preference}
Daily targets: {calories} kcal | protein {protein_g} g | carbs {carbs_g} g | fat {fat_g} g
Workout: {days_per_week} days/week, split = {split}
Age/gender notes: {age_gender_modifier_text}
Medical notes / injuries / allergies: {medical_notes or "none"}

Return JSON only, matching this schema exactly.
```

### JSON schema (what the model must return)

```json
{
  "workout": [
    {
      "day_label": "Day 1 - Push",
      "focus": "Chest, shoulders, triceps",
      "exercises": [
        {
          "name": "Incline Dumbbell Press",
          "sets": 3,
          "reps": "8-12",
          "rest_sec": 90,
          "notes": "Controlled tempo; stop 1-2 reps short of failure"
        }
      ]
    }
  ],
  "diet": [
    {
      "meal": "Breakfast",
      "items": [
        { "food": "Oats with milk", "qty": "60 g oats + 200 ml milk", "kcal": 320 },
        { "food": "Banana", "qty": "1 medium", "kcal": 105 }
      ],
      "meal_kcal": 425
    }
  ],
  "weekly_progression": "Add 2.5 kg or 1 rep per lift each week once all sets hit the top of the rep range."
}
```

### Validation & retry logic (pseudocode)

```
BANNED = {
  vegetarian: [chicken, mutton, beef, pork, fish, prawn, egg, ...],
  eggetarian: [chicken, mutton, beef, pork, fish, prawn, ...],          // egg allowed
  jain:       [onion, garlic, potato, carrot, radish, beetroot,
               ginger, sweet potato, chicken, fish, egg, meat, ...],
  non_veg:    []                                                        // nothing banned
}

function generatePlan(client, targets):
    for attempt in 1..2:
        raw  = callClaude(system, user)          // model = claude-sonnet, low temp
        json = parseJsonSafely(stripCodeFences(raw))
        if json is null: continue                // bad JSON -> retry

        if not matchesSchema(json): continue     // missing keys -> retry

        # calorie sanity
        total = sum(meal.meal_kcal for meal in json.diet)
        if abs(total - targets.calories) > 0.10 * targets.calories: continue

        # diet-preference safety (the critical guard)
        if containsBanned(json.diet, BANNED[client.diet_preference]): continue

        return json                              // passed all checks -> draft plan

    return staticTemplate(client, targets)       // safe fallback, never blank


function containsBanned(diet, bannedList):
    text = lowercase(all food names + qty in diet)
    return any(word in text for word in bannedList)
```

Notes:
- Keep temperature low (~0.4) so output stays structured and on-target.
- `containsBanned` is a substring scan — cheap and catches the obvious violations. Expand the word lists over time as you see what the model produces.
- The static fallback should itself be preference-safe (have a prebuilt veg / non-veg / egg / jain skeleton) so even the fallback never breaks a dietary rule.
- Log every retry and fallback so you can monitor how often generation misbehaves and tune the prompt.
