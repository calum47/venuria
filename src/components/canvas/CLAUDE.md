# Plan Editor (2D canvas)

Route: `src/app/editor/[projectId]`. Helpers: `src/lib/ceremonyBlock.ts`, `editorClipboard.ts`, `editorLastPlan.ts`, `areaUses.ts`, `furnitureDemand.ts`, `src/lib/utils/autoArrange*`.

## Navigation and selection
- Left-drag on empty canvas pans; Ctrl+drag (also ⌘/Shift+drag on Mac) marquee-selects; wheel/pinch zooms. Shift/⌘/Ctrl+click toggles selection. Opens zoomed out, centred, filling the screen.
- Clicking empty space deselects. Del removes a selected chair.
- Group select = one Konva Transformer on all nodes + ±15° buttons.
- Properties panel: no X/Y/rotation inputs. "Rotation and seating": 8 rotation presets (every 45°), chair sides, add chairs, mirror.
- "Guest mode" is called **Seating plan**. The seat menu pops up next to the chair clicked.
- No Venuria menu, Back to Project or Furniture link in the editor top bar (the project sidebar shows as a rail). Toolbar must fit tablets.

## Areas and uses
- A project with a venue sees every area of that venue in the switcher, with use labels.
- Uses: Ceremony, Cocktail, Dinner, Lunch, Welcome (`project_area_uses`). One use per area, enforced in the app. Change uses via the "Areas" toolbar button.
- The area picker shows once, only when the project has no furniture. The editor reopens the last **area** (not Seating plan/Zones mode), stored in user_metadata `editor_last`.
- An area used only for Welcome defaults to standing capacity, else seated. Cocktail counts as standing, sorts after Ceremony; ES "Cóctel".

## Placing items
- Sizes and availability always come from a venue, rental or vendor catalog, never free-form.
- No stock enforcement at placement time; shortfalls show in the summary.
- Clicking a catalog item adds it at the view centre. New drops, clicks and pastes go to the nearest spot clear of walls, pillars and other furniture (tables reserve room for chairs). Moving existing items may overlap.
- Paste clears the table label. Undo history is per area, reset on area switch or reload; undo doesn't restore guest seats.
- **Ceremony chairs:** button only in the area whose use is Ceremony. No parent row: each chair carries `extra_data.ceremony` {blockId,row,side,seat,config}; the block pose is derived from any chair. Rows follow row 1 concentrically unless they have their own curve. Semicircle default: end seats ~60° each side, 150 cm aisle.
- **Zones:** rectangles or freeform polygons (Dance Floor etc.).
- **Table settings** (plates, cutlery, glasses, candles, flowers): applied per table through team-wide templates any member can edit. Applying a template affects the current area only; Sweetheart and cocktail tables are set individually. Shown in summary counts, the PDF and a 2D indicator.
- 3D ("View in 3D") is hidden everywhere for now.

## Furniture summary
- Per item, the planner ticks areas that share the same pieces (`project_item_reuse`): need = max of ticked areas + sum of the rest. Items in exactly 2 areas get one "Same pieces in both areas" tick. `furnitureDemand.ts` feeds the summary, PDF and vendor materials.

## Auto-Arrange (Distribución automática)
- Only adds furniture; never moves or removes it. Existing furniture and every zone are no-go areas.
- Dining tables only (no cocktail or tall tables). Each table gets its maximum chairs; never blocks on seats vs guests.
- Fixed ~90 cm clearance, tables spread evenly.
- "Balance around Sweetheart Table": mirrored left/right pairs either side of a centre aisle from the couple's facing direction; an odd table sits on the centre line.
- Never places the Sweetheart Table (2-person, both chairs on one edge); if none exists it tells the planner to add one first.
- Placed tables behave exactly like hand-placed ones.
