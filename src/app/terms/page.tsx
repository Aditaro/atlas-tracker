import { LegalDoc } from "@/components/legal-doc";

export const metadata = { title: "Terms" };
export const dynamic = "force-static";

export default function Page() {
  return <LegalDoc file="TERMS.md" />;
}
