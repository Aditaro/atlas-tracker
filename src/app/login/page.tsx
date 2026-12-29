import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  const appName = process.env.APP_NAME || "Atlas";

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element -- the app's own icon */}
        <img src="/icon-192.png" alt="" className="size-16" />
        <h1 className="mt-5 font-display text-4xl font-bold">{appName}</h1>
        <p className="mt-2 mb-8 text-[0.9375rem] text-text-secondary">Everything you track, in one place.</p>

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
