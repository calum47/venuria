import { redirect } from 'next/navigation'

/** "My projects" is now part of Home. Old links and bookmarks land there, keeping the assignee filter. */
export default async function MyProjectsRedirect({ searchParams }: { searchParams: Promise<{ assignee?: string | string[] }> }) {
  const { assignee } = await searchParams
  redirect(typeof assignee === 'string' ? `/planner?assignee=${encodeURIComponent(assignee)}` : '/planner')
}
