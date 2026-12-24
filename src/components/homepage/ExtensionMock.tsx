/*
 * Mockup 2 der Startseite (Spec v2 / 02.6): das Sidepanel der Browser-Extension
 * im Antwortzustand, als echtes Markup statt Screenshot.
 *
 * Nachbau der echten Extension-Oberflaeche: Kopfleiste mit Marke und vier
 * Symbolen, `Search Scope` mit Projektwahl und Checkbox, Eingabefeld mit Frage,
 * Knopfpaar, Zaehlerzeile, zwei Dokumentzeilen mit Snippet, `AI Answer` mit
 * einem Absatz und Quellenliste. Die feste Aktionsleiste ist mit v8 entfallen:
 * sie wiederholte Search/Generate/Copy ein zweites Mal und trug das Panel ueber
 * 654 px; das Marketing-Panel soll im Hochformat des Originals bleiben (0.75). `Query
 * Source` entfaellt bewusst (Entwurf v4): der einzige Block, der nur
 * Bedienlogik ohne Aussage fuer die Sektion zeigt.
 *
 * Kein Tilt, keine Perspektive, kein background-image; einziges Bild ist die
 * Marke (/media/RAGBox_Logo_v3.svg) im Kopf. Die Flaeche
 * steht gerade in einer Karte, beide Themes kommen aus demselben DOM, weil
 * jede Flaeche ein Token traegt (--card/--surface/--row, Text --ink*, Akzent
 * --signal*, Zitatmarke --signal-tint). Masse und Klassen stehen in
 * globals.css (.xm-*), weil dieses Repo seine Marketing-Flaechen dort stylt.
 *
 * Inhalte sind generisch: keine echten Dokumente, Konten oder Fachfragen.
 */

