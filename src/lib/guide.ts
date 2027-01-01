/**
 * The words of the setup guide. Every step names the real button, so change it here when a button changes.
 * `guide.test.ts` checks that every part has its place here, every link opens a page, and every typed line means what this says.
 */
export type GuideLink = { label: string; href: string };

/** `key` is a MODULES or LENSES key, or one of the few the page names itself. */
export type GuidePart = {
  key: string;
  summary: string;
  /** What to tap, in order. */
  steps: string[];
  /** Worth knowing once the steps make sense. */
  more: string[];
  examples: GuideLink[];
};

/** Where things are. */
export const PLACES: [name: string, text: string][] = [
  ["Home", "Today: what's left to do, what's due, and how you stand. Tap Choose what's on Home at the bottom to add, remove or move any part of it."],
  ["Track", "Every part of Atlas, with a + beside each to add something. Go here for anything that isn't on Home."],
  ["The + in the middle", "The fastest way to log. Type a line, or fill in today's habits, challenges and goals without leaving the page you're on."],
  ["Calendar", "Tap a day to see its events, and everything planned for it: habits, tasks, workouts and challenges."],
  ["Review", "How it's going: your summary, streaks, levels, goals, stats and settings."],
  ["The menu", "Tap the round icon at the top of Home, Track, Calendar or Review. It lists the pages by name."],
];

/** Lines the + understands. `kind` is what the reader must make of it. */
export const TYPED: { line: string; means: string; kind: string }[] = [
  { line: "groceries 975 from card #weekly", means: "Spent 975 from your card, tagged weekly", kind: "spent" },
  { line: "salary 50000", means: "Received 50,000", kind: "received" },
  { line: "invested 5000 in nifty index", means: "Invested 5,000", kind: "invested" },
  { line: "bench 3x8 60kg", means: "A workout, with its sets and weight", kind: "workout" },
  { line: "weight 79.4", means: "Today's weight, if you track it in Measures", kind: "measure" },
  { line: "walked 8k steps", means: "8,000 on your steps habit", kind: "habit" },
  { line: "call the dentist tomorrow", means: "A task for tomorrow", kind: "task" },
  { line: "idea: a chess set in blue glass", means: "An idea", kind: "idea" },
];

