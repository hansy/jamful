import type { Avatar, Slot } from "./catalog";
import { options } from "./catalog";
import type { Choices } from "./variants";
import { headChoices } from "./head-choices";
import { faceChoices } from "./face-choices";
import { handChoices } from "./hand-choices";
import { clothingChoices } from "./clothing-choices";

const catalog: Choices = {
  ...headChoices,
  ...faceChoices,
  ...clothingChoices,
  hand: handChoices,
  offhand: handChoices,
};
export function details(a: Avatar, slot: Slot) {
  return catalog[slot]?.[options[slot][a[slot]]];
}
