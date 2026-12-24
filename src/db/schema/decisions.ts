/**
 * Decisions are interpretation records, deliberately separate from daily
 * activity. A review is append-only: later learning must not rewrite what was
 * known, chosen, or expected at the time of the decision.
 */
import {
  date,
  index,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, updatedAt, users } from "./shared";

export const decisionStatusEnum = pgEnum("decision_status", [
  "active",
  "reviewed",
  "archived",
]);

export const decisionReviewOutcomeEnum = pgEnum("decision_review_outcome", [
  "helpful",
  "mixed",
  "not_helpful",
  "too_early",
]);

/** The entity family a decision deliberately cites as context or evidence. */
export const decisionLinkSourceTypeEnum = pgEnum("decision_link_source_type", [
  "habit",
  "metric_series",
  "account",
  "task",
  "note",
  "workout",
]);

/** A link describes why the record matters; it is not a mutable tag. */
export const decisionLinkRoleEnum = pgEnum("decision_link_role", [
  "context",
  "action",
  "signal",
]);

export const decisions = pgTable(
  "decisions",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    question: text().notNull(),
    choice: text().notNull(),
    context: text(),
    rationale: text(),
    assumptions: text(),
    expectedOutcome: text(),
    decidedOn: date({ mode: "string" }).notNull(),
    reviewDueOn: date({ mode: "string" }),
    status: decisionStatusEnum().notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("decisions_user_idx").on(t.userId),
    index("decisions_status_idx").on(t.userId, t.status),
    index("decisions_review_due_idx").on(t.userId, t.reviewDueOn),
    index("decisions_decided_on_idx").on(t.userId, t.decidedOn),
  ],
);

export const decisionReviews = pgTable(
  "decision_reviews",
  {
    id: pk(),
    decisionId: uuid()
      .notNull()
      .references(() => decisions.id, { onDelete: "cascade" }),
    reviewedOn: date({ mode: "string" }).notNull(),
    outcome: decisionReviewOutcomeEnum().notNull(),
    whatHappened: text().notNull(),
    nextChange: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("decision_reviews_decision_idx").on(t.decisionId),
    index("decision_reviews_reviewed_on_idx").on(t.reviewedOn),
  ],
);

/**
 * Typed, owner-checked pointers into the rest of Atlas. A polymorphic foreign
 * key cannot enforce ownership, so the create route verifies the source row
 * before writing. Deleting a decision deletes its links; deleting a source
 * leaves the historical pointer intact and it renders as unavailable.
 */
export const decisionLinks = pgTable(
  "decision_links",
  {
    id: pk(),
    decisionId: uuid()
      .notNull()
      .references(() => decisions.id, { onDelete: "cascade" }),
    sourceType: decisionLinkSourceTypeEnum().notNull(),
    sourceId: uuid().notNull(),
    role: decisionLinkRoleEnum().notNull().default("context"),
    createdAt: createdAt(),
  },
  (t) => [
    index("decision_links_decision_idx").on(t.decisionId),
    index("decision_links_source_idx").on(t.sourceType, t.sourceId),
    uniqueIndex("decision_links_decision_source_uq").on(t.decisionId, t.sourceType, t.sourceId),
  ],
);
