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
- The view is the `setor` search param on `/`: a sector id seats the camera there, no param is the aerial view. No separate state for it. Why: the 3D view and the card can never disagree, and links are shareable.
- 3D stadium: all dimensions, ring shapes, every chair position, aisles, the aerial camera and the flight paths live in `src/lib/stadium-geometry.ts` (pure TS, no three.js, unit-tested); `src/components/stadium3d/` only draws them (canvas textures in `textures.ts`). Why: seats and flights stay testable and the model and camera cannot drift apart.
- All chairs share one `InstancedMesh`, one geometry and one material; chairs never cast shadows, and static shadow maps render once (`shadowMap.autoUpdate = false`). Why: tens of thousands of chairs must run on phones with one chair draw call.
- `Stadium3D` is loaded with `React.lazy` behind `<ClientOnly>` and renders with `frameloop="demand"`; camera state lives in refs, anything that moves calls `invalidate()`, and `Ticker` invalidates at a capped rate for the LED ribbons (off with reduced motion). Why: three.js is browser-only, and an idle view should not run at full frame rate.
- Sector picking in the aerial view is done by `Stadium3D`'s own pointer handlers through `SceneApi.pick` (raycast on the sector glow meshes), not R3F events. Why: the wrapper captures the pointer for look-around drags.
- The 3D wrapper sets `data-scene-ready` after the first frame, `data-seat="<sector id>"` (or `aerea`) when the camera arrives and `data-hover` with the lit sector; browser checks wait on these.

- Stadium additions are batched into static meshes by material in `StadiumDetails.tsx`; dimensional placement stays in the pure geometry module. Why: detailed shelters, trophy and trusses must not add hundreds of draw calls.
- The physical roof has a separate colour-disabled shadow caster independent of the aerial fade; daylight uses one fixed sun and a local PMREM environment. Why: hiding the roof for selection must not remove its static solar shadows or depend on an external HDR download.
- Original marks are served from CDN asset pointers and composited into canvas textures; invalidate after image loads. Why: headers, flags and screens share real artwork without blocking the whole stadium while images load.
- Pin Three.js and its types to the same tested stable minor; use PCF shadows with the R3F demand renderer. Why: the newer native-depth shadow pipeline did not produce visible solar shadows in the tested scene.

- Keep the roof opening as its own analytic ellipse, separate from the rounded pitch-clearance bowl; membrane, ribs and lights use it. Why: a rectangular seating layout must never square off the skyline.
- Cut access voids from both row meshes and seat instances with the same pure predicate; batch tunnel liners and the west press gallery. Why: painted dark rectangles are not tunnels and chairs must not obstruct entrances.
- Turf uses hosted CC0 photographic color, normal and roughness maps with painted markings preserved; folding chairs share a contoured PBR shell. Why: real surface detail stays lightweight and consistent between sectors.
