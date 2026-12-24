import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Spec v2, 02.7 + 3.3: Der Seitenabschnitt unter dem Hero ist ein Muster,
 * kein Einzelfall. Jede Sektion traegt denselben Container (--w-page +
 * 2 * --gutter) und ihren Abstand aus --section-y; jede zweite Sektion
 * bekommt `tight` (96 statt 128 bei 1440), damit nicht jeder Schnitt gleich
 * aussieht. Der Abstand steht in `globals.css`, nicht hier.
 */
type SectionProps = {
  children: ReactNode;
  id?: string;
  tight?: boolean;
  surface?: boolean;
  className?: string;
};

export function Section({ children, id, tight, surface, className }: SectionProps) {
  return (
    <section
      id={id}
      className={cn("sec", tight && "sec-tight", surface && "sec-surface", className)}
    >
      <div className="sec-in">{children}</div>
    </section>
  );
}

type SectionHeadProps = {
  /** Sektionskopf, immer eine h2 mit .t-section (40/46 bei 1440) */
  title: ReactNode;
  id?: string;
  /** Ein Satz unter dem Kopf, hoechstens 52ch breit */
  lede?: ReactNode;
  /** Badge ueber dem Kopf; bleibt optional, weil nicht jede Sektion eins traegt */
  eyebrow?: ReactNode;
};

export function SectionHead({ title, id, lede, eyebrow }: SectionHeadProps) {
  return (
    <div className="sec-head">
      {eyebrow ? <div className="mb-3">{eyebrow}</div> : null}
      <h2 id={id} className="t-section">
        {title}
      </h2>
      {lede ? <p className="t-lead sec-lede">{lede}</p> : null}
    </div>
  );
}
