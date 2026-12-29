import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts, categories, challengeAttempts, challengeDays, challengeRuleLogs,
  challengeRules, challenges, decisionLinks, decisionReviews, decisions, events,
  exercises, foodEntries, foods, freeDays, macroDays, recipes, rewardClaims, rewards, habitSkips, goalCheckins, goalLinks, goalMilestones, goalNotes, goals, habitLogs, budgets, mediaItems, ideas, hobbies, hobbySessions, meditationSessions, dailyPhotos, voiceNotes, specialDays, practiceProblems, recurringBills, billPayments, wishes, investments, investmentEntries, habitSlips, habits, insights, listItems, lists, reminders,
  metricPoints, metricSeries, minimumChecks, noteLinks, notes, nutritionTargets, personalRecords,
  planOverrides, projectNotes, projects, routineExercises, routineSchedule, routines,
  studyPresets, studySessions, taggings, tags, tasks, transactions,
  storySteps, userPreferences, workoutExercises, workoutSets, workouts, xpEvents,
} from "@/db/schema";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { csvCell } from "@/lib/csv";
import { decimalsForCurrency, toDecimalString } from "@/lib/money";

const EXPORT_SCHEMA_VERSION = 1;
type ExportRow = Record<string, unknown>;

function toCsv(rows: ExportRow[]): string {
  if (rows.length === 0) return "(no rows)\n";
  const columns = Object.keys(rows[0]);
  const lines = [columns.join(",")];
  for (const row of rows) lines.push(columns.map((column) => csvCell(row[column])).join(","));
  return `${lines.join("\n")}\n`;
}

function download(body: BodyInit, filename: string, contentType: string) {
  return new Response(body, {
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${filename}"`,
      // Exports can contain the most sensitive records in the application.
      "cache-control": "no-store",
    },
  });
}

/** Retained for spreadsheets and scripts that use the original core CSV export. */
async function coreCsvExport(user: CurrentUser) {
  const uid = user.id;
  const [accountRows, categoryRows, habitRows, taskRows, allNoteRows, eventRows, seriesRows, workoutRows] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.userId, uid)),
    db.select().from(categories).where(eq(categories.userId, uid)),
    db.select().from(habits).where(eq(habits.userId, uid)),
    db.select().from(tasks).where(eq(tasks.userId, uid)),
    db.select().from(notes).where(eq(notes.userId, uid)),
    db.select().from(events).where(eq(events.userId, uid)),
    db.select().from(metricSeries).where(eq(metricSeries.userId, uid)),
    db.select().from(workouts).where(eq(workouts.userId, uid)),
  ]);
  // Journal reflection is intentionally available only through the explicit
  // JSON opt-in. The smaller spreadsheet export should be safe by default.
  const noteRows = allNoteRows.filter((row) => row.kind !== "journal");
  const accountIds = accountRows.map((row) => row.id);
  const habitIds = habitRows.map((row) => row.id);
  const seriesIds = seriesRows.map((row) => row.id);
  const workoutIds = workoutRows.map((row) => row.id);
  const [txRows, logRows, pointRows, exerciseRows] = await Promise.all([
    accountIds.length ? db.select().from(transactions).where(inArray(transactions.accountId, accountIds)) : [],
    habitIds.length ? db.select().from(habitLogs).where(inArray(habitLogs.habitId, habitIds)) : [],
    seriesIds.length ? db.select().from(metricPoints).where(inArray(metricPoints.seriesId, seriesIds)) : [],
    workoutIds.length ? db.select().from(workoutExercises).where(inArray(workoutExercises.workoutId, workoutIds)) : [],
  ]);
  const exerciseIds = exerciseRows.map((row) => row.id);
  const setRows = exerciseIds.length
    ? await db.select().from(workoutSets).where(inArray(workoutSets.workoutExerciseId, exerciseIds))
    : [];
  const sections: [string, ExportRow[]][] = [
    ["accounts", accountRows.map((row) => ({ ...row, opening_balance: toDecimalString(row.openingBalanceMinor, decimalsForCurrency(row.currency)) }))],
    ["categories", categoryRows],
    ["transactions", txRows.map((row) => ({ ...row, amount: toDecimalString(row.amountMinor, decimalsForCurrency(accountRows.find((a) => a.id === row.accountId)?.currency)) }))],
    ["habits", habitRows], ["habit_logs", logRows], ["tasks", taskRows], ["notes", noteRows],
    ["events", eventRows], ["metric_series", seriesRows], ["metric_points", pointRows],
    ["workouts", workoutRows], ["workout_exercises", exerciseRows], ["workout_sets", setRows],
  ];
  const stamp = new Date().toISOString().slice(0, 10);
  const body = [
    `# Atlas core export — ${stamp}`,
    `# ${user.email} · ${user.timezone} · ${user.currency}`,
    "# Money columns are plain decimals. One CSV section per table.",
    "",
    ...sections.flatMap(([name, rows]) => [`## ${name} (${rows.length} rows)`, toCsv(rows)]),
  ].join("\n");
  return download(body, `atlas-core-${stamp}.csv`, "text/csv; charset=utf-8");
}

