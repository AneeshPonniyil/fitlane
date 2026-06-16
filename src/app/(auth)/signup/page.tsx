import Link from "next/link";
import { signup } from "../actions";

export default function SignupPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-5">
      <Link href="/" className="mb-8 text-center text-lg font-bold">
        Fit<span className="text-lime">lane</span>
      </Link>
      <div className="card">
        <h1 className="text-xl font-semibold">Create your account</h1>
        <p className="mt-1 text-sm text-white/50">Start running your roster.</p>
        {searchParams.error && (
          <p className="mt-3 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {searchParams.error}
          </p>
        )}
        <form action={signup} className="mt-5 space-y-4">
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" name="email" required />
          </div>
          <div>
            <label className="label">Password (min 6 characters)</label>
            <input className="input" type="password" name="password" minLength={6} required />
          </div>
          <button className="btn btn-lime w-full" type="submit">Create account</button>
        </form>
        <p className="mt-4 text-center text-sm text-white/50">
          Already have an account?{" "}
          <Link href="/login" className="text-lime hover:underline">Log in</Link>
        </p>
      </div>
    </main>
  );
}
