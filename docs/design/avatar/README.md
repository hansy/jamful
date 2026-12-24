# Avatar studio concepts

[Open the procedural editor](chunky.html) in a WebGL 2 browser. Run `bun docs/design/avatar/build-chunky.mjs` from the repository root to rebuild this standalone copy from the extension source. Its saved configuration stays separate from the installed extension.

The character engine lives in `packages/avatar`. The editor and popup use the same seeded configuration. Wardrobe previews and the sample party share one compact renderer. Run `bun test packages/avatar` for the engine checks.

## Wardrobe and fitting

[Preview eight rendered outfits](wardrobe-preview.png). The editor builds all shapes, finishes and animation at runtime. The screenshot is documentation only.

Each style in Body, Face, Outfit and Gear that supports item choices declares two rows of three alternatives. The catalog joins the four choice tables in `packages/avatar/src/details.ts`. Use `variant` in builders and `choiceKey` when storing a selection. Preserve the slot and item indices so saved outfits continue to work. The old numeric item sliders do not map to these new designs. The base style, colors, proportions and local save remain available.

The tests compare mesh transforms and samples across the nine combinations at both levels of detail. They also check bounds during animated turns. Bounds help catch detached items but cannot detect every surface intersection. Check new styles in the rotating preview, especially dense neckwear, large brows under a brim, and gear in both hands.

## Body proportions

[Compare four builds](body-range.png). In Body → Shape, adjust width, height and taper. Body → Limbs controls reach, leg length, thickness, hand size and foot size. Locking Limbs keeps hand and foot proportions through a shuffle. Gloves and boots still have independent style choices.

The percentages refer to the neutral character. A hand scales around its grip. Foot size changes width and depth, with a smaller height change to keep the soles planted. Poses that need both hands on the same object preserve their contact points. Previously saved proportions away from the midpoint may look a little more pronounced under the new calibration.

## Collision checks

[Open the fit lab](fit-lab.html). Case 0 approximates the purple pilot from the reference. Drag to rotate, scrub through a turn, or run up to 2,500 generated outfits at either detail level. The lab keeps the latest 100 flagged cases in local browser storage. Select a result to replay its first flagged frame. Red boxes indicate potential intersections and orange boxes indicate attachment gaps. The lab uses a separate storage key and does not edit saved avatars.

The engine fits hair and beards before binding springs. During animation, it measures mesh bounds relative to the torso after secondary motion. New named torso attachments participate in handheld clearance automatically. Beard bounds follow groups of triangles so a curved lock does not occupy the empty space below it. The solver adjusts facial hair, foot placement, and hand assemblies, then reconnects the limbs. Intended contact at mounts, garment seams and hair roots is allowed.

The lab checks handheld clearance, grip contact, beard and boot separation, and headwear contact. It does not independently test all pairs of clothing surfaces. The tests in `packages/avatar/collision.test.ts` additionally check the pilot’s earcup links and fringe. Use `bun docs/design/avatar/build-chunky.mjs` to rebuild the studio and lab together.

## Secondary motion

[Watch the motion preview](motion-preview.mp4) or drag the character in [the studio](chunky.html) and release. The wizard’s cone bends above the band, the ends of the scarf trail their knot, and the lantern swings beneath its handle. The preview is a recording of the procedural renderer. Neither the editor nor the extension loads the video.

Use `flex` in `packages/avatar/src/physics.ts` on a group that includes the moving part and any trim that must follow it. The pivot is in group coordinates. For a bend, choose the axis pointing along the part and give the length a negative sign if that axis points back towards the root. Keep rigid attachments on the fixed side of the pivot. Swing joints rotate around the pivot. The level mode uses gravity and a bounded angle for liquid surfaces and sand.

The studio uses a second spring for delayed tip movement. The compact renderer updates at most about 30 times per second with one spring stage. Static item cards skip the simulation. Each active rig owns its deformed geometry and restores shared meshes on disposal. Reduced motion restores the original vertices and joint transforms.

Run `bun test packages/avatar` after changing attachments. The physics tests exercise both grips through 28 frames for all nine designs of each handheld. The bounds checks cannot detect every visual overlap. Inspect intermediate frames on turns and landings, especially with a scarf, beard, and layered back equipment.

## Earlier design study

Open [studio.html](studio.html) in a WebGL-enabled browser. [Compare all three directions](concepts.webp).

This standalone design study explores a new extension tab opened from the player's squad avatar. The game and friends in Widget preview are illustrative. Click your character to return to the editor. Save avatar stores the draft and theme locally. The first visit rolls a body and color with a consistent sprout and headset. Randomize rolls the entire outfit.

To rebuild from this directory, run `npm ci --ignore-scripts` followed by `bun build.mjs`. The output embeds the model renderer, icons and font for offline use.
