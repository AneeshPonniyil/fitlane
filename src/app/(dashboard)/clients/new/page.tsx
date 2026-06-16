import Link from "next/link";
import { createClientAndPlan } from "../../actions";

export default function NewClient({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  return (
    <main className="py-8">
      <Link href="/dashboard" className="text-sm text-white/50 hover:text-white">
        ← Back to dashboard
      </Link>
      <h1 className="mt-3 text-2xl font-bold">Add client</h1>
      <p className="text-sm text-white/50">
        Saving generates a draft plan you can edit before publishing.
      </p>

      {searchParams.error && (
        <p className="mt-4 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {searchParams.error}
        </p>
      )}

      <form action={createClientAndPlan} className="mt-6 grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Name</label>
          <input className="input" name="name" required />
        </div>
        <div>
          <label className="label">Phone</label>
          <input className="input" name="phone" />
        </div>
        <div>
          <label className="label">Gender</label>
          <select className="input" name="gender" required defaultValue="male">
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label className="label">Age</label>
          <input className="input" type="number" name="age" min={10} max={100} required />
        </div>
        <div>
          <label className="label">Height (cm)</label>
          <input className="input" type="number" name="height_cm" step="0.1" required />
        </div>
        <div>
          <label className="label">Weight (kg)</label>
          <input className="input" type="number" name="weight_kg" step="0.1" required />
        </div>
        <div>
          <label className="label">Goal</label>
          <select className="input" name="goal" required defaultValue="stay_fit">
            <option value="weight_loss">Weight loss</option>
            <option value="stay_fit">Stay fit</option>
            <option value="muscle_build">Muscle build</option>
            <option value="weight_gain">Weight gain</option>
          </select>
        </div>
        <div>
          <label className="label">Diet preference</label>
          <select className="input" name="diet_preference" required defaultValue="vegetarian">
            <option value="vegetarian">Vegetarian</option>
            <option value="non_veg">Non-veg</option>
            <option value="eggetarian">Eggetarian</option>
            <option value="jain">Jain</option>
          </select>
        </div>
        <div>
          <label className="label">Activity level</label>
          <select className="input" name="activity_level" required defaultValue="moderate">
            <option value="sedentary">Sedentary</option>
            <option value="light">Light (1–3 d/wk)</option>
            <option value="moderate">Moderate (3–5)</option>
            <option value="active">Active (6–7)</option>
            <option value="very_active">Very active</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label">Medical notes (injuries, conditions, allergies)</label>
          <textarea className="input" name="medical_notes" rows={3} />
        </div>
        <div className="sm:col-span-2">
          <button className="btn btn-lime w-full" type="submit">
            Save &amp; generate plan
          </button>
          <p className="mt-2 text-center text-xs text-white/40">
            This runs the formula engine then the AI draft — may take a few seconds.
          </p>
        </div>
      </form>
    </main>
  );
}
