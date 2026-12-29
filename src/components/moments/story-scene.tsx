"use client";

import { ART } from "@/components/story/art";
import { Scene } from "@/components/story/sprite";
import type { Moment } from "@/lib/moments";

/** A scene from the story across the whole screen, between two black bars like a film. */
export default function StoryScene({ story }: { story: NonNullable<Moment["story"]> }) {
  const { backdrop, foes } = ART[story.id];
  return (
    <div className="m-film absolute inset-x-0 top-[14%] overflow-hidden border-y border-border">
      <div className={story.foe ? "" : "m-pan w-[150%]"}><Scene backdrop={backdrop} foe={story.foe ? foes[story.foe] : undefined} fallen={!!story.foe} /></div>
    </div>
  );
}
