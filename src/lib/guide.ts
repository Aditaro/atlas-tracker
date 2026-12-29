/**
 * Plain copy for the setup guide's "What you can do" section.
 * `key` is a MODULES key or a LENSES key; the page reads its label and icon from there.
 */
export type GuideExample = { label: string; href: string };

export type GuideSection = {
  key: string;
  summary: string;
  can: string[];
  examples: GuideExample[];
};

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    key: "habits",
    summary: "Things you do every day or a few times a week.",
    can: [
      "Tick a habit off, or measure it. Tap a measured habit and type how much you did, so 8,000 of 10,000 steps shows as part done.",
      "Pick every day, certain days or a few times a week. A day a habit isn't due never breaks its streak.",
      "Say when you'll do it, like after I brush my teeth, and the habit reminds you of that until it is done.",
      "Taking a day off? Tap the dots beside a habit and choose Rest today. Your streak waits for you.",
    ],
    examples: [
      { label: "Walk 10,000 steps a day", href: "/habits/new?example=steps" },
      { label: "Drink 8 glasses of water", href: "/habits/new?example=water" },
      { label: "Solve a LeetCode problem every day", href: "/habits/new?example=leetcode" },
    ],
  },
  {
    key: "challenges",
    summary: "Fixed-length challenges with daily rules you check off.",
    can: [
      "Give it a length and a few daily rules. Strict mode ends the attempt on a missed day. Turn it off to keep going and see your completion percentage.",
      "A rule can be a yes or no, a count with a target, like 3.8 litres of water, or a note you write that day.",
      "Add a reminder if you want one. It stays quiet once the day is done.",
    ],
    examples: [
      { label: "75 days, strict", href: "/challenges/new?example=75-hard" },
      { label: "75 days, flexible", href: "/challenges/new?example=75-soft" },
      { label: "30 days of LeetCode", href: "/challenges/new?example=leetcode-30" },
      { label: "30 days with no sugar", href: "/challenges/new?example=no-sugar-30" },
      { label: "30 days towards a dunk, kept in notes", href: "/challenges/new?example=dunk" },
    ],
  },
  {
    key: "levels",
    summary: "XP for what you do, days off you earn, and treats.",
    can: [
      "Everything you log earns XP. Body, Mind, Craft and Life each have a level of their own, and missing a day never takes anything away.",
      "Levels and perfect days earn free days. Use one on a day you missed and your streaks carry on.",
      "Home has an opponent a day. It loses health as you finish things, and doing every habit due that day captures its chess piece.",
      "Every XP is also a coin. Name real treats, give them a price, and take one when you have earned it.",
    ],
    examples: [{ label: "See your levels and free days", href: "/levels" }],
  },
  {
    key: "story",
    summary: "A year-long tale that moves when you do. Pick one of three.",
    can: [
      "A new chapter opens after a week, once you have logged something on four days. Chapters wait for you, however long you take.",
      "Every fourth chapter ends in a boss, which takes the opponent's place on Home. Habits you keep and other things you log wear it down.",
      "Each try lasts seven days on which you do something. Rest days and days away use none. If it gets away, it comes back weaker and you lose nothing.",
      "Switch stories or turn them off whenever you like. Your place in each is kept.",
    ],
    examples: [{ label: "Pick a story", href: "/story" }],
  },
  {
    key: "goals",
    summary: "Targets that fill in by themselves from what you log.",
    can: [
      "Pick something you already log, like a habit, a hobby or an account, and set the number to reach. The goal moves as you log. Nothing to count? Follow it with notes instead, and mark it achieved when you get there.",
      "Goals, challenges, habits, hobbies, measures and dated tasks each have their own optional reminder.",
      "Goals can count, add up or track a streak, depending on what they follow.",
    ],
    examples: [
      { label: "100 LeetCode problems, from a LeetCode habit", href: "/goals/new" },
      { label: "50 hours of guitar, from a guitar hobby", href: "/goals/new" },
      { label: "Learn to dunk, followed with notes and a reminder", href: "/goals/new?by=notes" },
    ],
  },
  {
    key: "tasks",
    summary: "To-dos with dates, and tasks that come back.",
    can: [
      "Add a task with a date. Set it to repeat every day, week, fortnight or month.",
      "A repeating task comes back on its schedule, so you don't have to add it again.",
    ],
    examples: [{ label: "Take out the bins every Monday", href: "/tasks/new" }],
  },
  {
    key: "projects",
    summary: "Something bigger, with its tasks, goals and notes in one place.",
    can: [
      "Start a project, then add tasks to it or pick tasks and goals you already have. The bar fills as you finish them.",
      "Log what you did in your own words, and set a deadline if there is one. It shows in the calendar.",
      "What you are working on is on Home, with the next thing to do. Deleting a project keeps its tasks and goals.",
    ],
    examples: [{ label: "Plan a trip, with everything to book", href: "/projects/new" }],
  },
  {
    key: "storage",
    summary: "Finished things, out of the way without being deleted.",
    can: [
      "Choose how long finished tasks, goals, challenges and ideas stay on their everyday screens. Archived habits are always in Storage.",
      "Nothing is deleted or moved, and everything still counts towards streaks, goals, stats, XP and exports.",
    ],
    examples: [{ label: "Find something in Storage", href: "/storage" }],
  },
  {
    key: "finance",
    summary: "Accounts, regular payments, where it goes and what you are saving for.",
    can: [
      "Type what you spent the way you'd say it: groceries 975 from salary #home. The amount, account, day and tags are read from the line.",
      "Save your salary, investing, subscriptions, bills and wish list amount once in the monthly plan, and see what is free to spend. Set money aside for things like protein, and tap Invested when you put money in.",
      "Add your bank accounts and cash. Banks and cash add up to one total, and credit cards are shown apart.",
      "Tap a salary, subscription, bill or SIP to mark it received or paid. Set a minimum balance on an account to see whether you kept it.",
      "Add tags to what you spend, then see a pie chart by category, tag or shop. To tag a lot at once, open a shop there and tag everything from it.",
      "Put things you want on the wish list, say how much you can put aside each month, and see when you can buy each one.",
    ],
    examples: [
      { label: "Add a bank account", href: "/finance/accounts/new" },
      { label: "Add a salary or a subscription", href: "/finance/bills" },
      { label: "Import a bank statement", href: "/finance/import" },
      { label: "See where your money goes", href: "/finance/spending" },
      { label: "Save up for new headphones", href: "/finance/wishes" },
    ],
  },
  {
    key: "fitness",
    summary: "Workouts, routines and your week.",
    can: [
      "Log a workout set by set, each with its own weight and reps, or just write it. Save the ones you repeat as a routine.",
      "A day left empty in your week is a rest day. You can also bring a training history in from Hevy, Strong or FitNotes.",
    ],
    examples: [
      { label: "Log a workout", href: "/fitness/new" },
      { label: "Save a routine", href: "/fitness/routines/new" },
      { label: "Plan your week", href: "/fitness/plan" },
      { label: "Import from Hevy", href: "/fitness/import" },
    ],
  },
  {
    key: "food",
    summary: "Your recipes, and what you eat against your goals.",
    can: [
      "Log food with its calories and macros, and set daily goals to see whether you hit them. Tracking in HealthifyMe or another app? Copy just the day's totals.",
      "Save recipes you make often, so you can reuse them.",
    ],
    examples: [
      { label: "Track today's food", href: "/food/log" },
      { label: "Set your daily targets", href: "/food/targets" },
      { label: "Save a recipe", href: "/food/recipes/new" },
    ],
  },
  {
    key: "metrics",
    summary: "Numbers you track over time, like weight and sleep.",
    can: [
      "Log a number each time you measure it and see the trend. Presets include weight, sleep hours and resting heart rate.",
      "If a number has a daily target, use a habit instead so it counts toward a streak.",
    ],
    examples: [
      { label: "Track weight, sleep or resting heart rate", href: "/metrics" },
      { label: "Walk 10,000 steps as a habit", href: "/habits/new?example=steps" },
    ],
  },
  {
    key: "study",
    summary: "A focus timer for study sessions.",
    can: [
      "Start a quick focus session, or make a timer mode with focus and break lengths for the way you study.",
      "Each session is saved with what you meant to work on and how long you focused.",
    ],
    examples: [
      { label: "Start a focus session", href: "/study" },
      { label: "Make a timer mode", href: "/study/presets/new" },
    ],
  },
  {
    key: "practice",
    summary: "A log of coding problems, with topics and what you learned.",
    can: [
      "Log each LeetCode problem with its title, difficulty, topic and a note on the trick you learned.",
      "Log one problem a day to build a streak. The page shows your day streak as you go.",
    ],
    examples: [
      { label: "Log a problem", href: "/practice" },
      { label: "Solve a LeetCode problem every day", href: "/habits/new?example=leetcode" },
    ],
  },
  {
    key: "hobbies",
    summary: "Things you do for fun, timed in minutes.",
    can: [
      "Add a hobby, then log each session with the minutes you spent and a short note.",
      "Totals show how long you have put into a hobby, and goals can follow them.",
    ],
    examples: [
      { label: "Add guitar or drawing as a hobby", href: "/hobbies" },
      { label: "Practise guitar three times a week", href: "/habits/new?example=guitar" },
    ],
  },
  {
    key: "media",
    summary: "Anime, books and films you have watched or read.",
    can: [
      "Add a title and choose what it is. Set its status, progress and score as you go.",
    ],
    examples: [
      { label: "Add a title", href: "/media/new" },
    ],
  },
  {
    key: "notes",
    summary: "Notes, and a journal with one entry a day.",
    can: [
      "What you type is kept as a draft, so nothing is lost if the app closes mid-sentence.",
      "Link notes to each other with [[title]]. A journal entry is one per day, for your reflections.",
      "Keep things you like in lists, such as watches or books. Paste a link and Atlas visits that page once for its title and picture.",
    ],
    examples: [
      { label: "Write a note", href: "/notes/new" },
      { label: "Write today's journal entry", href: "/notes/new?kind=journal" },
      { label: "Start a list of favourite watches", href: "/notes/lists" },
    ],
  },
  {
    key: "ideas",
    summary: "Quick captures for things you might do later.",
    can: [
      "Jot an idea the moment it comes up, and come back to it when you have time.",
      "A voice note can be turned into an idea in one tap.",
    ],
    examples: [{ label: "Capture an idea", href: "/ideas" }],
  },
  {
    key: "voice",
    summary: "Record a thought and keep it as a voice note.",
    can: [
      "Record a voice note and label it with tags. Nothing is transcribed.",
      "Turn a recording into an idea, or add it to your journal.",
    ],
    examples: [{ label: "Record a voice note", href: "/voice" }],
  },
  {
    key: "photos",
    summary: "One photo a day, so you can see how you change.",
    can: [
      "Take today's photo in the app, then scroll back through the days.",
    ],
    examples: [{ label: "Take today's photo", href: "/photos" }],
  },
  {
    key: "meditation",
    summary: "Log the time you sit quietly.",
    can: [
      "Log a sitting with how many minutes it lasted. The page shows your streak and your total minutes.",
    ],
    examples: [{ label: "Log a sitting", href: "/meditation" }],
  },
  {
    key: "calendar",
    summary: "Everything planned for a day, in one place.",
    can: [
      "Add events and see them on the month view, next to the tasks, workouts and habits for that day.",
      "Birthdays and anniversaries repeat each year once you add them.",
    ],
    examples: [
      { label: "Add an event", href: "/calendar/new" },
      { label: "Add a birthday or anniversary", href: "/calendar/special" },
    ],
  },
];
