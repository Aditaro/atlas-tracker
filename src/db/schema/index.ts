/**
 * Schema barrel — the entry point drizzle.config.ts points at.
 * Every table, enum and view in the app must be reachable from here or
 * drizzle-kit will not see it.
 */
export * from "./shared";
export * from "./finance";
export * from "./habits";
export * from "./tasks";
export * from "./notes";
export * from "./fitness";
export * from "./nutrition";
export * from "./metrics";
export * from "./goals";
export * from "./challenges";
export * from "./gamification";
export * from "./calendar";
export * from "./insights";
export * from "./study";
export * from "./preferences";
export * from "./security";
export * from "./decisions";
export * from "./app-log";
export * from "./reminders";
export * from "./media";
export * from "./mind-extras";
export * from "./files";
export * from "./lists";
export * from "./finance-extras";
