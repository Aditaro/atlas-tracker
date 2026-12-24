/** Short, optional prompts. The date chooses a stable set, so reopening today
 * never changes the question underneath a half-written reflection. */
export type ReflectionPromptSet = { title: string; questions: readonly string[] };

const DAILY_PROMPTS: readonly ReflectionPromptSet[] = [
  { title: "Notice the day", questions: ["What happened?", "What helped or mattered?", "What is one kind next step?"] },
  { title: "Learn from the day", questions: ["What gave you energy?", "What created friction?", "What would make tomorrow 1% easier?"] },
  { title: "Make room for reality", questions: ["What is true about today?", "What was difficult?", "What would you say to a friend in the same spot?"] },
];

function indexFor(date: string, length: number): number {
  let total = 0;
  for (const char of date) total = (total * 31 + char.charCodeAt(0)) >>> 0;
  return total % length;
}

export function dailyReflectionPrompts(date: string): ReflectionPromptSet {
  return DAILY_PROMPTS[indexFor(date, DAILY_PROMPTS.length)];
}

export function promptTemplate(prompt: ReflectionPromptSet): string {
  return prompt.questions.map((question) => `## ${question}\n\n`).join("\n").trimEnd() + "\n";
}

export function weeklyReviewTemplate(weekOf: string): string {
  return `# Weekly review — week of ${weekOf}\n\n## What went well?\n\n\n## What created friction?\n\n\n## One plan to keep or change\n\n`;
}
