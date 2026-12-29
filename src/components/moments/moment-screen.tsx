"use client";

import { SCENES } from "@/components/moments/scenes";
import { useBeat } from "@/components/moments/use-moments";
import { Button } from "@/components/ui/button";
import { CountUp } from "@/components/ui/count-up";
import { Sheet } from "@/components/ui/sheet";
import { isNumber, type Moment } from "@/lib/moments";

/** One moment, over everything. A tap anywhere moves on: only the button takes taps, so the rest reach the sheet, which closes itself. */
export default function MomentScreen({ moment, more, onClose }: { moment: Moment; more: boolean; onClose: () => void }) {
  const { draw, beat } = SCENES[moment.scene], struck = useBeat(beat), number = isNumber(moment);
  return (
    <Sheet label={`${moment.big} ${moment.title}`} onClose={onClose} className="moment m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden rounded-none border-0 bg-bg">
      <div className="pointer-events-none relative flex h-full flex-col items-center justify-end px-6 pt-8 pb-[calc(2rem+env(safe-area-inset-bottom))] text-center">
        <div aria-hidden className="absolute inset-0">{draw(moment)}</div>
        <div className="relative flex min-h-56 flex-col items-center justify-end">
          {/* The number counts while the scene plays and lands with it; the words keep their place until then. */}
          <p data-numeric className={`font-display leading-none font-bold text-spark ${number ? "text-8xl" : "text-5xl"} ${struck ? "m-hit" : ""}`}><CountUp lasts={beat}>{moment.big}</CountUp></p>
          <p className={`mt-3 max-w-80 font-display text-2xl leading-tight font-bold text-balance ${struck ? "line-in" : "invisible"}`}>{moment.title}</p>
          <p className={`mt-2 max-w-72 text-[0.9375rem] text-balance text-text-secondary ${struck ? "line-in" : "invisible"}`}>{moment.line}</p>
        </div>
        <Button type="button" variant="ghost" size="lg" className="pointer-events-auto relative mt-6" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>{more ? "Next" : "Carry on"}</Button>
      </div>
    </Sheet>
  );
}
