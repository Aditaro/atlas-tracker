import { ImportForm } from "@/components/fitness/import-form";
import { ModuleHeader } from "@/components/module-scaffold";

export const metadata = { title: "Import history" };

export default function ImportPage() {
  return (
    <div>
      <ModuleHeader
        module="fitness"
        title="Import history"
        back={{ href: "/fitness", label: "Fitness" }}
      />
      <p className="text-sm text-text-secondary">
        Export a CSV from your other app, then pick the file here.
      </p>
      <ImportForm />
    </div>
  );
}
