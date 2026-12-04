/** A short planner code (6 characters, A–Z and 0–9) for a new planner row. Used by admin account creation and team invites. */
export function generatePlannerCode(): string {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}