/** Whole things people want to do, across several parts of Atlas. */
export const PLANS: { title: string; about: string; steps: { text: string; link?: GuideLink }[] }[] = [
  {
    title: "Do the 75 day challenge",
    about: "Two workouts, water, reading, a diet and a photo, every day for 75 days.",
    steps: [
      { text: "Open the ready-made one. The length and rules are filled in. Change any that don't suit you.", link: { label: "75 days, strict", href: "/challenges/new?example=75-hard" } },
      { text: "Leave Strict mode on to start again after a missed day, or turn it off to carry on and see a percentage. Tap Start challenge." },
      { text: "Each day, tick the rules on Home as you do them." },
      { text: "For the photo rule, make a set called Body and add one photo a day. After a few weeks, open it to see then and now.", link: { label: "Daily photo", href: "/photos" } },
      { text: "Open the challenge, tap Remind me and pick an evening time. It stays quiet on days you've finished." },
    ],
  },
  {
    title: "Solve LeetCode every day",
    about: "A daily streak, a record of what you learned, and a number to aim for.",
    steps: [
      { text: "Make it a habit, so Home asks for it every day.", link: { label: "One problem a day", href: "/habits/new?example=leetcode" } },
      { text: "When you solve one, write down its name, difficulty, topic and the trick.", link: { label: "Log a problem", href: "/practice" } },
      { text: "Set a goal of 100 and pick the habit as its Source. It counts up by itself.", link: { label: "Set a goal", href: "/goals/new" } },
      { text: "Before an interview, look back through your problems by topic." },
    ],
  },
  {
    title: "Walk 10,000 steps a day",
    about: "Part of the way counts too: 8,000 shows as most of a day, not a miss.",
    steps: [
      { text: "Add the habit. The target and unit are filled in.", link: { label: "10,000 steps", href: "/habits/new?example=steps" } },
      { text: "In the evening, tap it on Home and type your number, or type walked 8k steps in the +." },
      { text: "On a rest day, tap the dots beside it and choose Rest today. Your streak is safe." },
    ],
  },
  {
    title: "Learn the guitar, or a language",
    about: "Time you put in, adding up to something you can see.",
    steps: [
      { text: "Add it as a hobby. After each session, type the minutes and tap Did it today.", link: { label: "Add a hobby", href: "/hobbies" } },
      { text: "Set a goal of 50 hours with the hobby as its Source.", link: { label: "Set a goal", href: "/goals/new" } },
      { text: "Under the hobby, tap Remind me and pick the days and time you want to practise." },
    ],
  },
  {
    title: "Learn to dunk",
    about: "For anything that's hard to put a number on.",
    steps: [
      { text: "Make a goal that you follow with notes.", link: { label: "Goal with notes", href: "/goals/new?by=notes" } },
      { text: "After each session, write a line about how it went. You can do that from the + too." },
      { text: "Save your jump training as a routine, so logging it is one tap.", link: { label: "Save a routine", href: "/fitness/routines/new" } },
      { text: "When you get there, open Checkpoints, status under the goal and set it to Achieved." },
    ],
  },
  {
    title: "Run your month from your salary",
    about: "What comes in, what's promised, what you invest, and what's free to spend.",
    steps: [
      { text: "Add the account your salary goes into, with what's in it today. Put 5000 in Minimum to keep in it if your bank asks for that.", link: { label: "Add an account", href: "/finance/accounts/new" } },
      { text: "Fill in the monthly plan: salary, investing, subscriptions, bills. Atlas works out what's left to spend freely.", link: { label: "Monthly plan", href: "/finance#plan" } },
      { text: "When the salary arrives, tap Got it. When a subscription or SIP goes out, mark it the same way. Undo is there if you were early." },
      { text: "Set money aside each month for things like protein, and see what's left of it as you spend.", link: { label: "Set aside", href: "/finance/budgets" } },
      { text: "Log what you buy in the +, like groceries 975 from card #weekly." },
      { text: "Put bigger things on the wish list with what you can save each month. Atlas says when you can buy each one.", link: { label: "Wish list", href: "/finance/wishes" } },
    ],
  },
  {
    title: "Lose weight, or build muscle",
    about: "Food, training and the scale, side by side.",
    steps: [
      { text: "Set your calories and protein for the day.", link: { label: "Food goals", href: "/food/targets" } },
      { text: "Log your food in Atlas, or keep using an app like HealthifyMe and copy only the day's totals.", link: { label: "Track food", href: "/food/log" } },
      { text: "Add Weight in Measures and type it in each morning.", link: { label: "Measures", href: "/metrics" } },
      { text: "Set a goal with Weight as its Source. To lose weight, choose Get down to the target.", link: { label: "Set a goal", href: "/goals/new" } },
      { text: "Add Food goals, Measures and Muscles this week to Home.", link: { label: "Choose what's on Home", href: "/settings/home" } },
    ],
  },
];

