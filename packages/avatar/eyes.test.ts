import { expect, test } from "bun:test";
import { eyeGap, eyeScale, normalize, options, spacingStart } from "./src/catalog";
import { rig } from "./src/motion";

test("existing eye settings retain their original calibration", () => {
  for (const eyeSize of [0, 13, 50, 73, 100])
    for (const spacing of [0, 50, 100]) {
      const a = normalize({ eyeSize, spacing });
      const prior = 0.814 + 0.00372 * eyeSize;
      expect(eyeScale(a)).toBeCloseTo(prior);
      expect(eyeGap(a)).toBeCloseTo(Math.max(0.196 + 0.001 * spacing, 0.212 * prior + 0.012));
    }
});
test("the eye range survives saves and keeps both eyes seated on all body shapes", () => {
  for (let body = 0; body < options.body.length; body++)
    for (const taper of [0, 100])
      for (const eyeSize of [-100, 200]) {
        const a = normalize({ body, taper, eyeSize });
        const min = spacingStart(a);
        expect(eyeGap({ ...a, spacing: 200 })).toBeGreaterThan(eyeGap({ ...a, spacing: min }));
        for (const spacing of [-100, 200]) {
          const b = normalize(JSON.parse(JSON.stringify({ ...a, spacing })));
          expect(b.spacing).toBe(spacing);
          expect(eyeScale(b)).toBeCloseTo(eyeSize < 0 ? 0.7 : 1.3);
          expect(eyeGap(b)).toBeGreaterThanOrEqual(0.166);
          expect(eyeGap(b)).toBeLessThanOrEqual(0.346);
          const model = rig(b, true);
          model.update(0.03, 0.2, false);
          const eyes = model.world.getObjectsByProperty("name", "eye");
          expect(eyes.length).toBe(2);
          for (const eye of eyes) {
            expect(Math.abs(eye.position.x)).toBeGreaterThan(eye.scale.x * 0.212);
            expect(eye.position.z).toBeGreaterThan(0.15);
          }
          model.dispose();
        }
      }
});
