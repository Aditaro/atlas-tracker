import {
  Activity,
  Apple,
  Archive,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Flower2,
  FolderKanban,
  Lightbulb,
  Code2,
  Palette,
  Camera,
  Film,
  Mic,
  Dumbbell,
  Flag,
  Flame,
  LayoutDashboard,
  NotebookPen,
  Repeat,
  Shield,
  Sparkles,
  Timer,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/**
 * The app's information architecture, in one place.
 *
 * Two ideas, deliberately separated:
 *
 *  - A FAMILY is a colour, a spine row and a nav group.
 *  - A MODULE is a screen. Several modules share a family.
 *
 * That split is what lets Library keep its own screen while sitting under
 * Mind for colour — the palette carries six hues, and the module list is
 * going to keep growing.
 *
 * SOURCES produce dated rows. LENSES only read them, so they never take a
 * family hue and never appear on the spine. Goals was rendering an empty
 * spine row precisely because it had been filed as a source.
 *
 * Colour alone never identifies anything: three family hues fall under 3:1
 * against the light surface, so every surface pairs colour with a label or
 * an icon. Keep that contract.
 */

/* ------------------------------------------------------------- families */

export type FamilyKey = "body" | "mind" | "money" | "habits" | "tasks" | "life";

export type FamilyDef = {
  key: FamilyKey;
  /** Fixed order from the validated palette. Reordering breaks the guarantee. */
  slot: number;
  label: string;
  /** CSS custom property suffix: `var(--f-${token})`. */
  token: FamilyKey;
};

export const FAMILIES: Record<FamilyKey, FamilyDef> = {
  body: { key: "body", slot: 1, label: "Body", token: "body" },
  mind: { key: "mind", slot: 2, label: "Mind", token: "mind" },
  money: { key: "money", slot: 3, label: "Money", token: "money" },
  habits: { key: "habits", slot: 4, label: "Habits", token: "habits" },
  tasks: { key: "tasks", slot: 5, label: "Tasks", token: "tasks" },
  life: { key: "life", slot: 6, label: "Life", token: "life" },
};

/** Iterate this, never `Object.values` alone — slot order is the fixed order. */
export const FAMILY_ORDER: FamilyKey[] = (
  Object.values(FAMILIES) as FamilyDef[]
)
  .sort((a, b) => a.slot - b.slot)
  .map((f) => f.key);

/* -------------------------------------------------------------- modules */

export type ModuleKey =
  | "habits"
  | "tasks"
  | "projects"
  | "fitness"
  | "food"
  | "finance"
  | "notes"
  | "study"
  | "events"
  | "metrics"
  | "media"
  | "ideas"
  | "hobbies"
  | "meditation"
  | "photos"
  | "voice"
  | "practice";

export type ModuleDef = {
  key: ModuleKey;
  family: FamilyKey;
  label: string;
  icon: LucideIcon;
  href: string;
  /** Empty states name the one next action rather than sitting blank. */
  emptyAction: string;
  /** Where the quick-add sheet sends you; defaults to `${href}/new`. Modules with inline forms use their own page. */
  addHref?: string;
};

export const MODULES: Record<ModuleKey, ModuleDef> = {
  habits: {
    key: "habits",
    family: "habits",
    label: "Habits",
    icon: Repeat,
    href: "/habits",
    emptyAction: "Start tracking a habit",
  },
  tasks: {
    key: "tasks",
    family: "tasks",
    label: "Tasks",
    icon: CheckSquare,
    href: "/tasks",
    emptyAction: "Add your first task",
  },
  projects: { key: "projects", family: "tasks", label: "Projects", icon: FolderKanban, href: "/projects", emptyAction: "Start a project" },
  fitness: {
    key: "fitness",
    family: "body",
    label: "Fitness",
    icon: Dumbbell,
    href: "/fitness",
    emptyAction: "Log a workout",
  },
  food: {
    key: "food",
    // Same family as Fitness: what you eat and what you lift are one story,
    // and the palette carries six hues, not seven.
    family: "body",
    label: "Food",
    icon: Apple,
    href: "/food",
    emptyAction: "Add your first food",
    addHref: "/food/log",
  },
  finance: {
    key: "finance",
    family: "money",
    label: "Money",
    icon: Wallet,
    href: "/finance",
    emptyAction: "Add an account",
  },
  notes: {
    key: "notes",
    family: "mind",
    label: "Notes",
    icon: NotebookPen,
    href: "/notes",
    emptyAction: "Write today's note",
  },
  study: {
    key: "study",
    family: "mind",
    label: "Study",
    icon: Timer,
    href: "/study",
    emptyAction: "Start a focus session",
  },
  metrics: {
    key: "metrics",
    family: "body",
    label: "Measures",
    icon: Activity,
    href: "/metrics",
    emptyAction: "Track a number",
    addHref: "/metrics",
  },
  media: {
    key: "media",
    family: "life",
    label: "Media",
    icon: Film,
    href: "/media",
    emptyAction: "Log something you watched",
  },
  ideas: { key: "ideas", family: "mind", label: "Ideas", icon: Lightbulb, href: "/ideas", emptyAction: "Capture an idea", addHref: "/ideas" },
  hobbies: { key: "hobbies", family: "life", label: "Hobbies", icon: Palette, href: "/hobbies", emptyAction: "Add a hobby", addHref: "/hobbies" },
  meditation: { key: "meditation", family: "mind", label: "Meditation", icon: Flower2, href: "/meditation", emptyAction: "Sit for a few minutes", addHref: "/meditation" },
  photos: { key: "photos", family: "life", label: "Daily photo", icon: Camera, href: "/photos", emptyAction: "Take today's photo", addHref: "/photos" },
  voice: { key: "voice", family: "mind", label: "Voice notes", icon: Mic, href: "/voice", emptyAction: "Record a note", addHref: "/voice" },
  practice: { key: "practice", family: "mind", label: "Practice", icon: Code2, href: "/practice", emptyAction: "Log a problem", addHref: "/practice" },
  events: {
    key: "events",
    family: "life",
    label: "Events",
    icon: CalendarDays,
    href: "/calendar",
    emptyAction: "Mark a significant day",
  },
};

/** Where a plus beside a module goes. */
export const addPath = (m: { href: string; addHref?: string }) => m.addHref ?? `${m.href}/new`;

/** Screens grouped under their family, for navigation. */
export const MODULES_BY_FAMILY: Record<FamilyKey, ModuleDef[]> =
  FAMILY_ORDER.reduce(
    (acc, family) => {
      acc[family] = Object.values(MODULES).filter((m) => m.family === family);
      return acc;
    },
    {} as Record<FamilyKey, ModuleDef[]>,
  );

/* --------------------------------------------------------------- lenses */

/**
 * Ways of reading what you logged. They produce no dated rows, so they take
 * the accent rather than a family hue and never appear on the spine.
 */
export type LensDef = { key: string; label: string; icon: LucideIcon; href: string };

export const LENSES = [
  { key: "calendar", label: "Calendar", icon: CalendarDays, href: "/calendar" },
  { key: "stats", label: "Stats", icon: BarChart3, href: "/stats" },
  { key: "overview", label: "Summary", icon: LayoutDashboard, href: "/overview" },
  { key: "goals", label: "Goals", icon: Flag, href: "/goals" },
  { key: "challenges", label: "Challenges", icon: Flame, href: "/challenges" },
  { key: "levels", label: "Levels", icon: Shield, href: "/levels" },
  { key: "story", label: "Story", icon: BookOpen, href: "/story" },
  { key: "storage", label: "Storage", icon: Archive, href: "/storage" },
] as const satisfies readonly LensDef[];

export const lens = (key: (typeof LENSES)[number]["key"]): LensDef => LENSES.find((l) => l.key === key)!;

/**
 * Phone navigation is deliberately curated. The bottom bar owns Today,
 * Calendar and Stats; Today owns the daily source areas and Review holds the
 * non-daily lenses. This avoids a second, duplicate launcher on phones.
 */
/** Only real, non-primary review lenses belong in the phone Review screen. */
export const MOBILE_REVIEW_LENSES = LENSES.filter(
  (lens) => lens.key === "overview" || lens.key === "goals" || lens.key === "challenges",
);

/** Icons reserved for modules that don't have screens yet. */
export const PLANNED_ICONS = { library: BookOpen, practice: Sparkles };

/* ---------------------------------------------------- calendar → family */

/**
 * `calendar_items.source` → the family its activity belongs to.
 *
 * Many-to-one on purpose: a challenge day and a habit log are both Habits;
 * a workout and a body measurement are both Body. Keys must match the
 * `calendar_source` enum in src/db/schema/calendar.ts exactly.
 *
 * A missing key means "not shown on the spine", never an error.
 */
export const CALENDAR_SOURCE_TO_FAMILY: Record<string, FamilyKey> = {
  habit_log: "habits",
  challenge_day: "habits",
  task: "tasks",
  workout: "body",
  metric_point: "body",
  food_entry: "body",
  transaction: "money",
  note: "mind",
  study_session: "mind",
  event: "life",
};
