import Link from "next/link";

/*
 * Spec v2, 02.7: Kennzahlen-Band auf --surface, drei Spalten, je eine
 * 2-px-Signalmarke ueber der Zahl. Jede Zahl ist selbst der Link auf
 * /benchmark, damit keine Zahl ohne Quelle im DOM steht (3.5). Werte und
 * Wortlaut sind unveraendert gegenueber der Startseite vor dieser Welle.
 */
const metrics = [
  {
    value: "44 / 44",
    label: "expected documents found in the top 8",
    context: "96-paper scientific corpus",
  },
  {
    value: "25 / 25",
    label: "expected documents found in the top 8, on a real library",
    context: "326 documents, MRR@8 0.84",
  },
  {
    value: "5 / 5",
    label: "unanswerable questions declined instead of guessed",
    context: "and 15 of 15 answers cite their sources",
  },
];

export function StatsBand() {
  return (
    <>
      <div className="nume" data-stats>
        {metrics.map((metric) => (
          <div key={metric.value} className="num">
            <Link
              href="/benchmark"
              className="t-figure num-fig"
              aria-label={`${metric.value} ${metric.label}, source: benchmark`}
            >
              {metric.value}
            </Link>
            <span className="t-small font-medium text-[var(--ink)]">{metric.label}</span>
            <span className="t-caption text-[var(--ink-2)]">{metric.context}</span>
          </div>
        ))}
      </div>

      <p className="t-caption numsrc">
        Measured per run. Raw results in the repository,{" "}
        <Link
          href="/benchmark"
          className="text-[var(--signal)] underline [text-underline-offset:2px]"
        >
          benchmark
        </Link>
        .
      </p>
    </>
  );
}
