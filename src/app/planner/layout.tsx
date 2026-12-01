import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import PlannerNav from '@/components/nav/PlannerNav'

/** Wraps every /planner/* screen with the persistent nav. If the planner row is missing, renders children without the nav instead of failing. */
export default async function PlannerLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {ctx && (
        <PlannerNav
          plannerName={ctx.planner.name}
          role={ctx.planner.role}
          teamName={ctx.team.name}
          lastProjectId={ctx.lastProjectId}
          lastPath={ctx.lastPath}
          vendorName={ctx.vendor?.companyName ?? null}
          vendorTag={ctx.vendorTag}
        />
      )}
      <div className="flex-1">{children}</div>
    </div>
  )
}
