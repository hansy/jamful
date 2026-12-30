# Avatars

Draws the avatars for the extension and the website with three.js. Nothing is a picture: shapes, finishes and movement
are made as it runs. `catalog.ts` lists what there is to pick, `pack.ts` turns an avatar into the short text the server
stores, and `engine.ts` draws it.

## Changing styles

- Saved avatars name a style by its place in the list. Keep the order of slots and items, and add new ones at the end.
- A style can have two rows of three choices, in the tables joined by `details.ts`. Read them with `variant` in the code
  that builds the style, and use `choiceKey` to store one.
- Look at a new style while it turns, above all with thick neckwear, big brows under a brim, and gear in both hands.

## Fit

Hair and beards are fitted first. While it moves, `collision.ts` measures the parts and moves facial hair, feet and hands
out of each other's way. A new named part on the torso is taken into account by itself.

## Movement

`flex` in `physics.ts` makes a part bend, swing or stay level. Give it the group with the moving part and its trim. The
pivot is in that group's coordinates, and a negative length means the part points back towards where it is attached. The
small version updates at most 30 times a second. Still pictures and reduced motion skip it.

## The fit lab

`bun run fuzz:avatar`, from the repo root, prints the page to open. It makes random outfits, takes each through 17 poses, and
lists those where parts collide or come loose, so you can look at them. The same number always gives the same outfit. Run it
after changing anything that is attached. It only looks at gear, beards, boots, grips and hats, and a box can be flagged
where nothing really touches, so look before changing a fit.
