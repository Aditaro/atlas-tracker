import type { Foe } from "@/components/story/compose";

/** Which frames to play, without the drawings themselves. */
export type Moves = Pick<Foe, "idle" | "hit" | "attack" | "fall">;
export const movesOf = ({ idle, hit, attack, fall }: Moves): Moves => ({ idle, hit, attack, fall });
