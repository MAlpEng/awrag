"use client";

import { Shield, Lock, Globe, Database, CheckCircle } from "lucide-react";

/*
 * Vertrag 2.5: Feature-Icons sind --ink-2, die Kachel traegt --tile + --edge.
 * Statusfarbe bleibt der Statuszeile vorbehalten, nicht der Icon-Flaeche.
 */
const BADGES = [
  { icon: Lock, title: "SSL/TLS", caption: "Encrypted" },
  { icon: Shield, title: "GDPR", caption: "Compliant" },
  { icon: Globe, title: "EU Data", caption: "Storage" },
  { icon: Database, title: "Encrypted", caption: "At Rest" },
  { icon: CheckCircle, title: "SOC 2", caption: "Infrastructure" },
];

export function TrustBadges() {
  return (
    <div className="rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
      <h2 className="t-h2 mb-6 text-center">Security &amp; Compliance Certifications</h2>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {BADGES.map(({ icon: Icon, title, caption }) => (
          <div key={title} className="flex flex-col items-center gap-2 text-center">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
              <Icon className="h-6 w-6 text-[var(--ink-2)]" strokeWidth={1.75} />
            </span>
            <h3 className="t-small font-semibold text-[var(--ink)]">{title}</h3>
            <p className="t-caption">{caption}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 border-t border-[var(--card-hair)] pt-6">
        <p className="t-caption text-center">
          All data is stored exclusively in the European Union with industry-leading security standards.
        </p>
      </div>
    </div>
  );
}
