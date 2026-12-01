/** Title row shared by every page of the couple's area. */
export default function PageHeader({ title, hint, children }: { title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-4xl font-semibold tracking-tight text-gray-900">{title}</h1>
        {hint && <p className="mt-1 max-w-2xl text-sm text-gray-500">{hint}</p>}
      </div>
      {children}
    </div>
  )
}
