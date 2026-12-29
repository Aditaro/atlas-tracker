"use client";

import dynamic from "next/dynamic";
import { ChessKnight } from "lucide-react";
import { PIECE } from "@/components/levels/pieces";
import { RankIcon } from "@/components/levels/rank-icon";
import { FOES } from "@/lib/duel";
import type { Moment, SceneName } from "@/lib/moments";
import { STAR } from "@/lib/star";

/** The story's drawings are heavy, so only its own two scenes fetch them. */
const StoryScene = dynamic(() => import("@/components/moments/story-scene"), { ssr: false });

/** When it starts, in milliseconds. */
const at = (ms: number, more?: React.CSSProperties) => ({ animationDelay: `${Math.round(ms)}ms`, ...more });
const many = <T,>(n: number, draw: (i: number) => T) => Array.from({ length: n }, (_, i) => draw(i));
/** Scattered, but the same every time. */
const stray = (i: number) => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
/** A line outward from a point, between two distances. */
const spoke = (x: number, y: number, a: number, from: number, to: number) => `M${x + Math.cos(a) * from} ${y + Math.sin(a) * from}L${x + Math.cos(a) * to} ${y + Math.sin(a) * to}`;
const Star = ({ x, y, size, ms, className = "m-pop fill-spark" }: { x: number; y: number; size: number; ms: number; className?: string }) => (
  <svg x={x - size / 2} y={y - size / 2} width={size} height={size} viewBox="0 0 24 24" overflow="visible"><path d={STAR} className={className} style={at(ms)} /></svg>
);
const Dust = ({ n = 46 }: { n?: number }) => many(n, (i) => <circle key={i} cx={stray(i) * 460 - 50} cy={stray(i + 99) * 520} r={0.7 + stray(i + 7)} className="m-fade fill-text-muted" style={at(stray(i + 31) * 900)} />);
/** Speed lines, from the middle out. */
const Rays = ({ ms }: { ms: number }) => many(28, (i) => {
  const a = (i / 28) * Math.PI * 2 + stray(i) * 0.12, far = 170 + stray(i + 3) * 420;
  return <path key={i} d={spoke(180, 290, a, 130, far)} pathLength={1} strokeWidth={0.8 + stray(i + 5) * 1.8} className="m-draw stroke-border-strong" style={at(ms + stray(i) * 160)} />;
});
/** A full-height frame, drawn past its edges on a wider screen. The eye rests at 180, 290; the words sit below 470. */
const Frame = ({ children }: { children: React.ReactNode }) => <svg viewBox="0 0 360 800" className="size-full overflow-visible" fill="none">{children}</svg>;

const PLOUGH = [[48, 214], [104, 188], [150, 214], [198, 246], [206, 318], [296, 336], [314, 252]] as const;
const GATE = ["M-84 -72Q0 -58 84 -72L79 -58Q0 -46 -79 -58Z", "M-64 -36H64V-28H-64Z", "M-50 -54H-40L-43 84H-53Z", "M50 -54H40L43 84H53Z", "M-5 -50H5V-34H-5Z"];
/** The temper line: along the edge of the blade, a little inside it. */
const HAMON = `M${many(29, (i) => { const t = i / 30, u = 1 - t; return `${-84 * u * u + 120 * u * t + 196 * t * t} ${8 * u * u + 12 * u * t - 34 * t * t - (5 - 3 * t) + Math.sin(i * 1.4) * 1.6 * u}`; }).join("L")}`;
const PETAL = "M0 0C-7 -5 -7 -14 0 -17C7 -14 7 -5 0 0Z";
const TWIGS = [[70, 402], [104, 372], [120, 330], [92, 316], [146, 346], [168, 314], [158, 262], [196, 300], [214, 270], [240, 288], [204, 226], [248, 240], [276, 262], [286, 214], [230, 192], [262, 176], [310, 236], [318, 190]] as const;

type Draw = { beat: number; draw: (m: Moment) => React.ReactNode };

