"use client";

export const INPUT_CLASS = "mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";

export const FormError = ({ error }: { error: string | null }) =>
  error ? <p role="alert" className="text-sm text-critical">{error}</p> : null;
