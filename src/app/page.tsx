import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto max-w-5xl px-5">
      {/* nav */}
      <header className="flex items-center justify-between py-6">
        <span className="text-lg font-bold tracking-tight">
          Fit<span className="text-lime">lane</span>
        </span>
        <nav className="flex items-center gap-3 text-sm">
          <Link href="/login" className="text-white/70 hover:text-white">
            Log in
          </Link>
          <Link href="/signup" className="btn btn-lime">
            Get Started
          </Link>
        </nav>
      </header>

      {/* hero */}
      <section className="py-16 text-center">
        <h1 className="mx-auto max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">
          Run your entire client roster from your phone.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-white/70">
          Personalised workout + diet plans, auto-built from each client&apos;s
          stats — you just review, tweak, and send.
        </p>
        <div className="mt-8">
          <Link href="/signup" className="btn btn-lime px-6 py-3 text-base">
            Get Started
          </Link>
        </div>
      </section>

      {/* problem */}
      <section className="mx-auto max-w-2xl border-y border-white/10 py-10 text-center text-white/70">
        <p>
          Freelance trainers keep client details, plans, and progress scattered
          across WhatsApp chats, notebooks, and spreadsheets. Nothing connects,
          plans get lost, and &quot;what was their weight last month?&quot; has
          no answer. Fitlane puts every client, plan, and result in one place
          built for trainers.
        </p>
      </section>

      {/* benefits */}
      <section className="grid gap-5 py-14 sm:grid-cols-3">
        {[
          {
            t: "Auto-built plans",
            d: "A full month of workout + diet drafted from each client's age, gender, weight, goal, and food type.",
          },
          {
            t: "Everything in one place",
            d: "Client profiles, plans, progress photos, and adherence — instead of five scattered apps.",
          },
          {
            t: "Clients stay on track",
            d: "Each client gets a simple private link with today's workout, their diet, and a progress chart.",
          },
        ].map((b) => (
          <div key={b.t} className="card">
            <div className="mb-3 h-8 w-8 rounded-md bg-lime/20 ring-1 ring-lime/40" />
            <h3 className="font-semibold">{b.t}</h3>
            <p className="mt-2 text-sm text-white/60">{b.d}</p>
          </div>
        ))}
      </section>

      {/* closing CTA */}
      <section className="py-12 text-center">
        <Link href="/signup" className="btn btn-lime px-6 py-3 text-base">
          Get Started
        </Link>
      </section>

      <footer className="border-t border-white/10 py-8 text-center text-sm text-white/40">
        <p>
          Fitlane · <Link href="/signup" className="hover:text-white">Pricing</Link> ·{" "}
          <a href="mailto:hello@fitlane.app" className="hover:text-white">Contact</a>
        </p>
      </footer>
    </main>
  );
}
