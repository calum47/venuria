/** Shown inside the project layout while a section loads: the header and sidebar stay, only this area waits. */
export default function ProjectSectionLoading() {
  return (
    <main className="px-4 py-8 sm:px-6" aria-busy="true">
      <div className="mx-auto max-w-6xl animate-pulse space-y-4 3xl:max-w-[100rem]">
        <div className="h-8 w-56 rounded-lg bg-gray-200/70" />
        <div className="h-4 w-80 rounded bg-gray-200/60" />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="h-28 rounded-2xl bg-gray-200/50" />
          <div className="h-28 rounded-2xl bg-gray-200/50" />
          <div className="h-28 rounded-2xl bg-gray-200/50" />
        </div>
        <div className="h-64 rounded-2xl bg-gray-200/40" />
      </div>
    </main>
  )
}
