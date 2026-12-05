# PDF export

Code: `src/lib/pdfExport/` (jsPDF). Payments PDF: `src/lib/pdfPayments*.ts`.

- Exported from the Furniture summary page. Sections are picked per export; the planner ticks which areas to include.
- Language follows the account's app language (Settings): `en`/`es` today, more later.
- Look settings per team, edited by the Manager only: fonts, colours, separate title and body sizes, team logo (bottom left or centre).
- Venuria's logo prints on every page and can't be hidden. The 2D plan exports as JPG.
- Furniture counts use `furnitureDemand.ts` (shared-pieces ticks). Table settings show in the counts.
- Redesign wanted (check what has shipped before working on it): cover page, header and footer, tables, floor plans; Seating chart section removed (table close-ups cover it); a VIPs & speeches page with photo, name, tags and details.
