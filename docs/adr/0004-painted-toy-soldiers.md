# Units render as painted toy soldiers, animated in the vertex shader

Supersedes the look described in ADR-0003. Its rendering decision stays: one merged
geometry per Unit Type, one InstancedMesh per army × type, no asset pipeline.

ADR-0003's faceted silhouettes on a black grid were chosen to extend the site's dark
engineering aesthetic. The site has since moved to a painted, toy-like world (marigold,
cobalt, tomato, cream, navy, Nunito type), and next to it the game looked unfinished: four
types that were hard to tell apart, no limbs, and a grid instead of a place.

Each Unit Type is now a complete toy figure on a stand, modelled in code in
`src/components/projects/army-clash/units.js` with a small kit (bevelled boxes, turned
profiles, swept limbs) and merged into one geometry: about 3,600 to 3,850 triangles for
infantry and 6,300 for cavalry, or roughly 2,300 to 2,650 and 4,000 on phones and small
machines. Every vertex carries its paint, finish and the part it belongs to. The vertex
shader poses the parts from eight floats per instance: gait, blow, bow draw, rout, health.

`figures.js` derives those floats from what the simulation already exposes (positions, yaw,
health, cooldowns, targets, fleeing). The simulation in `src/lib/army-clash/` is unchanged and
knows nothing about any of it. Frames are interpolated between two ticks, so the slow-motion
climax is smooth.

## Considered options

- **Rigged glTF characters with baked animation textures** (ADR-0002): rejected again. It
  needs an art pipeline and licences for a result the shader reaches with four pose functions.
- **Separate instanced meshes per limb**: rejected. It multiplies the draw calls by the number
  of limbs and moves the posing work to the CPU.
- **Keeping the silhouettes and only recolouring them**: rejected. The shapes were the problem.

## Consequences

- Units cost 8 draw calls in the picture, plus 8 in the shadow pass. Arrows are a ninth
  instanced mesh as before, dust a tenth; ground, sky and scenery are one call each.
- 300 a side runs at the refresh rate (75 fps) on the development machine at 1440 × 900,
  with up to 5.3 million triangles per frame including shadows. Triangles are now the budget to
  watch, where ADR-0003 had room to spare. Lower `detail` in `pickQuality` first; reopen
  ADR-0002's LOD idea only if unit counts grow.
- A new motion is a change to the pose shader and, if it needs a new input, to `figures.js`.
  The lit and the shadow material share the pose, so shadows always follow.
- Health shows as fading, chipping paint, and a fallen Unit stays on the field for a few seconds.
- The camera films the nearest melee instead of `sim.fight`, the average of all hits, which
  points at empty ground when two fights are going on.