/** What each moment looks like. `beat` is when it lands and the words come in. */
export const SCENES: Record<SceneName, Draw> = {
  /** Seven days: the seven stars of the Plough. */
  stars: { beat: 1900, draw: () => (
    <Frame>
      <Dust n={70} />
      <path d={`M${PLOUGH.map((p) => p.join(" ")).join("L")}L198 246`} pathLength={1} strokeWidth={1.5} className="m-draw stroke-text-muted" style={at(1100, { animationDuration: "900ms" })} />
      {PLOUGH.map(([x, y], i) => <Star key={i} x={x} y={y} size={i === 6 ? 40 : 28} ms={150 + i * 140} />)}
    </Frame>
  ) },
  /** Thirty: the moon from new to full, over still water. */
  moon: { beat: 1700, draw: () => (
    <Frame>
      <Dust />
      <clipPath id="moon"><circle cx={180} cy={250} r={100} /></clipPath>
      <g clipPath="url(#moon)">
        <circle cx={180} cy={250} r={100} className="fill-spark" />
        {[[150, 220, 18], [214, 262, 26], [168, 300, 12], [226, 200, 9], [130, 270, 8]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} className="fill-bg opacity-10" />)}
        <circle cx={180} cy={250} r={104} className="m-eclipse fill-surface" />
      </g>
      <path d="M-200 420H560" className="stroke-border-strong" />
      {many(9, (i) => <path key={i} d={`M${180 - 92 + i * 9 + stray(i) * 14} ${432 + i * 8}H${180 + 92 - i * 9 - stray(i + 4) * 14}`} pathLength={1} strokeWidth={2} className="m-draw stroke-spark opacity-60" style={at(1000 + i * 70)} />)}
    </Frame>
  ) },
  /** Fifty: through five gates, one for every ten days. */
  gates: { beat: 1700, draw: () => (
    <Frame>
      <Star x={180} y={300} size={34} ms={1300} />
      <g className="m-walk">{many(5, (i) => <g key={i} transform={`translate(180 ${300 + i * 4}) scale(${0.34 * 1.62 ** i})`}><g className="m-fade" style={at(i * 260, { opacity: 1 - i * 0.12 })}>{GATE.map((d) => <path key={d} d={d} className="fill-body" />)}</g></g>)}</g>
    </Frame>
  ) },
  /** Every hundred: that many cuts, and one last. */
  cuts: { beat: 1900, draw: ({ n }) => (
    <Frame>
      {many(Math.min(n, 300), (i) => {
        const a = stray(i) * Math.PI, x = stray(i + 50) * 420 - 30, y = 80 + stray(i + 70) * 380, far = 160 + stray(i + 9) * 260;
        return <path key={i} d={spoke(x, y, a, -far, far)} pathLength={1} strokeWidth={0.6 + stray(i + 2)} className="m-cut stroke-text" style={at((i / Math.min(n, 300)) * 1400)} />;
      })}
      <path d="M-60 430L430 120L-60 440Z" className="m-last fill-spark" style={at(1700)} />
    </Frame>
  ) },
  /** A year: a mark for every day, spring to winter, around the sun. */
  year: { beat: 2500, draw: ({ n }) => (
    <Frame>
      {many(365, (i) => {
        const a = (i / 365) * Math.PI * 2 - Math.PI / 2, far = i % 30 === 0 ? 150 : 138;
        return <path key={i} d={spoke(180, 270, a, 120, far)} strokeWidth={1.6} className={`m-fade ${["stroke-habits", "stroke-spark", "stroke-body", "stroke-tasks"][Math.floor(i / 91.3)]}`} style={at(i * 6)} />;
      })}
      {many(Math.min(3, Math.round(n / 365)) - 1, (i) => <circle key={i} cx={180} cy={270} r={164 + i * 10} pathLength={1} strokeWidth={2} className="m-draw stroke-spark" style={at(1800 + i * 200)} />)}
      <circle cx={180} cy={270} r={38} className="m-pop fill-spark" style={at(2100)} />
      {many(12, (i) => <g key={i} transform={`translate(180 270) rotate(${i * 30})`}><path d="M0 -52V-68" pathLength={1} strokeWidth={3} className="m-draw stroke-spark" style={at(2300)} /></g>)}
    </Frame>
  ) },
  /** Body: up the mountain, one camp higher each time, to a flag. */
  mountain: { beat: 2000, draw: ({ tier }) => (
    <Frame>
      <circle cx={236} cy={210} r={54} className="m-rise fill-spark" style={at(700, { animationDuration: "1300ms" })} />
      <path d="M-120 470L20 300L70 340L150 250L230 330L300 270L480 470Z" className="m-rise fill-surface-2" />
      <path d="M-120 520L60 380L180 180L236 262L262 244L420 430L480 520Z" className="m-rise fill-surface-3" style={at(150)} />
      <path d="M180 180L152 228L170 220L184 238L202 218L212 228Z" className="m-fade fill-text" style={at(600)} />
      <path d="M74 470L128 420L92 384L160 346L136 308L188 280L168 246L180 184" pathLength={1} strokeWidth={2.5} className="m-draw stroke-spark" style={at(600, { animationDuration: "1300ms", animationTimingFunction: "linear" })} />
      {[[128, 420], [92, 384], [160, 346], [136, 308], [188, 280], [168, 246]].slice(0, tier).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4.5} className="m-pop fill-bg stroke-spark" strokeWidth={2.5} style={at(800 + i * 180)} />)}
      <path d="M180 182V138" strokeWidth={3} pathLength={1} className="m-draw stroke-text" style={at(1850)} /><path d="M181 138L214 149L181 160Z" className="m-pop fill-body" style={at(1950)} />
    </Frame>
  ) },
  /** Mind: a circle in one stroke of the brush. */
  circle: { beat: 1500, draw: ({ tier }) => (
    <Frame>
      <path d="M150 168A118 118 0 1 0 252 190" pathLength={1} strokeWidth={26} strokeLinecap="round" className="m-brush stroke-text" />
      {[[134, 1.5], [104, 3], [128, 1], [98, 1]].map(([r, w], i) => <path key={r} d={`M${180 - r * 0.2} ${280 - r * 0.96}A${r} ${r} 0 1 0 ${180 + r * 0.66} ${280 - r * 0.73}`} pathLength={1} strokeWidth={w} className="m-brush stroke-text opacity-40" style={at(60 + i * 50)} />)}
      {many(4 + tier * 2, (i) => <circle key={i} cx={262 + stray(i) * 70} cy={150 + stray(i + 8) * 70} r={1.5 + stray(i + 20) * 5} className="m-pop fill-text" style={at(1050 + i * 30)} />)}
      <rect x={272} y={376} width={30} height={30} rx={3} className="m-pop fill-body" style={at(1450)} /><Star x={287} y={391} size={20} ms={1500} className="m-pop fill-bg" />
    </Frame>
  ) },
  /** Craft: three blows of the hammer, and the steel cools. */
  blade: { beat: 2300, draw: () => (
    <Frame>
      <g transform="translate(180 290) rotate(-52)">
        <path d="M-84 8Q60 6 196 -34L202 -42Q56 -10 -84 -10Z" className="m-cool fill-text" />
        <path d={HAMON} pathLength={1} strokeWidth={1.6} className="m-draw stroke-surface" style={at(1500, { animationDuration: "800ms" })} />
        <rect x={-94} y={-20} width={9} height={38} rx={3} className="m-pop fill-spark" style={at(1500)} />
        <path d="M-94 -8H-190L-196 -4V6L-190 9H-94Z" className="m-fade fill-surface-3" style={at(1500)} />
        {many(6, (i) => <path key={i} d={`M${-106 - i * 14} -7L${-99 - i * 14} 1L${-106 - i * 14} 8L${-113 - i * 14} 1Z`} className="m-pop fill-text-muted" style={at(1600 + i * 50)} />)}
        {many(3, (blow) => many(11, (i) => {
          const a = -Math.PI * (0.06 + 0.88 * (i / 10)), x = -20 + blow * 60, y = -14 - blow * 7, far = 50 + stray(i + blow * 11) * 90;
          return <path key={`${blow}${i}`} d={spoke(x, y, a, 14, far)} pathLength={1} strokeWidth={2.2} className="m-spark stroke-spark" style={at(150 + blow * 420)} />;
        }))}
      </g>
      <Star x={274} y={109} size={46} ms={2200} />
    </Frame>
  ) },
  /** The rest of life: a branch, with more in flower the longer it has been. */
  branch: { beat: 2000, draw: ({ tier }) => (
    <Frame>
      {["M-40 470Q60 410 110 360T190 290T330 200", "M110 360Q96 338 90 312", "M150 322Q170 286 156 258", "M214 272Q206 236 212 190T270 170", "M250 246Q290 250 324 236"].map((d, i) => <path key={d} d={d} pathLength={1} strokeWidth={i ? 4 : 9} strokeLinecap="round" className="m-draw stroke-surface-3" style={at(i * 220, { animationDuration: "1000ms" })} />)}
      {TWIGS.slice(0, Math.min(TWIGS.length, 4 + tier * 3)).map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${stray(i) * 70}) scale(${0.75 + stray(i + 4) * 0.5})`}>
          <g className="m-pop" style={at(800 + i * 70)}>{many(5, (p) => <path key={p} d={PETAL} transform={`rotate(${p * 72})`} className="fill-body" />)}<circle r={3} className="fill-spark" /></g>
        </g>
      ))}
      {many(10, (i) => <g key={i} transform={`translate(${stray(i) * 320 + 20} ${160 + stray(i + 12) * 120})`}><path d={PETAL} className="m-petal fill-body" style={at(1200 + i * 130)} /></g>)}
    </Frame>
  ) },
  /** Something you gave up: the chain, and the cut. */
  chain: { beat: 1500, draw: () => (
    <Frame>
      {[0, 1].map((side) => (
        <g key={side} className={side ? "m-drop-right" : "m-drop-left"}>
          {many(5, (i) => { const x = side ? 206 + i * 44 : 154 - i * 44; return <rect key={i} x={x - 30} y={i % 2 ? 283 : 272} width={60} height={i % 2 ? 14 : 36} rx={i % 2 ? 7 : 18} strokeWidth={8} className="stroke-text-muted" />; })}
        </g>
      ))}
      <path d="M60 480L330 90L66 484Z" className="m-last fill-spark" style={at(800)} />
      {many(14, (i) => { const a = (i / 14) * Math.PI * 2, far = 40 + stray(i) * 80; return <path key={i} d={spoke(180, 290, a, 12, far)} pathLength={1} strokeWidth={2} className="m-spark stroke-spark" style={at(860)} />; })}
      <Star x={180} y={290} size={54} ms={1450} />
    </Frame>
  ) },
  /** A challenge: a square for every day, and the knight lands on the last. */
  board: { beat: 2100, draw: ({ n }) => {
    const cells = Math.min(Math.max(n, 1), 100), wide = Math.ceil(Math.sqrt(cells)), size = 280 / wide;
    return (
      <Frame>
        {many(cells, (i) => { const c = i % wide, r = Math.floor(i / wide); return <rect key={i} x={40 + c * size + 1} y={140 + r * size + 1} width={size - 2} height={size - 2} className={`m-pop ${(c + r) % 2 ? "fill-surface-3" : "fill-accent"}`} style={at((i / cells) * 1500)} />; })}
        <g className="m-land" style={at(1650)}><circle cx={180} cy={280} r={74} className="fill-bg" /><ChessKnight x={124} y={222} width={112} height={112} strokeWidth={1.25} className="fill-spark stroke-bg" /></g>
        <circle cx={180} cy={280} r={80} strokeWidth={3} className="m-ring stroke-spark" style={at(2050)} />
      </Frame>
    );
  } },
  /** A goal: the arrow, and the middle of the target. */
  target: { beat: 1250, draw: () => (
    <Frame>
      <g className="m-shake" style={at(1120)}>
        {[[118, 22], [80, 16], [48, 12]].map(([r, w], i) => <circle key={r} cx={200} cy={250} r={r} pathLength={1} strokeWidth={w} className={`m-draw ${i % 2 ? "stroke-surface-3" : "stroke-text"}`} style={at(i * 160)} />)}
        <circle cx={200} cy={250} r={18} className="m-pop fill-spark" style={at(450)} />
      </g>
      <g className="m-arrow" style={at(900)}>
        <path d="M200 250L70 470" strokeWidth={5} className="stroke-accent" />
        {[0, 1, 2].map((i) => <path key={i} d={`M${76 + i * 9} ${460 - i * 15}l-16 2m16 -2l6 15`} strokeWidth={3} className="stroke-body" />)}
      </g>
      {[0, 1].map((i) => <circle key={i} cx={200} cy={250} r={120} strokeWidth={3} className="m-ring stroke-spark" style={at(1130 + i * 140)} />)}
    </Frame>
  ) },
  /** A new title: the old piece is cut down, and the next one stands where it stood. */
  promotion: { beat: 1500, draw: ({ n }) => (
    <Frame>
      <RankIcon level={Math.max(1, n - 1)} x={105} y={215} width={150} height={150} className="m-old stroke-text-muted" />
      <path d="M-40 420L400 150L-36 428Z" className="m-last fill-text" style={at(450)} />
      <Rays ms={1050} />
      <RankIcon level={n} x={80} y={190} width={200} height={200} className="m-stand fill-surface-3 stroke-spark" />
    </Frame>
  ) },
  /** Seven perfect days: the week's seven pieces go over, one into the next. */
  dominoes: { beat: 2000, draw: () => (
    <Frame>
      <path d="M-200 352H560" className="stroke-border-strong" />
      {FOES.map((foe, i) => { const Piece = PIECE[foe]; return <g key={foe} className="m-tip" style={at(500 + i * 170)}><Piece x={-6 + i * 45} y={308} width={44} height={44} strokeWidth={1.5} className="fill-surface-2 stroke-text" /></g>; })}
      {FOES.map((foe, i) => <Star key={foe} x={45 + i * 45} y={250 - Math.sin((i / 6) * Math.PI) * 64} size={26} ms={760 + i * 170} />)}
    </Frame>
  ) },
  /** A project: a castle, storey by storey. */
  castle: { beat: 2000, draw: () => (
    <Frame>
      <path d="M40 470L66 410H294L320 470Z" className="m-rise fill-surface-3" />
      {many(5, (i) => { const w = 250 - i * 40, y = 410 - i * 50; return (
        <g key={i} className="m-set" style={at(300 + i * 280)}>
          <rect x={180 - w / 2 + 26} y={y - 30} width={w - 52} height={30} className="fill-text" />
          {many(Math.max(1, 4 - i), (k) => <rect key={k} x={180 - Math.max(1, 4 - i) * 11 + k * 22 + 6} y={y - 22} width={10} height={14} className="fill-bg" />)}
          <path d={`M${180 - w / 2 - 6} ${y - 24}Q${180 - w / 2 + 22} ${y - 32} ${180 - w / 2 + 38} ${y - 52}H${180 + w / 2 - 38}Q${180 + w / 2 - 22} ${y - 32} ${180 + w / 2 + 6} ${y - 24}Z`} className="fill-border-strong" />
        </g>
      ); })}
      <Star x={180} y={142} size={46} ms={1850} />
    </Frame>
  ) },
  /** Workouts: plates on, and the bar bends. */
  bar: { beat: 1600, draw: ({ tier }) => (
    <Frame>
      <g className="m-heave" style={at(1250)}>
        <path d="M-30 290H390" strokeWidth={9} className="stroke-text-muted" />
        {many(Math.min(4, 1 + tier), (i) => [-1, 1].map((side) => <rect key={`${i}${side}`} x={180 + side * (104 + i * 24) - 9} y={290 - (74 - i * 13)} width={18} height={(74 - i * 13) * 2} rx={5} className={`${side < 0 ? "m-from-left" : "m-from-right"} ${["fill-body", "fill-spark", "fill-tasks", "fill-text"][i]}`} style={at(150 + i * 240)} />))}
        {[-1, 1].map((side) => <rect key={side} x={180 + side * 88 - 5} y={272} width={10} height={36} rx={3} className="fill-text" />)}
      </g>
      {many(16, (i) => <circle key={i} cx={110 + stray(i) * 140} cy={290 + (stray(i + 5) - 0.5) * 60} r={8 + stray(i + 11) * 20} className="m-chalk fill-text" style={at(1280 + i * 14)} />)}
    </Frame>
  ) },
  /** Problems solved: thrown stars, stuck in the board. */
  shuriken: { beat: 1400, draw: ({ tier }) => (
    <Frame>
      {many(5, (i) => <rect key={i} x={50 + i * 53} y={110} width={49} height={330} className="m-fade fill-surface-2" style={at(i * 50)} />)}
      {([[180, 260], [110, 190], [252, 210], [130, 350], [240, 340]] as const).slice(0, Math.min(5, tier + 2)).map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d="M-34 18L-12 4L-20 30M26 -26L8 -8L34 6" pathLength={1} strokeWidth={2} className="m-draw stroke-border-strong" style={at(460 + i * 180)} />
          <g className="m-throw" style={at(300 + i * 180)}><path d={STAR} transform="scale(3.4) translate(-12 -12)" className="fill-text" /><circle r={6} className="fill-surface-2" /></g>
        </g>
      ))}
    </Frame>
  ) },
  /** The story: whoever stood in the way, down. */
  boss: { beat: 1100, draw: (m) => <><StoryScene story={m.story!} /><Frame><path d="M-60 400L430 150L-56 410Z" className="m-last fill-spark" style={at(500)} /></Frame></> },
  /** The next chapter: its world, and you walking into it. */
  chapter: { beat: 1200, draw: (m) => <StoryScene story={m.story!} /> },
};
