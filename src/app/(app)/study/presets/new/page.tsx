import { ModuleHeader } from "@/components/module-scaffold";
import { PresetForm } from "@/components/study/preset-form";
export const metadata = { title: "New timer mode" };
export default function NewStudyPresetPage() { return <div><ModuleHeader module="study" title="New timer mode" back={{ href: "/study", label: "Study" }} /><PresetForm /></div>; }
