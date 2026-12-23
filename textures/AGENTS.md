# Textures: from a photo to a PBR material

Read [`/AGENTS.md`](../AGENTS.md) first. This file covers every image that ends up on a surface.

Ask first whether you need an image at all. Brick, plaster, asphalt, paving, glass and painted metal can usually be written as a shader, and `lib/game/materials.ts` has examples. A texture has to beat the procedural version at two metres to earn its memory.

## Input

| Source | May be processed |
| --- | --- |
| Your own photographs | Yes |
| Openly licensed imagery (CC0, CC BY) | Yes, with licence and author recorded |
| Share-alike or non-commercial imagery (CC BY-SA, CC BY-NC) | No. The terms do not fit an MIT repository |
| Google Street View | Only with a licence that permits it. Otherwise look, do not process |
| Stock sites, other games, image search | No |

Raw inputs are never committed. Record where they came from in `source.json`.

## Procedure

1. **Capture.** Straight on, overcast light, no flash. Cover at least 2 × 2 m. Remove people, plates and signs before any upload.
2. **Rectify.** Correct the perspective and lens. Measure one real distance so the scale is known.
3. **Upscale with ChatGPT Image 2.5.** Ask for the same surface, not a nicer one. A prompt that works:

   > Restore this rectified photo of a wall as a flat, evenly lit material scan. Keep the exact position, size and count of every brick, joint, crack and stain. Remove all shadows, highlights and reflections. Do not add lettering, logos or new objects.

4. **Compare.** Overlay the result on the input at 50%. Joints, cracks and stains must line up within 1% of the width. If the model invented something, reject the output and run it again.
5. **Split into maps.** One flat picture does not contain all of them, so derive them in this order:
   1. *Height* from photogrammetry or several photos under moving light. If you only have one photo, use a depth estimate and correct it by hand against what you know: joints are recessed, sills stick out.
   2. *Normal* from height, at the real scale in metres.
   3. *AO* from height, with a radius of 5 cm or less.
   4. *Roughness* from material masks. Mask brick, mortar, paint, metal and dirt, give each one a value from the table below, then add wear.
   5. *Metalness* from the bare-metal mask.
6. **Make it tile.** Then look at a 6 × 6 repeat from ten metres away.
7. **Check it in the engine** at 07:00, 13:00, 18:00 and 22:00, dry and wet.

## Maps

| Map | File | Color space | Rules |
| --- | --- | --- | --- |
| Albedo | `albedo` | sRGB | No light, no shadow. Dry values between 30 and 240. Charcoal is about 50, fresh snow about 240 |
| Normal | `normal` | Linear | OpenGL convention, green points up. Rebuild Z after compression |
| Roughness | `orm`, green | Linear | Must vary. A flat grey map is a rejection |
| Ambient occlusion | `orm`, red | Linear | Small cavities only. Large-scale occlusion belongs to the renderer |
| Metalness | `orm`, blue | Linear | 0 or 1. Values in between only at the edge of rust or dirt |
| Height | `height` | Linear | Optional, for parallax within five metres |

Roughness is what makes a surface believable. Start here and adjust to the photo:

| Surface | Roughness |
| --- | --- |
| Wet asphalt | 0.10 to 0.30 |
| Window glass | 0.05 to 0.10 |
| Painted metal | 0.30 to 0.50 |
| Dry asphalt | 0.75 to 0.90 |
| Brick, raw concrete | 0.80 to 0.95 |

## Resolution budgets

| Surface | Texel density | Largest map |
| --- | --- | --- |
| Hero surface, reachable, eye level | 1,024 px/m | 4096 |
| Facade up to 6 m | 512 px/m | 2048 |
| Facade above 6 m, roofs | 128 px/m | 1024 |
| Roads and pavement | 512 px/m plus a detail normal | 2048 |
| Props | 512 px/m | 1024 |

- Browser builds use half of these sizes.
- Power-of-two sizes, full mip chain, KTX2. Use UASTC for `normal` and `orm`, whose channels are unrelated and bleed under ETC1S. Use ETC1S for `albedo`.
- One sector may use 64 MB of unique texture memory in the browser.
- Pack AO, roughness and metalness into one `orm` file.

## Tiling

- No feature may be recognizable twice in one view. Remove the one odd brick, or break it up with a second scale of noise.
- Physical size is part of the file. `source.json` states the width in metres.
- Trim sheets are preferred for cornices, frames and kerbs.

## Light consistency

- All albedo maps are neutral: white balance at 6500 K, calibrated against a grey card where possible.
- A wall next to a road must look right under the same sun. Check pairs of materials, not single ones.
- Wetness is applied by the shader. Never paint it in.
- Emissive maps are only for things that emit light.

## Files

```
textures/<territory>/<material>/
  albedo.ktx2  normal.ktx2  orm.ktx2  height.ktx2 (optional)
  source.json      origin, licence, width in metres, model, prompt, manual edits
  preview.webp     512 px, lit from the upper left
```

```json
{
  "origin": "Own photographs, Rua dos Remédios, 14 March 2027",
  "licence": "CC0 1.0",
  "widthMetres": 2.4,
  "model": "ChatGPT Image 2.5",
  "prompt": "Restore this rectified photo of a wall as a flat, evenly lit material scan...",
  "manualEdits": ["Removed one dark brick that made the tile visible"]
}
```

## Accepted and rejected

| Accepted | Rejected |
| --- | --- |
| Details that match the photo in position and count | Invented bricks, windows or cracks |
| Neutral albedo | Baked shadow, sun patches, vignetting |
| Roughness that follows wear and dirt | Roughness made by inverting the albedo |
| Tiling that survives a 6 × 6 check | Visible repeats or seams |
| Manual painting that stays photorealistic | Stylized or oversharpened surfaces |
| A complete `source.json` | "Found online" |
