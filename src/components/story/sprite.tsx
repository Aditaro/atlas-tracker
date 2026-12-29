import type { Backdrop, Foe, Rows } from "@/components/story/compose";
import { HERO, SPARK } from "@/components/story/art/hero";

/** Every frame side by side, one path for each ink. A frame is shown by moving the viewBox, so nothing is drawn again. */
type Sheet = { w: number; h: number; paths: [ink: string, d: string][] };

function sheet(frames: Rows[]): Sheet {
  const w = frames[0][0].length, h = frames[0].length, d = new Map<string, string>();
  frames.forEach((rows, f) => rows.forEach((row, y) => {
    for (const { 0: run, 1: ink, index } of row.matchAll(/([A-Z])\1*/g)) d.set(ink, `${d.get(ink) ?? ""}M${f * w + index} ${y}h${run.length}v1h-${run.length}z`);
  }));
  return { w, h, paths: [...d] };
}

/** `name` is how the animation finds it. */
function Sprite({ frames, name, x = 0, y = 0, frame = 0 }: { frames: Rows[]; name: string; x?: number; y?: number; frame?: number }) {
  const { w, h, paths } = sheet(frames);
  return <svg data-sprite={name} x={x} y={y} width={w} height={h} viewBox={`${frame * w} 0 ${w} ${h}`}>{paths.map(([ink, d]) => <path key={ink} className={ink} d={d} />)}</svg>;
}

const W = 96, GROUND = 56;

const World = ({ backdrop }: { backdrop: Backdrop }) => backdrop.rects.map(({ ink, blink, ...r }, i) => (
  <rect key={i} className={`${ink}${blink ? " blink" : ""}`} style={ink === "mist" || ink === "ash" || ink === "star" ? { animationDelay: `${(i % 7) * -0.9}s` } : undefined} x={r.x} y={r.y} width={r.w} height={r.h} />
));

/** The world of your story, beside the greeting on Home. Hidden while Atlas keeps its plain look. */
export function Skyline({ backdrop }: { backdrop: Backdrop }) {
  return <svg viewBox={`0 0 ${W} ${GROUND}`} aria-hidden className="pixel skyline"><World backdrop={backdrop} /></svg>;
}

/** The whole scene: a world, a deck to stand on, you, and whoever is in the way. Drawn on the server, moved by useFight. */
export function Scene({ backdrop, foe, fallen }: { backdrop: Backdrop; foe?: Foe; fallen?: boolean }) {
  const w = foe?.frames[0][0].length ?? 0, h = foe?.frames[0].length ?? 0, at = W - w - (foe?.inset ?? 0), reach = foe ? Math.max(-4, at - 26) : 6;
  return (
    <svg viewBox={`0 0 ${W} 64`} aria-hidden className="pixel block h-auto w-full rounded-card bg-surface">
      <World backdrop={backdrop} />
      <rect className="deck" y={GROUND + 1} width={W} height={7} /><rect className="line" y={GROUND} width={W} height={1} />
      {foe ? <Sprite name="foe" frames={foe.frames} x={at} y={GROUND - h} frame={fallen ? foe.fall.at(-1) : foe.idle[0]} /> : null}
      <Sprite name="hero" frames={foe && !fallen ? HERO : HERO.slice(0, 3)} x={reach} y={GROUND - 34} />
      {foe ? <Sprite name="spark" frames={SPARK} x={reach + 30} y={38} frame={3} /> : null}
    </svg>
  );
}

/** The opponent alone, small enough for a card. */
export function FoeAlone({ foe }: { foe: Foe }) {
  const w = foe.frames[0][0].length, h = foe.frames[0].length;
  return <svg viewBox={`0 0 ${w} ${h}`} aria-hidden className="pixel block h-full w-full"><Sprite name="foe" frames={foe.frames} frame={foe.idle[0]} /></svg>;
}
