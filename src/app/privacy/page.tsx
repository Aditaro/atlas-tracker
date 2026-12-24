import { LegalDoc } from "@/components/legal-doc";

export const metadata = { title: "Privacy" };
export const dynamic = "force-static";

export default function Page() {
  return <LegalDoc file="PRIVACY.md" />;
}
