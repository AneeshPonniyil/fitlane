import Link from "next/link";
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-5 text-center">
      <h1 className="text-3xl font-bold">Not found</h1>
      <p className="mt-2 text-white/50">This page or link doesn&apos;t exist.</p>
      <Link href="/" className="btn btn-lime mt-6">Go home</Link>
    </main>
  );
}
