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
      <p className="mt-1 text-sm text-text-muted">
        Bring your training in from another app. Export a CSV from it, then pick
        the file here.
      </p>
      <ImportForm />
    </div>
  );
}