export const GUIDE_GROUPS: { title: string; parts: GuidePart[] }[] = [
  {
    title: "Every day",
    parts: [
      {
        key: "habits",
        summary: "Things you do every day or a few times a week.",
        steps: [
          "Open Habits and tap New. Give it a name.",
          "Choose how often: every day, certain days, or a few times a week.",
          "If it has an amount, tap I want to measure it, then set the amount and unit, like 10 pages.",
          "Tap Create habit. It shows on Home on the days it's due.",
          "Tap it on Home to tick it. A measured one asks how much. Tap Did it all if you finished it.",
        ],
        more: [
          "Tapping a ticked habit again unticks it.",
          "The dots beside a habit have Rest today, and History and edit. A rest day, or a day it isn't due, never breaks a streak.",
          "To stop doing something, choose Break a habit. It counts your clean days, or keeps you under a daily limit.",
          "Fill in When, like after I brush my teeth. Tying it to something you already do makes it stick.",
        ],
        examples: [
          { label: "Walk 10,000 steps a day", href: "/habits/new?example=steps" },
          { label: "Drink 8 glasses of water", href: "/habits/new?example=water" },
          { label: "Practise guitar three times a week", href: "/habits/new?example=guitar" },
        ],
      },
      {
        key: "tasks",
        summary: "To-dos with dates, and ones that come back.",
        steps: ["Open Tasks and tap New, or type it in the +, like call the dentist tomorrow.", "Pick a day under When, and how often it repeats if it does.", "Tap Add it. On its day it shows on Home.", "Tap the ring to finish it."],
        more: ["A repeating task makes the next one when you tick this one off.", "Tasks can belong to a project, which then counts them."],
        examples: [{ label: "Add a task", href: "/tasks/new" }],
      },
      {
        key: "calendar",
        summary: "Everything on a day, in one place.",
        steps: ["Choose Day, Week or Month at the top. Swipe, or use the arrows, to move along.", "Tap a day to see its events, and below them everything planned for it.", "Tap Add event for something at a certain time or a whole day.", "After it has happened, open it to rate it and add photos."],
        more: ["Add birthdays and anniversaries once. They come back each year, with the age if you know it."],
        examples: [{ label: "Add an event", href: "/calendar/new" }, { label: "Add a birthday or anniversary", href: "/calendar/special" }],
      },
      {
        key: "reminders",
        summary: "A nudge at the time you pick, even with Atlas closed.",
        steps: [
          "Open Reminders. The first time, allow notifications when your phone asks.",
          "Switch on the ready-made ones you want, such as money due today.",
          "For one of your own, choose a habit, a task or anything, and pick a time. It saves as soon as you do.",
          "Goals, challenges, hobbies and measures have their own Remind me, where you see them.",
        ],
        more: ["A reminder stays quiet once you've done the thing.", "On a locked phone it only says Atlas reminder.", "Tap Send a test reminder to check that they reach you."],
        examples: [{ label: "Set your reminders", href: "/settings/reminders" }],
      },
    ],
  },
  {
    title: "Plans",
    parts: [
      {
        key: "challenges",
        summary: "A set number of days, with rules to keep each day.",
        steps: [
          "Tap New, or start from a ready-made one below. Name it and set how many days.",
          "Add the daily rules. Each can be a tick, a count, a time, a measure or a note.",
          "Choose Strict mode if a missed day should end it. Without it you carry on, and see how much you kept.",
          "Tap Start challenge. Today's rules show on Home, ready to tick.",
        ],
        more: ["A strict one that ended can be started again from the same place.", "Remind me stays quiet once the day is done."],
        examples: [
          { label: "75 days, strict", href: "/challenges/new?example=75-hard" },
          { label: "75 days, flexible", href: "/challenges/new?example=75-soft" },
          { label: "30 days of LeetCode", href: "/challenges/new?example=leetcode-30" },
          { label: "30 days with no sugar", href: "/challenges/new?example=no-sugar-30" },
          { label: "30 days towards a dunk, kept in notes", href: "/challenges/new?example=dunk" },
        ],
      },
      {
        key: "goals",
        summary: "Something to reach, that fills in from what you log.",
        steps: [
          "Tap New and say what you want to reach.",
          "Choose With a number if Atlas can count it. Pick the Source: a habit, hobby, measure, account, your workouts or your tasks. Then set the Target.",
          "Choose With notes if it can't be counted. You write a line whenever you work on it.",
          "Add a deadline if there is one, and tap Create goal.",
        ],
        more: [
          "Under Pace it, set a smaller number for each week or month.",
          "Open Checkpoints under a goal to add steps along the way, or to pause it, mark it achieved or drop it.",
        ],
        examples: [{ label: "A goal with a number", href: "/goals/new" }, { label: "A goal kept in notes", href: "/goals/new?by=notes" }],
      },
      {
        key: "projects",
        summary: "Something bigger, with its tasks, goals and notes together.",
        steps: ["Tap New, name it and tap Start project.", "Add new tasks, or pick tasks and goals you already have.", "Write a line in its log when you work on it.", "When everything is done, tap Finish project."],
        more: ["The next thing to do shows on Home.", "Deleting a project keeps its tasks and goals."],
        examples: [{ label: "Start a project", href: "/projects/new" }],
      },
      {
        key: "levels",
        summary: "XP for what you do, days off you earn, and treats.",
        steps: [
          "Log things as usual. Everything earns XP, and missing a day never takes any away.",
          "Finish every habit due on a day to beat that day's opponent and keep its chess piece.",
          "Missed a day? Under Days off, tap Use one beside it. Your streaks carry on.",
          "Under Treats, name something you enjoy and give it a price in coins. Every XP is also a coin. Tap Take it when you've earned it.",
        ],
        more: ["Streaks, titles and finished things get the whole screen once. Watch yours again under Moments, or switch them off there.", "Levels and perfect days earn you free days.", "Ill or away? Rest every habit until the day you're back."],
        examples: [{ label: "See your levels and free days", href: "/levels" }],
      },
      {
        key: "story",
        summary: "A year-long tale that moves when you do. Pick one of three.",
        steps: [
          "Open Story and tap Start this story under the one you like.",
          "Log something on four days. After a week, the next chapter opens. Tap Read it.",
          "Every fourth chapter ends in a boss on Home. Keep your habits and log things to wear it down.",
        ],
        more: [
          "Each try lasts seven days on which you do something. If it gets away it comes back weaker, and you lose nothing.",
          "Tap Change story at the top to switch. Your place in each one is kept.",
          "Use the plain look keeps the story but not its colours. Turn the story off does just that.",
        ],
        examples: [{ label: "Pick a story", href: "/story" }],
      },
    ],
  },
  {
    title: "Money",
    parts: [
      {
        key: "finance",
        summary: "What comes in, what goes out, and what's left.",
        steps: [
          "Add your bank and card, with what's in each today. Banks and cash add up to one total. What you owe on a card is shown apart.",
          "Fill in Your monthly plan once: salary, investing, subscriptions and bills.",
          "Log as you go. Type groceries 975 in the box at the top of Money or in the +. Say from card for a card, and add tags like #home.",
          "Under Coming up, mark each payment when it happens, and tap Got it when your salary arrives.",
          "Tap Invested to log money you put in. Now and then, fill in Worth now to see what it has grown to.",
        ],
        more: [
          "Spending charts show where it went, by category, tag or shop. Open a shop to tag everything from it at once.",
          "Set aside keeps an amount each month for one thing, and shows what's left of it.",
          "Tap the eye to hide every amount when someone's beside you.",
          "Pay card moves money from your bank to the card, so it isn't counted as spending twice.",
          "Import a .csv from your bank. It shows you what it found before adding anything.",
        ],
        examples: [
          { label: "Add a bank account", href: "/finance/accounts/new" },
          { label: "Add a salary or a subscription", href: "/finance/bills" },
          { label: "See where your money goes", href: "/finance/spending" },
          { label: "Follow your investments", href: "/finance/investments" },
          { label: "Save up for something", href: "/finance/wishes" },
          { label: "Import a bank statement", href: "/finance/import" },
        ],
      },
    ],
  },
  {
    title: "Body",
    parts: [
      {
        key: "fitness",
        summary: "Workouts, routines, and which muscles got the work.",
        steps: [
          "Tap Track workout, then Add an exercise. Suggestions show as you type.",
          "Fill in weight and reps for each set. Add set copies the last one, and All like set 1 fills in the rest.",
          "Or just write it, like Bench press 3x8 60kg.",
          "Add how it felt and any tags, and tap Save workout.",
          "Tick Keep this as a routine I can reuse. Next time, tap Do it beside the routine.",
        ],
        more: [
          "The body on the Fitness page fills in as you train each part. Tap it to see the sets for each muscle.",
          "In Week plan, put routines on days. A day left empty is a rest day.",
          "Bring your history in from Hevy, Strong or FitNotes with the file they export.",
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
        summary: "What you eat against your goals, and your recipes.",
        steps: [
          "Tap Goals under Track food, and set calories and protein.",
          "Tap Track food and log what you ate. Foods you've had before are one tap.",
          "Using HealthifyMe or another app? Open Food totals and copy the day's numbers instead.",
          "Tap Recipe to keep one, with its ingredients and steps.",
        ],
        more: ["Food totals replace the foods logged for that day, so nothing is counted twice.", "While cooking, tick ingredients off as you use them."],
        examples: [{ label: "Track today's food", href: "/food/log" }, { label: "Set your daily goals", href: "/food/targets" }, { label: "Save a recipe", href: "/food/recipes/new" }],
      },
      {
        key: "metrics",
        summary: "Any number over time, like weight or sleep.",
        steps: ["Pick a ready-made one, or name your own with its unit, and tap Add measure.", "Type today's number in the box beside it.", "Tap its name to open the chart. Drag along it to read any day."],
        more: ["Open it to add a reading for another day, bring in a file, or delete it.", "If you want to hit a number every day, like steps, make it a habit. It gets a streak that way.", "Goals can follow a measure, up or down."],
        examples: [{ label: "Track weight, sleep or heart rate", href: "/metrics" }],
      },
      {
        key: "photos",
        summary: "One photo a day of anything you want to see change.",
        steps: ["Make a set for each thing, such as Face, Body or a plant.", "Tap Add today's in a set, or Take photo, and choose where it goes.", "Open a set to see then and now, or play it all as a timelapse."],
        more: ["Candid is for everything else: as many a day as you like.", "Your photos stay on this phone, and in your backups."],
        examples: [{ label: "Take today's photo", href: "/photos" }],
      },
    ],
  },
  {
    title: "Mind",
    parts: [
      {
        key: "notes",
        summary: "Notes, a journal, and lists of things you like.",
        steps: ["Tap New for a note. Give it tags to find it by.", "Tap Journal for today's entry. There's one a day, with your mood and energy.", "Tap Lists to collect things, like watches or books. Paste a link and Atlas fetches its title and picture once."],
        more: ["What you type is kept as a draft, so nothing is lost if Atlas closes mid-sentence.", "Write [[another note's title]] to link to it. Links shows how they all connect.", "Pin a note to keep it first."],
        examples: [{ label: "Write a note", href: "/notes/new" }, { label: "Write today's journal", href: "/notes/new?kind=journal" }, { label: "Start a list", href: "/notes/lists" }],
      },
      {
        key: "ideas",
        summary: "Things you might do one day.",
        steps: ["Type the idea, pick how far along it is, and tap Capture.", "Open a folder to see the ideas in it.", "Tap the pencil to change one or move it on."],
        more: ["A voice note becomes an idea in one tap."],
        examples: [{ label: "Capture an idea", href: "/ideas" }],
      },
      {
        key: "voice",
        summary: "Say it now, sort it out later.",
        steps: ["Tap Record, talk, then tap Stop.", "Give it a title and tags if you like, and tap Save.", "Tap Make it an idea or Add to journal to use it."],
        more: ["Nothing is written out for you. Type what was said if you want to find it by searching."],
        examples: [{ label: "Record a voice note", href: "/voice" }],
      },
      {
        key: "study",
        summary: "A focus timer that keeps a record.",
        steps: ["Pick a timer mode, or Custom session and a number of minutes.", "Write what you'll work on and tap Start focus session.", "When you're done, it's saved with how long you focused."],
        more: ["Flow counts up until you stop.", "Make your own mode with its breaks, so starting is one tap."],
        examples: [{ label: "Start a focus session", href: "/study" }, { label: "Make a timer mode", href: "/study/presets/new" }],
      },
      {
        key: "practice",
        summary: "Coding problems you solved, and the trick to each.",
        steps: ["Type the problem's name and pick its difficulty and topic.", "Open Add a note, a link or another day, and write the trick you learned.", "Tap Log it."],
        more: ["One a day builds a streak. Pair it with a habit to get reminded."],
        examples: [{ label: "Log a problem", href: "/practice" }],
      },
      {
        key: "meditation",
        summary: "Time you sit quietly.",
        steps: ["Pick the minutes and tap Begin.", "When it ends, tap Save. Add what kind it was, if you like."],
        more: ["Stopped early? You can still save the minutes you sat."],
        examples: [{ label: "Sit for a few minutes", href: "/meditation" }],
      },
    ],
  },
  {
    title: "Fun",
    parts: [
      {
        key: "hobbies",
        summary: "Things you like doing, and how often you really do them.",
        steps: ["Name a hobby and tap Add.", "After a session, type the minutes and tap Did it today."],
        more: ["A goal can add up the hours.", "Each hobby has its own Remind me."],
        examples: [{ label: "Add guitar or drawing", href: "/hobbies" }],
      },
      {
        key: "media",
        summary: "What you're watching, reading and playing.",
        steps: ["Tap Add, type a title and pick what it is: anime, manga, manhwa, manhua, a light or web novel, a show, a film, a book or a game.", "Put in the episode or chapter you're on, and how many there are. Both can wait.", "Tap + on a title each time you finish an episode or a chapter."],
        more: ["If your copy of Atlas has Import in Media, it brings over your AniList lists: type your username and choose what to keep.", "Open a title to score it, change what it is and write what you thought."],
        examples: [{ label: "Add a title", href: "/media/new" }],
      },
    ],
  },
  {
    title: "Looking back",
    parts: [
      {
        key: "overview",
        summary: "What you did today, this week, this month, or ever.",
        steps: ["Open Summary and pick a length of time.", "Tap any line to open what it's counting."],
        more: ["Stats shows how much you logged, week by week."],
        examples: [{ label: "See your summary", href: "/overview" }],
      },
      {
        key: "storage",
        summary: "Finished things, out of the way but not deleted.",
        steps: ["Finished tasks, goals, challenges and ideas move here by themselves after a while.", "Set how many days that takes in Settings.", "Search Storage to find one again, and tap it to open it."],
        more: ["Everything in Storage still counts towards streaks, goals, stats and XP."],
        examples: [{ label: "Look in Storage", href: "/storage" }],
      },
    ],
  },
];

/** When something isn't as you want it. `phone` ones only make sense in the app. */
export const HELP: { ask: string; answer: string; link?: GuideLink; phone?: true }[] = [
  { ask: "I tapped the wrong thing", answer: "Tap a habit again to untick it. Payments and treats have Undo. Anything else opens, and can be changed or deleted there." },
  { ask: "I missed a day", answer: "Use a free day on it, under Days off in Levels. Your streaks carry on as if you hadn't.", link: { label: "Days off", href: "/levels" } },
  { ask: "I'm ill, or going away", answer: "In Levels, open Ill or away? and rest every habit until the day you're back.", link: { label: "Rest your habits", href: "/levels" } },
  { ask: "Home shows too much, or too little", answer: "Take parts off, add others and put them in your own order. The + has its own Choose, for what shows there.", link: { label: "Choose what's on Home", href: "/settings/home" } },
  { ask: "I don't use some of this", answer: "Leave it alone. Parts you don't use stay quiet and never count against you." },
  { ask: "My reminders don't arrive", answer: "Tap Send a test reminder. If nothing comes, allow notifications. On Xiaomi, Oppo, Vivo, OnePlus and Samsung phones, also set Atlas's battery use to Unrestricted.", link: { label: "Reminders", href: "/settings/reminders" }, phone: true },
  { ask: "How do I keep my data safe?", answer: "Atlas backs itself up on this phone every day you use it. In Settings, tap Keep a daily copy in Drive, so you still have it if you lose the phone.", link: { label: "Settings", href: "/settings" }, phone: true },
  { ask: "I'm getting a new phone", answer: "In Settings, tap Save a backup file and move it to the new phone. Install Atlas there, and on its first screen tap Restore from a backup.", link: { label: "Settings", href: "/settings" }, phone: true },
  { ask: "How do I update Atlas?", answer: "In Settings, under Updates, tap Check for an update, or switch on Update by itself.", link: { label: "Settings", href: "/settings" }, phone: true },
  { ask: "Who can see what I write?", answer: "Nobody but you, and anyone who can unlock this phone. Atlas has no account and no tracking. The privacy page lists the few times it goes online.", link: { label: "Privacy", href: "/privacy" }, phone: true },
  { ask: "I want to start again", answer: "In Settings, Reset everything clears it all. Save a backup file first if you might want it back.", link: { label: "Settings", href: "/settings" }, phone: true },
];
