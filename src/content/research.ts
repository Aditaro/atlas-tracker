/** One source. Every number here was checked against its abstract, or the article itself, on 29 December 2026. */
export type Source = { title: string; by: string; url: string; found: string; atlas?: string };

/** What Atlas's design follows. Only add a source here once something in Atlas really does what it says. */
export const RESEARCH: { heading: string; sources: Source[] }[] = [
  {
    heading: "Habits and streaks",
    sources: [
      {
        title: "How are habits formed: Modelling habit formation in the real world",
        by: "Lally, van Jaarsveld, Potts and Wardle, 2009. European Journal of Social Psychology",
        url: "https://doi.org/10.1002/ejsp.674",
        found: "96 people each picked one daily habit and followed it for 12 weeks. How long it took to feel automatic varied a lot, from 18 to 254 days. Missing one day made no real difference.",
        atlas: "A missed day is only an empty day, and a free day can cover it.",
      },
      {
        title: "Implementation Intentions and Goal Achievement: A Meta-analysis of Effects and Processes",
        by: "Gollwitzer and Sheeran, 2006. Advances in Experimental Social Psychology",
        url: "https://doi.org/10.1016/S0065-2601(06)38002-1",
        found: "Across 94 tests, people who decided in advance when, where and how they would act reached their goals more often than people who only meant to. The effect was medium to large.",
        atlas: "A habit can have its own days, and its own time to remind you.",
      },
    ],
  },
  {
    heading: "Goals",
    sources: [
      {
        title: "Does monitoring goal progress promote goal attainment? A meta-analysis of the experimental evidence",
        by: "Harkin, Webb, Chang, Prestwich, Conner, Kellar, Benn and Sheeran, 2016. Psychological Bulletin",
        url: "https://doi.org/10.1037/bul0000025",
        found: "In 138 studies with 19,951 people, checking progress more often helped people reach their goals. It helped more when the progress was written down.",
        atlas: "Goals read their progress from what you log, and each one has a short weekly check-in.",
      },
    ],
  },
  {
    heading: "Exercise",
    sources: [
      {
        title: "The Accuracy of Prediction Equations for Estimating 1-RM Performance in the Bench Press, Squat, and Deadlift",
        by: "LeSuer, McCormick, Mayhew, Wasserstein and Arnold, 1997. Journal of Strength and Conditioning Research",
        url: "https://doi.org/10.1519/00124278-199711000-00001",
        found: "67 students tested seven ways of working out the most you could lift once from a lighter set. All of them followed the real number closely, but most were off by some amount, and all guessed too low for the deadlift.",
        atlas: "Your one-rep max is shown as an estimate. Use it to see a trend, not to choose a weight to attempt.",
      },
    ],
  },
  {
    heading: "The screens",
    sources: [
      {
        title: "Hamburger Menus and Hidden Navigation Hurt UX Metrics",
        by: "Nielsen Norman Group, 2016. An article about their own study",
        url: "https://www.nngroup.com/articles/hamburger-menus/",
        found: "Hiding a website's main menu cut how easily people found things almost in half, and made tasks slower.",
        atlas: "The bar at the bottom is always there. The sidebar is an extra way in, not the only one.",
      },
      {
        title: "Progressive Disclosure",
        by: "Nielsen Norman Group, 2006. A design guide",
        url: "https://www.nngroup.com/articles/progressive-disclosure/",
        found: "Showing the few things people need most, and the rest on request, makes an app easier to learn and mistakes less likely.",
        atlas: "The plus shows only what you're tracking today. Longer options open when you tap them.",
      },
    ],
  },
  {
    heading: "More to read",
    sources: [
      {
        title: "Time to Form a Habit: A Systematic Review and Meta-Analysis of Health Behaviour Habit Formation and Its Determinants",
        by: "Singh, Murphy, Maher and Smith, 2024. Healthcare. Free to read",
        url: "https://doi.org/10.3390/healthcare12232488",
        found: "A newer look at 20 studies with 2,601 people. Typical times were around two to five months, and ranged from 4 to 335 days. The authors rated most of the studies as having a high risk of bias, so treat the numbers as rough.",
      },
    ],
  },
];
