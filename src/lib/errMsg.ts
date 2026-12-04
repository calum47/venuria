/** The message of a thrown value (an Error, or a Supabase/PostgREST error object), or the fallback when it has none. */
export function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : fallback
}
