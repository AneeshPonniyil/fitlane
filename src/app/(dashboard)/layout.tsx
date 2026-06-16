import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div className="mx-auto max-w-5xl px-5">
      <header className="flex items-center justify-between border-b border-white/10 py-4">
        <Link href="/dashboard" className="text-lg font-bold">
          Fit<span className="text-lime">lane</span>
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-white/50">{user.email}</span>
          <form action="/auth/signout" method="post">
            <button className="btn btn-ghost" type="submit">Log out</button>
          </form>
        </div>
      </header>
      {children}
    </div>
  );
}
