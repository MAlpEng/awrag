import { MapPin, CheckCircle2, ExternalLink, ChevronDown, Database, Server } from "lucide-react";

/*
 * Vertrag 2.5/2.6: keine Emoji (Flaggen), keine getoenten Karteikasten, kein
 * Eintritts-Animationseffekt. Zustaende tragen --success-Text, Flaechen --tile.
 */
const LOCATIONS = [
  {
    icon: Database,
    title: "Finland (Helsinki)",
    role: "Database & File Storage",
    facts: ["Self-hosted PostgreSQL (same host as the application)", "Certification: SOC 2 Type 2"],
    checks: [
      "IP geolocation confirms Finland",
      "Database service answers from the same host as awrag.io",
      "TLS certificate shows EU location",
    ],
  },
  {
    icon: Server,
    title: "Finland (Helsinki)",
    role: "Application Hosting",
    facts: ["Data Center: Helsinki Region", "Certification: SOC 2 Type II, ISO 27001"],
    checks: [
      "IP geolocation confirms Finland",
      "Server response headers show EU",
      "Latency tests confirm Nordic location",
    ],
  },
];

const TOOLS = [
  {
    heading: "IP Geolocation Services",
    links: [
      { href: "https://www.iplocation.net/", label: "IP Location.net" },
      { href: "https://ipapi.co/", label: "ipapi.co" },
      { href: "https://www.maxmind.com/en/locate-my-ip-address", label: "MaxMind GeoIP" },
    ],
  },
  {
    heading: "Network Analysis Tools",
    links: [
      { href: "https://mxtoolbox.com/", label: "MXToolbox DNS Lookup" },
      { href: "https://www.ssllabs.com/ssltest/", label: "SSL Labs Server Test" },
      { href: "https://tools.keycdn.com/geo", label: "KeyCDN Geo Tool" },
    ],
  },
];

export function DataLocationVerification() {
  return (
    <div>
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-col items-center gap-2 text-center [&::-webkit-details-marker]:hidden">
          <h3 className="t-h3 flex items-center justify-center gap-2">
            <MapPin className="h-5 w-5 text-[var(--ink-2)]" strokeWidth={1.75} />
            Verified Data Locations
          </h3>
          <p className="t-small">
            Independently verifiable proof that all your data is stored in the European Union.
          </p>
          <ChevronDown
            className="h-6 w-6 text-[var(--ink-3)] transition-transform [transition-duration:var(--dur-2)] group-open:rotate-180"
            strokeWidth={1.75}
          />
        </summary>

        <div className="mt-8 flex flex-col gap-6">
          <div className="grid gap-4 md:grid-cols-2">
            {LOCATIONS.map((location) => {
              const Icon = location.icon;
              return (
                <div
                  key={location.title}
                  className="flex flex-col gap-4 rounded-block border border-[var(--card-edge)] bg-[var(--card)] p-6"
                >
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                      <Icon className="h-5 w-5 text-[var(--ink-2)]" strokeWidth={1.75} />
                    </span>
                    <div className="flex flex-col gap-1">
                      <h4 className="t-h4">{location.title}</h4>
                      <p className="t-caption">{location.role}</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    {location.facts.map((fact) => (
                      <div key={fact} className="flex items-center gap-2">
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-[var(--success)]"
                          strokeWidth={2}
                        />
                        <span className="t-caption text-[var(--ink-2)]">{fact}</span>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-[var(--card-hair)] pt-3">
                    <p className="t-caption mb-2 font-semibold text-[var(--ink)]">How to verify</p>
                    <ul className="flex flex-col gap-1">
                      {location.checks.map((check) => (
                        <li key={check} className="t-caption">
                          {check}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-block border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] bg-[var(--tile)] p-6">
            <h4 className="t-h4 mb-3 flex items-center gap-2">
              <ExternalLink className="h-4 w-4 text-[var(--ink-2)]" strokeWidth={1.75} />
              Independent verification tools
            </h4>
            <p className="t-small mb-4">
              You can independently verify our data locations using these trusted third-party tools.
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              {TOOLS.map((tool) => (
                <div key={tool.heading} className="flex flex-col gap-2">
                  <h5 className="t-label">{tool.heading}</h5>
                  <ul className="flex flex-col gap-1">
                    {tool.links.map((link) => (
                      <li key={link.href}>
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="t-small inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
                        >
                          {link.label}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-[var(--edge)] pt-4">
              <p className="t-caption">
                <span className="font-semibold text-[var(--ink)]">How to test:</span> Use any of the
                tools above with our domain (awrag.io) or IP address to independently verify our EU
                data center locations. All results should confirm a Finland location.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-block border border-[var(--success)] bg-[var(--success-soft)] p-4">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]"
              strokeWidth={2}
            />
            <div className="flex flex-col gap-1">
              <p className="t-small font-semibold text-[var(--ink)]">
                GDPR-compliant data storage and SOC 2 security standards
              </p>
              <p className="t-caption text-[var(--ink-2)]">
                All data storage and backups remain exclusively in the European Union on SOC
                2-certified infrastructure. The awRAG application is built with SOC 2 security
                standards including audit logging, access controls, and encryption. Vector embeddings
                are computed by our own service in the EU; only language-model calls (query
                understanding, reranking, answer generation) go to an inference provider inside the
                EU.
              </p>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
