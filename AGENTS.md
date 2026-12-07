<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Sectors (ring, side, name, price, height label) live only in `src/lib/sectors.ts`; UI reads from it. Why: one place to change prices.
- The selected sector is the `setor` search param on `/`; the active ring tab is derived from it, not separate state. Why: map, tabs and view can never disagree, and links are shareable.
- 3D stadium: all dimensions, ring shapes and each sector's camera seat live in `src/lib/stadium-geometry.ts` (pure TS, no three.js, unit-tested); `src/components/stadium3d/` only draws them. Why: seat positions stay testable and the model and camera cannot drift apart.
- `Stadium3D` is loaded with `React.lazy` behind `<ClientOnly>` and renders with `frameloop="demand"`; camera state lives in refs and anything that moves the camera calls `invalidate()`. Why: three.js is browser-only, and a static view should not drain phone batteries.
- The 3D wrapper sets `data-scene-ready` after the first frame and `data-seat="<sector id>"` when the camera arrives; browser checks wait on these.
