# Writing a model

A model is one function. The Stage calls it, adds `group` to the scene, and drives it from the lesson state.

```js
export default async function create({ stage, plane, data }) {
  return {
    group,                    // THREE.Group
    parts: { lv: Object3D },  // ids used by hotspots, highlights and "pick" challenges; set obj.userData.part = id
    pickables: [Object3D],    // what the pointer can hit
    anchor(hotspotId, out) {},// write the hotspot's world position into `out`; return false to hide it
    update(live, dt) {},      // draw from live.params / live.layers / live.explode / live.section / live.time
    measure(live) {},         // { id: { label, value, unit, text } } — read by the HUD, challenges and tutor
    timeline(live) {},        // optional { max, rate } when these depend on parameters
  };
}
```

Rules that keep scenes scrubbable and testable:

- `update` draws from `live` alone. Do not accumulate time inside a model; the learner can drag time backwards.
- `measure` returns the same numbers the picture is drawn from. Never a separate "display" value.
- One material per part, or a highlight on one part will light another.
- Anything the cross-section should cut gets `material.clippingPlanes = [plane]` and a closed mesh.
