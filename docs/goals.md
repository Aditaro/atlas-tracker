# Goals

Goals are a lens over records Atlas already owns. They keep an outcome visible
without creating a second, manually-maintained progress number.

## What is live

- Create a goal with a target, a start date, optional deadline and a clear
  direction: reach at least a value or get down to it.
- Link it to one active habit, metric series or account that belongs to the
  signed-in user.
- Habit goals can use completion count, summed recorded value or current raw
  daily streak. Count and sum begin at the goal start date.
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

- A created goal has exactly one source link. The database supports fan-out,
  but weighted multi-source maths needs a visible explanation before it enters
  the UI.
- Fitness exercise, task/project and challenge sources exist in the schema but
  are not selectable until their aggregation semantics are specified and tested.
- Status controls (pause, abandon and explicit achievement) are the next
  lifecycle slice. A derived completed value already displays as achieved.
- Goals do not award XP yet: a changing derived value should not silently mint
  repeated awards. An explicit milestone/achievement event is required first.

## Integrity rules

1. The server verifies ownership of the polymorphic source before writing a
   `goal_link`.
2. The start/deadline pair is validated as civil dates, with no deadline before
   its start.
3. Direction is persisted on the goal, never guessed from a source label.
4. Derived source data is scoped to the goal owner and limited to today where
   future values would misrepresent current progress.

## Follow-up

Add safe status actions and a compact goal detail/history view. Then add
exercise PR and task/project sources one at a time with pure aggregation tests;
do not expose a source type merely because its database enum already exists.
