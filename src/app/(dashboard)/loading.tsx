export default function Loading() {
  return <div aria-label="Loading" className="animate-pulse space-y-5"><div className="h-8 w-56 rounded bg-slate-200"/><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map((item) => <div key={item} className="h-32 rounded-xl bg-white" />)}</div></div>;
}
