import type { LayoutObject } from '@/types'

/**
 * The Plan Editor's copy/paste clipboard. In the app only (not the system clipboard), so it also works from one area to
 * another; it lasts until the page is reloaded.
 */
export type EditorClipboard = { roomId: string | null; objects: LayoutObject[] }

let clipboard: EditorClipboard | null = null

export const getEditorClipboard = () => clipboard
export function setEditorClipboard(next: EditorClipboard | null) { clipboard = next }
