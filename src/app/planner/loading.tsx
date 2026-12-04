/** Shown under the top bar while a planner page loads, so a click answers at once. */
export default function PlannerLoading() {
  return (
    <main className="px-4 py-8 sm:px-6" aria-busy="true">
      <div className="mx-auto max-w-5xl animate-pulse space-y-4 3xl:max-w-[88rem]">
        <div className="h-9 w-48 rounded-lg bg-gray-200/70" />
        <div className="h-24 rounded-2xl bg-gray-200/50" />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="h-80 rounded-2xl bg-gray-200/40" />
          <div className="h-56 rounded-2xl bg-gray-200/40" />
        </div>
      </div>
    </main>
  )
}
