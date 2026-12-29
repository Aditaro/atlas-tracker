import "server-only";

import type { Story, StoryId } from "@/lib/story/types";
import burden from "./burden.json";
import morning from "./morning.json";
import twice from "./twice.json";

/** The words of each story. Only the server reads these, so a page never carries a chapter you haven't reached. */
export const STORIES = { burden, twice, morning } as unknown as Record<StoryId, Story>;
