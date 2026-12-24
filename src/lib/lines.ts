/** When a line is said: before anything is logged, once you're under way, all done, picking it up again, resting, a new level. */
export type Mood = "open" | "going" | "done" | "back" | "rest" | "level";
export type Line = { text: string; from?: string };

/**
 * A few words of company. Lines with a `from` are quotes, checked against Wikiquote or the book's own quotes page
 * before going in; keep it that way. Lines without one are Atlas talking. Nothing here may scold.
 */
export const LINES: Record<Mood, readonly Line[]> = {
  open: [
    { text: "All we have to decide is what to do with the time that is given to us.", from: "Gandalf, The Fellowship of the Ring" },
    { text: "That's all it is, Miles. A leap of faith.", from: "Spider-Man: Into the Spider-Verse" },
    { text: "Even the smallest person can change the course of the future.", from: "Galadriel, The Fellowship of the Ring" },
    { text: "Because people don't have wings… We look for ways to fly.", from: "Haikyu!!" },
    { text: "I was an ordinary person with ordinary skills. But even so, this didn't mean I could only do ordinary things.", from: "Omniscient Reader's Viewpoint" },
    { text: "Do… or do not. There is no try.", from: "Yoda, The Empire Strikes Back" },
    { text: "Calm your heart and broaden your outlook. Don't let your thoughts take you prisoner.", from: "Overlord, vol. 1" },
    { text: "New day, new quest. The first one can be tiny." },
    { text: "Every protagonist starts at level one." },
  ],
  going: [
    { text: "Little by little, we advance with each turn. That's how a drill works!", from: "Simon, Gurren Lagann" },
    { text: "The most important step a person can take is always the next one.", from: "Dalinar, Oathbringer" },
    { text: "I never give up. I never go back on my word. That's my ninja way!", from: "Naruto" },
    { text: "Journey before destination.", from: "The Stormlight Archive" },
    { text: "Believe in the you who believes in yourself.", from: "Kamina, Gurren Lagann" },
    { text: "Nothing's perfect, the world's not perfect. But it's there for us, trying the best it can.", from: "Fullmetal Alchemist, vol. 1" },
    { text: "It is our choices, Harry, that show what we truly are, far more than our abilities.", from: "Harry Potter and the Chamber of Secrets" },
    { text: "Quest in progress. You're doing the part most people skip." },
  ],
  done: [
    { text: "It's what Himmel the hero would have done.", from: "Frieren: Beyond Journey's End" },
    { text: "Praise the fool!", from: "Lord of the Mysteries" },
    { text: "Skills and talents are not meant to be had, they are meant to be shown.", from: "Haikyu!!, vol. 24" },
    { text: "Quest complete. Go enjoy your evening." },
    { text: "Full clear. Not one side quest left." },
    { text: "That's a wrap on today's episode." },
  ],
  back: [
    { text: "Why do we fall, sir? So that we can learn to pick ourselves up.", from: "Alfred, Batman Begins" },
    { text: "Walk on your own. Move forward. You've got a good strong pair of legs, Rose.", from: "Edward Elric, Fullmetal Alchemist" },
    { text: "It's about how hard you can get hit and keep moving forward.", from: "Rocky Balboa" },
    { text: "Why keep fighting, even when I'm hopelessly outmatched? One reason. Because I haven't lost yet!", from: "Haikyu!!, vol. 1" },
    { text: "Some weeks, some months, some years are bad ones, but it can take just one day to turn it around.", from: "pirateaba, author of The Wandering Inn" },
    { text: "A strong person is not one without weakness. It is one who can prevail over that weakness.", from: "Spice and Wolf, vol. 13" },
    { text: "The comeback arc is always the best one." },
  ],
  rest: [
    { text: "Somewhere among all the things you wish to save, shouldn't there be a spot for you, too?", from: "Re:ZERO, vol. 13" },
    { text: "I'll leave tomorrow's problems to tomorrow's me.", from: "Saitama, One-Punch Man" },
    { text: "Whatever happens, happens.", from: "Spike, Cowboy Bebop" },
    { text: "Even heroes camp for the night. Your streak is safe." },
    { text: "Resting at the inn. HP recovering." },
  ],
  level: [
    { text: "We evolve, beyond the person that we were a minute before.", from: "Simon, Gurren Lagann" },
    { text: "You have grown stronger. The next gate is open." },
    { text: "New title, same you, a little further along." },
    { text: "Somewhere, a training montage just ended." },
  ],
};

/** The same seed always gives the same line, so a page reads the same until the day turns. */
export function lineFor(mood: Mood, seed: string): Line {
  let hash = 0;
  for (const c of seed) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return LINES[mood][hash % LINES[mood].length];
}
