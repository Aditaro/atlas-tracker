import { ModuleHeader } from "@/components/module-scaffold";
import Link from "next/link";
import { Plus } from "lucide-react";
import { CardHeader } from "@/components/ui/card";
import { Row, Rows, Tile } from "@/components/ui/rows";
import { addPath, FAMILIES, FAMILY_ORDER, LENSES, MODULES_BY_FAMILY } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { getModuleGlances } from "@/lib/queries/home";
import { userToday } from "@/lib/queries/today";
import { settle } from "@/lib/settle";

export const metadata = { title: "Track" };

/** Challenges are logged daily like a habit, so they sit with them here as well as under Review. */
const CHALLENGES = LENSES.filter((l) => l.key === "challenges").map((l) => ({ ...l, addHref: "/challenges/new" }));

const PLUS = "press grid size-11 shrink-0 place-items-center rounded-card text-text-secondary hover:bg-surface-2 hover:text-text";

/** The cut of colour before each group's name. */
const Blade = ({ style }: { style?: React.CSSProperties }) => <span aria-hidden className="h-4 w-1.5 -skew-x-[20deg] bg-current" style={style} />;

/** Every module, grouped the same way everywhere, each with where it stands and a plus to add. Ones never used wait at the end of their group. */
export default async function TrackPage() {
  const user = await requireUser();
  const glances = (await settle("glances", getModuleGlances(user.id, userToday(user.timezone)))) ?? null;
  return (
    <div>
      <ModuleHeader title="Track" />
      <div className="panels mt-4 grid items-start gap-4 lg:grid-cols-2">
        {FAMILY_ORDER.map((family) => {
          const all = [...MODULES_BY_FAMILY[family], ...(family === "habits" ? CHALLENGES : [])];
          const used = all.filter((m) => !glances || glances[m.key]), unused = all.filter((m) => !used.includes(m));
          return (
            <section key={family} aria-label={FAMILIES[family].label}>
              <CardHeader title={FAMILIES[family].label} icon={Blade} accent={family} />
              {used.length ? (
                <Rows>
                  {used.map((m) => (
                    <Row key={m.key} href={m.href} lead={<Tile icon={m.icon} family={family} />} title={m.label} detail={glances?.[m.key]}>
                      <Link href={addPath(m)} aria-label={`Add to ${m.label}`} className={PLUS}><Plus className="size-5" /></Link>
                    </Row>
                  ))}
                </Rows>
              ) : null}
              {unused.length ? (
                <div className={used.length ? "mt-3" : ""}>
                  <p className="text-[0.8125rem] text-text-muted">Not started</p>
                  <ul className="grid grid-cols-2 gap-x-4">
                    {unused.map((m) => (
                      <li key={m.key} className="flex items-center">
                        <Link href={m.href} className="press flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm text-text-secondary hover:text-text"><m.icon className="size-4 shrink-0 text-text-muted" aria-hidden />{m.label}</Link>
                        <Link href={addPath(m)} aria-label={`Add to ${m.label}`} className={PLUS}><Plus className="size-4" /></Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