import {
  Check,
  ChevronRight,
  Copy,
  Download,
  FolderOpen,
  Maximize2,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Image from "next/image";

/* Acht Treffer, einundzwanzig Passagen: 9 + 7 der beiden gezeigten Zeilen,
   die uebrigen Passagen liegen in den sechs Dokumenten unter der Kante. Die
   Zahl in der Zaehlerzeile bleibt bei 21 — die Kuerzung betrifft nur das
   Sichtbare, nicht die Treffermenge. */
const DOCS: { title: string; chunks: number; text: string }[] = [
  {
    title: "Supplier contract",
    chunks: 9,
    text: "Renewal is automatic unless either party gives notice thirty days before the end of the term.",
  },
  {
    title: "Budget forecast",
    chunks: 7,
    text: "Planned spend per quarter, including the reserve for the hardware refresh.",
  },
];

const SOURCES: { cite: string; title: string; page: string }[] = [
  { cite: "[1-2]", title: "Supplier contract", page: "page 4" },
  { cite: "[2-4]", title: "Budget forecast", page: "page 11" },
];

export function ExtensionMock() {
  return (
    <div
      className="xm"
      data-mock="extension"
      role="img"
      aria-label="Sample of the awRAG side panel: header with four actions, search scope with project picker and the checkbox that keeps the AI on awRAG.io documents, the question in the field, the count of eight documents and twenty-one chunks, two document rows with snippets, an AI answer citing two passages with its sources list, ."
    >
      {/* Kopf: Marke links, vier Symbole rechts (leeren, kopieren, laden, schliessen) */}
      <div className="xm-head" data-xm="head">
        <span className="xm-brand">
          {/* Echte Marke statt des Buchstaben-Platzhalters: die Extension selbst
              zeigt Logo + Wortmarke (chrome-extension/src/sidepanel/SidePanel.tsx). */}
          <Image
            src="/media/RAGBox_Logo_v3.svg"
            alt=""
            width={20}
            height={16}
            unoptimized
            className="xm-logo"
          />
          <span className="xm-brandname">awRAG.io</span>
        </span>
        <span className="xm-icons" aria-hidden="true">
          <span className="xm-icon">
            <Trash2 className="xm-svg" strokeWidth={1.8} />
          </span>
          <span className="xm-icon">
            <Copy className="xm-svg" strokeWidth={1.8} />
          </span>
          <span className="xm-icon">
            <Download className="xm-svg" strokeWidth={1.8} />
          </span>
          <span className="xm-icon">
            <X className="xm-svg" strokeWidth={1.8} />
          </span>
        </span>
      </div>

      <div className="xm-body">
        {/* Suchraum: Projektwahl und die eine Checkbox */}
        <div className="xm-sec" data-xm="scope">
          <div className="xm-scoperow">
            <span className="xm-label">Search Scope</span>
            <span className="xm-pill">
              <FolderOpen className="xm-svg" strokeWidth={1.8} aria-hidden="true" />
              <span className="xm-pilltext">All Projects</span>
              <ChevronRight className="xm-svg" strokeWidth={1.8} aria-hidden="true" />
            </span>
          </div>

          <span className="xm-check">
            <span className="xm-box is-on">
              <Check className="xm-svg" strokeWidth={2.6} aria-hidden="true" />
            </span>
            <span className="xm-checktext">AI use awRAG.io docs only</span>
          </span>
        </div>

        {/* Frage plus Knopfpaar */}
        <div className="xm-sec xm-ask">
          <span className="xm-field">
            <span className="xm-fieldtext">What does the supplier contract say about renewal?</span>
          </span>

          <div className="xm-actions">
            <span className="xm-btn">
              <Search className="xm-svg" strokeWidth={1.8} aria-hidden="true" />
              Search
            </span>
            <span className="xm-btn is-primary">
              <Sparkles className="xm-svg" strokeWidth={1.8} aria-hidden="true" />
              Generate Answer
            </span>
          </div>
        </div>

        {/* Treffer und Antwort */}
        <div className="xm-results" data-xm="results">
          <div className="xm-count">
            <span className="xm-countlbl">
              <b>8</b> documents
            </span>
            <span className="xm-countlbl">
              <b>21</b> chunks
            </span>
            <span className="xm-link">
              <Copy className="xm-svg" strokeWidth={1.8} aria-hidden="true" />
              Copy Context
            </span>
            <span className="xm-link">
              <Maximize2 className="xm-svg" strokeWidth={1.8} aria-hidden="true" />
              Expand All
            </span>
          </div>

          <div className="xm-docs">
            {DOCS.map((doc) => (
              <div className="xm-doc" key={doc.title}>
                <span className="xm-box is-on" aria-hidden="true">
                  <Check className="xm-svg" strokeWidth={2.6} />
                </span>
                <span className="xm-docmain">
                  <span className="xm-dochead">
                    <span className="xm-docttl">{doc.title}</span>
                    <span className="xm-docchunks">{doc.chunks} chunks</span>
                  </span>
                  <span className="xm-doctext">{doc.text}</span>
                </span>
                <span className="xm-icon is-small" aria-hidden="true">
                  <Download className="xm-svg" strokeWidth={1.8} />
                </span>
              </div>
            ))}
          </div>

          <div className="xm-answer">
            <div className="xm-answerhead">
              <span className="xm-answerlbl">
                <Sparkles className="xm-svg" strokeWidth={1.8} aria-hidden="true" />
                AI Answer
              </span>
              <span className="xm-link">
                <Copy className="xm-svg" strokeWidth={1.8} aria-hidden="true" />
                Copy Answer
              </span>
            </div>

            <p className="xm-p">
              Both agreements renew for another twelve months unless one side gives notice thirty
              days before the term ends <span className="xm-cite">[1-2]</span>. The hardware reserve
              sits in the fourth quarter, so a renewal in March does not collide with the forecast{' '}
              <span className="xm-cite">[2-4]</span>.
            </p>

            <span className="xm-srcslbl">Sources</span>
            <ul className="xm-sources">
              {SOURCES.map((source) => (
                <li className="xm-source" key={source.cite}>
                  <span className="xm-cite">{source.cite}</span>
                  <span className="xm-sourcetext">
                    {source.title}, {source.page}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

    </div>
  );
}
