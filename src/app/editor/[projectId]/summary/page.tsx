import { redirect } from 'next/navigation'

/** The Furniture summary moved into the project (Floor plan → Furniture & sourcing). Old links and bookmarks land there. */
export default async function OldSummaryRedirect({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  redirect(`/planner/projects/${projectId}/furniture`)
}
