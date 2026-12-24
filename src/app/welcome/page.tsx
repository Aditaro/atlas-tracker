import { redirect } from "next/navigation";
import { WelcomeForm } from "@/components/settings/welcome-form";
import { requireUser } from "@/lib/auth";
import { getUserPreferences } from "@/lib/queries/settings";

export const metadata = { title: "Welcome" };

/** First launch on a phone: a name, a currency, or bring everything back from a backup. */
export default async function WelcomePage() {
  const user = await requireUser();
  if (user.name) redirect("/");
  const preferences = await getUserPreferences(user.id);
  return <WelcomeForm timezone={user.timezone} theme={preferences.theme} weekStartsOn={preferences.weekStartsOn} />;
}
