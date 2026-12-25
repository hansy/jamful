import type { Avatar, Slot } from "./catalog";
export type Choice = [string, string, string, string];
export type Choices = Partial<Record<Slot, Record<string, [Choice, Choice]>>>;
export function choiceKey(a: Avatar, k: Slot, i: number) {
  return `choice_${k}_${a[k]}_${i}` as const;
}
export function variant(a: Avatar, k: Slot, i: number): 0 | 1 | 2 {
  const n = a[choiceKey(a, k, i)];
  return n === 1 || n === 2 ? n : 0;
}
