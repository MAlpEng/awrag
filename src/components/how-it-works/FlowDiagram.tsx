import { Card } from "@/components/ui/card";
import { Upload, BookOpen, PuzzleIcon, Search, Code2, ShieldCheck } from "lucide-react";

/* Verbindungslinie zwischen zwei Ebenen: neutral, kein Farbcode pro Feature (2.5) */
function Connector({ height = "h-12" }: { height?: string }) {
  return (
    <div className="flex justify-center">
      <div className={`w-px ${height} bg-[var(--row-edge)]`} />
    </div>
  );
}

const accessMethods = [
  { icon: PuzzleIcon, label: "Browser Extension", description: "Access from Claude, ChatGPT, Gemini, etc.", featured: true },
  { icon: Search, label: "App Search Tab", description: "Search your library directly in the app", featured: false },
  { icon: Code2, label: "REST API", description: "Programmatic access via REST API", featured: false },
  { icon: ShieldCheck, label: "OAuth 2.0", description: "Secure third-party app integrations", featured: false },
];

export function FlowDiagram() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 py-8">
      {/* Ebene 1 */}
      <Card className="space-y-2 p-6 text-center">
        <h3 className="t-h3">How to use awRAG.io</h3>
        <p className="t-caption">Main landing page</p>
      </Card>

      <Connector />

      {/* Ebene 2: zwei Kategorien — unter md gestapelt, sonst braucht die
          schmale Spalte mehr Platz als der Viewport hat (2 px Overflow bei 390). */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_2fr]">
        <a href="#import-section" className="group block min-w-0">
          <Card className="p-6 text-center transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
            <div className="t-h4 mb-1">1. Import knowledge</div>
            <div className="t-caption">Getting data in</div>
          </Card>
        </a>

        <a href="#access-section" className="group block min-w-0">
          <Card className="p-6 text-center transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
            <div className="t-h4 mb-1">2. Access your knowledge</div>
            <div className="t-caption">Querying your data</div>
          </Card>
        </a>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_2fr]">
        <Connector />
        <Connector />
      </div>

      {/* Ebene 3: Methoden */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_2fr]">
        {/* Import */}
        <div className="grid min-w-0 grid-cols-2 gap-4">
          <a href="#import-section" className="block">
            <Card className="h-full p-6 transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
              <div className="flex flex-col items-center space-y-3 text-center">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                  <Upload className="h-5 w-5 text-[var(--ink-2)]" />
                </div>
                <div>
                  <div className="t-body-s font-semibold text-[var(--ink)]">Manual upload</div>
                  <div className="t-caption">exists</div>
                </div>
              </div>
            </Card>
          </a>

          {/* Empfohlen: Kontur + Halo, nicht ganze Flaeche */}
          <a href="#import-section" className="block">
            <Card className="h-full border-[var(--accent-line)] p-6 [box-shadow:var(--inner),var(--shadow-s),0_0_0_3px_var(--accent-soft)]">
              <div className="flex flex-col items-center space-y-3 text-center">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                  <BookOpen className="h-5 w-5 text-[var(--ink-2)]" />
                </div>
                <div>
                  <div className="t-body-s font-semibold text-[var(--ink)]">
                    Import from Zotero, Mendeley, Citavi, EndNote
                  </div>
                </div>
              </div>
            </Card>
          </a>
        </div>

        {/* Access */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {accessMethods.map((method) => {
            const Icon = method.icon;
            return (
              <a key={method.label} href="#access-section" className="block min-w-0">
                <Card
                  className={`h-full p-6 transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)] ${
                    method.featured ? "border-[var(--accent-line)] [box-shadow:var(--inner),var(--shadow-s),0_0_0_3px_var(--accent-soft)]" : ""
                  }`}
                >
                  <div className="flex flex-col items-center space-y-3 text-center">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                      <Icon className="h-5 w-5 text-[var(--ink-2)]" />
                    </div>
                    <div className="t-body-s font-semibold text-[var(--ink)]">{method.label}</div>
                  </div>
                </Card>
              </a>
            );
          })}
        </div>
      </div>

      {/* Beschreibungen */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_2fr]">
        <div className="grid grid-cols-2 gap-4">
          <div />
          <Card className="p-4">
            <p className="t-caption text-center">
              Import literature collections from reference managers
            </p>
          </Card>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {accessMethods.map((method) => (
            <Card key={method.label} className="p-4">
              <p className="t-caption text-center">{method.description}</p>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
