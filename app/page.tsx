import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-stone-950 p-8 text-stone-100">
      <h1 className="text-4xl font-semibold tracking-tight">Card Games</h1>
      <Link
        href="/shengji"
        className="rounded-xl border border-stone-700 bg-stone-900 px-6 py-4 transition hover:border-amber-400 hover:bg-stone-800"
      >
        <div className="text-xl font-semibold">升级 Shengji</div>
        <div className="text-sm text-stone-400">Tractor with three bots</div>
      </Link>
    </main>
  );
}
