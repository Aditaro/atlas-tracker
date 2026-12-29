import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ConfirmHost } from "@/components/ui/confirm";
import { ToastHost } from "@/components/ui/toast";
import { getCurrentUser } from "@/lib/auth";
import { getUserPreferences } from "@/lib/queries/settings";

const appName = process.env.APP_NAME || "Atlas";

export const metadata: Metadata = {
  title: { default: appName, template: `%s · ${appName}` },
  description: "Habits, money, fitness, notes and goals on one timeline.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: appName, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  // Keeps the layout under the Android status bar / gesture area.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1c20" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Rendering the saved theme on the document avoids a light-to-dark flash in
  // the installed app. Signed-out screens keep following the operating system.
  const user = await getCurrentUser();
  const preferences = user ? await getUserPreferences(user.id) : null;
  const explicitTheme =
    preferences?.theme && preferences.theme !== "system"
      ? preferences.theme
      : undefined;

  return (
    <html lang="en" data-theme={explicitTheme} data-tale={preferences?.look ?? undefined} suppressHydrationWarning>
      <body className="antialiased">{children}<ConfirmHost /><ToastHost /></body>
    </html>
  );
}
