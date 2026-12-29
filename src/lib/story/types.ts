/** The shape of a story. The words live in src/content/story, the drawings in src/components/story/art. */

/** A short scene: paragraphs, then one closing line that stands alone. */
export type Scene = { text: string[]; last: string };

export type Boss = {
  /** Also the name of its drawing. */
  id: string;
  name: string;
  /** What to do, in a sentence, as shown beside the fight. */
  how: string;
  /** What it says as its health drops, and on a second try. */
  says: { start: string; half: string; low: string; again: string; beaten: string };
  win: Scene;
  lose: Scene;
  /** Shorter, for the second time and after. */
  loseAgain: Scene;
};

export type Arc = { name: string; chapters: [Chapter, Chapter, Chapter, Chapter]; boss: Boss };
export type Chapter = Scene & { title: string };

export type Story = {
  id: StoryId;
  title: string;
  /** How it feels, in under ten words. */
  feel: string;
  pitch: string;
  /** The one rule of its world. */
  rule: string;
  arcs: Arc[];
  away: Scene;
  rest: Scene;
  /** Shown when every written chapter has been read. */
  waiting: Scene;
};

export const STORY_IDS = ["burden", "twice", "morning"] as const;
export type StoryId = (typeof STORY_IDS)[number];
export const isStory = (s: string | null | undefined): s is StoryId => (STORY_IDS as readonly string[]).includes(s ?? "");
