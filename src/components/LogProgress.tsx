"use client";
import { useState, useTransition } from "react";
import { logProgress } from "@/app/p/[token]/actions";

export default function LogProgress({ token }: { token: string }) {
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  return (
    <form
      action={(fd) =>
        start(async () => {
          const res = await logProgress(token, fd);
          setMsg(res.ok ? "Logged! 💪" : res.error || "Something went wrong.");
        })
      }
      className="card space-y-3"
    >
      <div>
        <label className="label">Weight (kg)</label>
        <input className="input" type="number" step="0.1" name="weight_kg" required />
      </div>
      <div>
        <label className="label">Note (optional)</label>
        <input className="input" name="notes" placeholder="How are you feeling?" />
      </div>
      <button className="btn btn-lime w-full" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Log progress"}
      </button>
      {msg && <p className="text-center text-sm text-lime">{msg}</p>}
    </form>
  );
}
