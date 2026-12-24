import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  const appName = process.env.APP_NAME || "Atlas";

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          {/* The day-spine mark, drawn in markup so it themes with the app. */}
          <div
            aria-hidden
            className="mx-auto mb-4 flex h-12 items-end justify-center gap-1"
          >
            {[
              ["--f-tasks", 46],
              ["--f-body", 70],
              ["--f-habits", 92],
              ["--f-money", 60],
              ["--f-mind", 34],
            ].map(([token, height]) => (
              <span
                key={token as string}
                className="w-2 rounded-full"
                style={{
                  background: `var(${token})`,
                  height: `${height as number}%`,
                }}
              />
            ))}
          </div>
          <h1 className="font-display text-2xl font-bold">{appName}</h1>
          <p className="mt-1 text-sm text-text-muted">
            Everything you track, on one timeline.
          </p>
        </div>

        {/*
          LoginForm reads the `next` query param, and useSearchParams() opts a
          subtree out of prerendering unless it sits behind a boundary. Without
          this the production build fails on /login — dev never shows it.
        */}
        <Suspense fallback={<div className="h-[13.5rem]" />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
