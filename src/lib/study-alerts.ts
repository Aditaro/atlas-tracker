/** Browser-portable copy for an active study-timer phase transition. */
export function timerAlertCopy({
  kind,
  isLongBreak,
  hasNextPhase,
}: {
  kind: "focus" | "break";
  isLongBreak: boolean;
  hasNextPhase: boolean;
}) {
  if (!hasNextPhase) {
    return {
      title: "Study session complete",
      body: "Your final focus block is complete. Finish when you are ready.",
    };
  }
  if (kind === "focus") {
    return {
      title: "Focus block complete",
      body: isLongBreak
        ? "Take a long break when you are ready."
        : "Take a short break when you are ready.",
    };
  }
  return {
    title: "Break complete",
    body: "Your next focus block is ready when you are.",
  };
}
