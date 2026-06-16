import Link from "next/link";
import { login } from "../actions";

export default function LoginPage({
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
        <h1 className="text-xl font-semibold">Welcome back</h1>
        {searchParams.error && (
          <p className="mt-3 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {searchParams.error}
          </p>
        )}
        <form action={login} className="mt-5 space-y-4">
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" name="email" required />
          </div>
          <div>
            <label className="label">Password</label>
            <input className="input" type="password" name="password" required />
          </div>
          <button className="btn btn-lime w-full" type="submit">Log in</button>
        </form>
        <p className="mt-4 text-center text-sm text-white/50">
          New here?{" "}
          <Link href="/signup" className="text-lime hover:underline">Create an account</Link>
        </p>
      </div>
    </main>
  );
}
