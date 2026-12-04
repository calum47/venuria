import { redirect } from 'next/navigation'

/** My team is now the Team part of Settings. Old links and bookmarks land there. */
export default function OldTeamPage() {
  redirect('/planner/settings#team')
}
