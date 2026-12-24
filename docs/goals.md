# Goals

Goals are a lens over records Atlas already owns. They keep an outcome visible
without creating a second, manually-maintained progress number.

## What is live

- Create a goal with a target, a start date, optional deadline and a clear
  direction: reach at least a value or get down to it.
- Link it to one active habit, metric series, account or hobby, or to finished
  tasks or workouts, that belong to the signed-in user. Up to five counted or
  summed habits can feed one goal.
- Habit goals can use completion count, summed recorded value or current raw
  daily streak. Count and sum begin at the goal start date. A part-done day
  adds to a sum, but not to a count or a streak.
- Hobby goals count sessions or add up hours.
- Metric goals use the latest recorded point. Account goals use opening balance
  plus transactions through the user's local today, expressed in major currency
  units so a target and displayed balance agree.
- The list calculates progress, pace, deadline status and achievement state at
  read time. It never caches the current number.

- A goal with nothing to count ("learn to dunk") is followed with dated notes
  (`goal_notes`): no target, no links, and you mark it achieved yourself.
- Any active goal can have a reminder on chosen days; writing a note quiets it
  for that day.

## Boundaries

- Only habits can be combined in one goal, and each counts the same. Weighted
  multi-source maths needs a visible explanation before it enters the UI.
- Fitness exercise and challenge sources exist in the schema but are not
  selectable until their aggregation semantics are specified and tested.
- A goal can be paused, abandoned or marked achieved. A derived completed value
  already displays as achieved.
- Only a goal marked achieved (100) or a milestone marked done (40) earns XP. A
  changing derived value never does.

## Integrity rules

1. The server verifies ownership of the polymorphic source before writing a
   `goal_link`.
2. The start/deadline pair is validated as civil dates, with no deadline before
   its start.
3. Direction is persisted on the goal, never guessed from a source label.
4. Derived source data is scoped to the goal owner and limited to today where
   future values would misrepresent current progress.

## Follow-up

Add a compact goal detail/history view. Then add exercise PR sources with pure
aggregation tests;
do not expose a source type merely because its database enum already exists.