/**
 * Read-only, versioned analysis package. It preserves stable IDs and links but
 * excludes credentials, password hashes, TOTP secrets, and recovery-code hashes.
 * Journals are opt-in because they are often a person's most private records.
 */
async function contextPackage(user: CurrentUser, includeJournals: boolean) {
  const uid = user.id;
  const [accountRows, categoryRows, habitRows, projectRows, taskRows, allNoteRows, eventRows, seriesRows,
    routineRows, workoutRows, foodRows, foodEntryRows, nutritionTargetRows, presetRows, sessionRows,
    goalRows, challengeRows, decisionRows, preferenceRows, tagRows, userExerciseRows, scheduleRows, overrideRows, recordRows,
    xpRows, insightRows] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.userId, uid)),
    db.select().from(categories).where(eq(categories.userId, uid)),
    db.select().from(habits).where(eq(habits.userId, uid)),
    db.select().from(projects).where(eq(projects.userId, uid)),
    db.select().from(tasks).where(eq(tasks.userId, uid)),
    db.select().from(notes).where(eq(notes.userId, uid)),
    db.select().from(events).where(eq(events.userId, uid)),
    db.select().from(metricSeries).where(eq(metricSeries.userId, uid)),
    db.select().from(routines).where(eq(routines.userId, uid)),
    db.select().from(workouts).where(eq(workouts.userId, uid)),
    db.select().from(foods).where(eq(foods.userId, uid)),
    db.select().from(foodEntries).where(eq(foodEntries.userId, uid)),
    db.select().from(nutritionTargets).where(eq(nutritionTargets.userId, uid)),
    db.select().from(studyPresets).where(eq(studyPresets.userId, uid)),
    db.select().from(studySessions).where(eq(studySessions.userId, uid)),
    db.select().from(goals).where(eq(goals.userId, uid)),
    db.select().from(challenges).where(eq(challenges.userId, uid)),
    db.select().from(decisions).where(eq(decisions.userId, uid)),
    db.select().from(userPreferences).where(eq(userPreferences.userId, uid)),
    db.select().from(tags).where(eq(tags.userId, uid)),
    db.select().from(exercises).where(eq(exercises.userId, uid)),
    db.select().from(routineSchedule).where(eq(routineSchedule.userId, uid)),
    db.select().from(planOverrides).where(eq(planOverrides.userId, uid)),
    db.select().from(personalRecords).where(eq(personalRecords.userId, uid)),
    db.select().from(xpEvents).where(eq(xpEvents.userId, uid)),
    db.select().from(insights).where(eq(insights.userId, uid)),
  ]);
  const [recipeRows, macroRows, freeRows, rewardRows, claimRows, skipRows] = await Promise.all([
    db.select().from(recipes).where(eq(recipes.userId, uid)),
    db.select().from(macroDays).where(eq(macroDays.userId, uid)),
    db.select().from(freeDays).where(eq(freeDays.userId, uid)),
    db.select().from(rewards).where(eq(rewards.userId, uid)),
    db.select().from(rewardClaims).where(eq(rewardClaims.userId, uid)),
    db.select().from(habitSkips).where(inArray(habitSkips.habitId, db.select({ id: habits.id }).from(habits).where(eq(habits.userId, uid)))),
  ]);
  const noteRows = allNoteRows.filter((row) => includeJournals || row.kind !== "journal");
  const accountIds = accountRows.map((row) => row.id);
  const habitIds = habitRows.map((row) => row.id);
  const seriesIds = seriesRows.map((row) => row.id);
  const routineIds = routineRows.map((row) => row.id);
  const workoutIds = workoutRows.map((row) => row.id);
  const goalIds = goalRows.map((row) => row.id);
  const challengeIds = challengeRows.map((row) => row.id);
  const decisionIds = decisionRows.map((row) => row.id);
  const noteIds = noteRows.map((row) => row.id);
  const selectedNoteIds = new Set(noteIds);
  const tagIds = tagRows.map((row) => row.id);
  const [transactionRows, habitLogRows, metricPointRows, routineExerciseRows, workoutExerciseRows,
    goalLinkRows, challengeAttemptRows, challengeRuleRows, decisionReviewRows, decisionLinkRows, noteLinkRows,
    taggingRows, minimumCheckRows] = await Promise.all([
    accountIds.length ? db.select().from(transactions).where(inArray(transactions.accountId, accountIds)) : [],
    habitIds.length ? db.select().from(habitLogs).where(inArray(habitLogs.habitId, habitIds)) : [],
    seriesIds.length ? db.select().from(metricPoints).where(inArray(metricPoints.seriesId, seriesIds)) : [],
    routineIds.length ? db.select().from(routineExercises).where(inArray(routineExercises.routineId, routineIds)) : [],
    workoutIds.length ? db.select().from(workoutExercises).where(inArray(workoutExercises.workoutId, workoutIds)) : [],
    goalIds.length ? db.select().from(goalLinks).where(inArray(goalLinks.goalId, goalIds)) : [],
    challengeIds.length ? db.select().from(challengeAttempts).where(inArray(challengeAttempts.challengeId, challengeIds)) : [],
    challengeIds.length ? db.select().from(challengeRules).where(inArray(challengeRules.challengeId, challengeIds)) : [],
    decisionIds.length ? db.select().from(decisionReviews).where(inArray(decisionReviews.decisionId, decisionIds)) : [],
    decisionIds.length ? db.select().from(decisionLinks).where(inArray(decisionLinks.decisionId, decisionIds)) : [],
    noteIds.length ? db.select().from(noteLinks).where(inArray(noteLinks.sourceNoteId, noteIds)) : [],
    tagIds.length ? db.select().from(taggings).where(inArray(taggings.tagId, tagIds)) : [],
    accountIds.length ? db.select().from(minimumChecks).where(inArray(minimumChecks.accountId, accountIds)) : [],
  ]);
  // Slip reflections are private writing, so they follow the journal opt-in.
  const slipRows = includeJournals && habitIds.length
    ? await db.select().from(habitSlips).where(inArray(habitSlips.habitId, habitIds))
    : [];
  // Check-in reflections are private writing, so like slips they follow the journal opt-in.
  const checkinRows = includeJournals && goalIds.length
    ? await db.select().from(goalCheckins).where(inArray(goalCheckins.goalId, goalIds))
    : [];
  const goalNoteRows = includeJournals && goalIds.length ? await db.select().from(goalNotes).where(inArray(goalNotes.goalId, goalIds)) : [];
  const projectNoteRows = includeJournals && projectRows.length ? await db.select().from(projectNotes).where(inArray(projectNotes.projectId, projectRows.map((row) => row.id))) : [];
  const milestoneRows = goalIds.length
    ? await db.select().from(goalMilestones).where(inArray(goalMilestones.goalId, goalIds))
    : [];
  // File contents are NOT in the JSON export (they live in the database backup); only their records are.
  // Voice-note titles, tags and typed text are private writing, so they follow the journal opt-in.
  // What you sat with is reflective writing, so meditation notes follow the journal opt-in too.
  const [
    budgetRows, mediaRows, ideaRows, hobbyRows, meditationAll, photoRows, voiceRows,
    specialRows, billRows, investmentRows, practiceRows, reminderRows, wishRows, listRows, storyRows,
  ] = await Promise.all([
    db.select().from(budgets).where(eq(budgets.userId, user.id)),
    db.select().from(mediaItems).where(eq(mediaItems.userId, user.id)),
    db.select().from(ideas).where(eq(ideas.userId, user.id)),
    db.select().from(hobbies).where(eq(hobbies.userId, user.id)),
    db.select().from(meditationSessions).where(eq(meditationSessions.userId, user.id)),
    db.select().from(dailyPhotos).where(eq(dailyPhotos.userId, user.id)),
    includeJournals ? db.select().from(voiceNotes).where(eq(voiceNotes.userId, user.id)) : Promise.resolve([]),
    db.select().from(specialDays).where(eq(specialDays.userId, user.id)),
    db.select().from(recurringBills).where(eq(recurringBills.userId, user.id)),
    db.select().from(investments).where(eq(investments.userId, user.id)),
    db.select().from(practiceProblems).where(eq(practiceProblems.userId, user.id)),
    db.select().from(reminders).where(eq(reminders.userId, user.id)),
    db.select().from(wishes).where(eq(wishes.userId, user.id)),
    db.select().from(lists).where(eq(lists.userId, user.id)),
    db.select().from(storySteps).where(eq(storySteps.userId, user.id)),
  ]);
  const meditationRows = meditationAll.map((m) => (includeJournals ? m : { ...m, note: null }));
  const [hobbySessionRows, billPaymentRows, investmentEntryRows, listItemRows] = await Promise.all([
    hobbyRows.length ? db.select().from(hobbySessions).where(inArray(hobbySessions.hobbyId, hobbyRows.map((h) => h.id))) : [],
    billRows.length ? db.select().from(billPayments).where(inArray(billPayments.billId, billRows.map((b) => b.id))) : [],
    investmentRows.length ? db.select().from(investmentEntries).where(inArray(investmentEntries.investmentId, investmentRows.map((i) => i.id))) : [],
    listRows.length ? db.select().from(listItems).where(inArray(listItems.listId, listRows.map((l) => l.id))) : [],
  ]);
  const attemptIds = challengeAttemptRows.map((row) => row.id);
  const workoutExerciseIds = workoutExerciseRows.map((row) => row.id);
  const referencedExerciseIds = [...new Set([
    ...routineExerciseRows.map((row) => row.exerciseId),
    ...workoutExerciseRows.map((row) => row.exerciseId),
    ...recordRows.map((row) => row.exerciseId),
  ])];
  const [challengeDayRows, workoutSetRows, referencedExerciseRows] = await Promise.all([
    attemptIds.length ? db.select().from(challengeDays).where(inArray(challengeDays.attemptId, attemptIds)) : [],
    workoutExerciseIds.length ? db.select().from(workoutSets).where(inArray(workoutSets.workoutExerciseId, workoutExerciseIds)) : [],
    referencedExerciseIds.length ? db.select().from(exercises).where(inArray(exercises.id, referencedExerciseIds)) : [],
  ]);
  const challengeDayIds = challengeDayRows.map((row) => row.id);
  const challengeRuleLogRows = challengeDayIds.length
    ? await db.select().from(challengeRuleLogs).where(inArray(challengeRuleLogs.challengeDayId, challengeDayIds))
    : [];
  const exerciseRows = [...new Map(
    [...userExerciseRows, ...referencedExerciseRows].map((row) => [row.id, row]),
  ).values()];
  // Do not leave a visible note link or tag pointing at an excluded journal.
  const visibleNoteLinkRows = noteLinkRows.filter(
    (row) => row.targetNoteId === null || selectedNoteIds.has(row.targetNoteId),
  );
  const visibleTaggingRows = taggingRows.filter(
    (row) => row.entityType !== "note" || selectedNoteIds.has(row.entityId),
  );
  const packageBody = {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profile: { id: user.id, email: user.email, name: user.name, timezone: user.timezone, currency: user.currency },
    options: { includeJournals },
    excluded: ["password hashes", "TOTP secrets", "two-factor recovery-code hashes"],
    dictionary: {
      accounts: "Financial accounts and opening balances in minor currency units.",
      minimumChecks: "Monthly confirmations that an account kept its minimum balance.",
      transactions: "Signed account-ledger entries; transfers share transferGroupId.",
      habits: "Habit definitions (build or break), daily logs, and break-habit slips; slips are included only with journals.", tasks: "Tasks, project references, and recurrence lineage.", projects: "Projects with deadlines and finish dates, and what you logged on them; the log is included only with journals.",
      notes: "Markdown notes; journal rows are included only when requested.", metrics: "Numeric time series and dated points.", lists: "Lists of things worth keeping, and their items with a link, a note and the id of a picture.",
      fitness: "Routines, exercise definitions, workout history, sets, and personal records.",
      nutrition: "Foods, daily food entries, typed-in day totals, recipes, and nutrition targets.", study: "Timer presets and durable session snapshots/check-ins.",
      goals: "Goal definitions (with optional weekly/monthly targets), source links, dated milestones, and weekly check-ins; check-ins are included only with journals.", challenges: "Rules, attempt history, days, and rule logs.",
      decisions: "Decision records, append-only reviews, and evidence links.", preferences: "Non-secret application preferences.",
      tags: "Tags and polymorphic entity links.", xpEvents: "Append-only gamification ledger, with free days, treats, treats taken and story chapters opened alongside.",
      insights: "Cached deterministic insight records, if any exist.",
    },
    data: {
      accounts: accountRows, minimumChecks: minimumCheckRows, categories: categoryRows, transactions: transactionRows, habits: habitRows, habitLogs: habitLogRows, habitSlips: slipRows, reminders: reminderRows, budgets: budgetRows, mediaItems: mediaRows, ideas: ideaRows, hobbies: hobbyRows, hobbySessions: hobbySessionRows, meditationSessions: meditationRows, dailyPhotos: photoRows, specialDays: specialRows, practiceProblems: practiceRows, recurringBills: billRows, billPayments: billPaymentRows, wishes: wishRows, lists: listRows, listItems: listItemRows, investments: investmentRows, investmentEntries: investmentEntryRows, voiceNotes: voiceRows,
      projects: projectRows, projectNotes: projectNoteRows, tasks: taskRows, notes: noteRows, noteLinks: visibleNoteLinkRows, events: eventRows, metricSeries: seriesRows, metricPoints: metricPointRows,
      exercises: exerciseRows, routines: routineRows, routineExercises: routineExerciseRows, routineSchedule: scheduleRows, planOverrides: overrideRows,
      workouts: workoutRows, workoutExercises: workoutExerciseRows, workoutSets: workoutSetRows, personalRecords: recordRows,
      recipes: recipeRows, macroDays: macroRows, habitSkips: skipRows, freeDays: freeRows, rewards: rewardRows, rewardClaims: claimRows,
      foods: foodRows, foodEntries: foodEntryRows, nutritionTargets: nutritionTargetRows, studyPresets: presetRows, studySessions: sessionRows,
      goals: goalRows, goalLinks: goalLinkRows, goalMilestones: milestoneRows, goalCheckins: checkinRows, goalNotes: goalNoteRows, challenges: challengeRows, challengeAttempts: challengeAttemptRows,
      challengeRules: challengeRuleRows, challengeDays: challengeDayRows, challengeRuleLogs: challengeRuleLogRows,
      decisions: decisionRows, decisionReviews: decisionReviewRows, decisionLinks: decisionLinkRows,
      preferences: preferenceRows, tags: tagRows, taggings: visibleTaggingRows, xpEvents: xpRows, storySteps: storyRows, insights: insightRows,
    },
  };
  const stamp = new Date().toISOString().slice(0, 10);
  return download(`${JSON.stringify(packageBody, null, 2)}\n`, `atlas-context-v${EXPORT_SCHEMA_VERSION}-${stamp}.json`, "application/json; charset=utf-8");
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const url = new URL(request.url);
  if (url.searchParams.get("format") === "csv") return coreCsvExport(user);
  return contextPackage(user, url.searchParams.get("includeJournals") === "true");
}
