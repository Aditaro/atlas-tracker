import type { StoryArt } from "@/components/story/compose";
import type { StoryId } from "@/lib/story/types";
import { burden } from "./burden";
import { SKIES } from "./skies";
import { morning } from "./morning";
import { twice } from "./twice";

export const ART: Record<StoryId, StoryArt> = { burden, twice, morning };
for (const id of Object.keys(ART) as StoryId[]) ART[id] = { ...ART[id], backdrop: { rects: [...SKIES[id], ...ART[id].backdrop.rects] } };
