/*
 * Hero-Mockup der Startseite (Spec v2, Welle 4 / Mockup 1).
 * Nachbau der echten Library-Seite (AppShell + /app/library) als echtes Markup:
 * kein Screenshot, kein background-image, einziges Bild ist die Marke
 * (/media/RAGBox_Logo_v3.svg) im Kopf. Beide Themes kommen aus
 * demselben DOM, weil jede Flaeche ein Token traegt (--paper/--surface/--card,
 * Text --ink*, Akzent --signal*, Fortschritt --success).
 * Rollen entsprechen der App: Sidebar mit drei Nav-Gruppen, Statusleiste mit
 * vier Kennzahlen und Theme-Paar, Kopf Library/Projects, Suchzeile, Raster,
 * Kennzahlenzeile. Alle Masse stehen als cqw des Rahmens in globals.css
 * (.pm-*), damit die Mockup mit der Hero-Breite skaliert statt feste px zu
 * backen; die Untergrenzen dort halten den Text bei 390 px lesbar.
 * Zahlen sind Beispiel und in sich stimmig (sechs Karten summieren auf
 * 327 Dokumente / 336.1 MB), Namen generisch.
 */

import {
  Archive,
  BookOpen,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  FileText,
  Filter,
  FolderOpen,
  Key,
  LayoutDashboard,
  Moon,
  Search,
  Sun,
  Upload,
  User,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";

type NavEntry = { label: string; icon: LucideIcon; active?: boolean; count?: number };

const NAV_GROUPS: { label: string; items: NavEntry[] }[] = [
  {
    label: "Knowledge Hub",
    items: [
      { label: "My Library", icon: FolderOpen, active: true, count: 6 },
      { label: "Search Library", icon: Search },
      { label: "Upload", icon: Upload },
      { label: "Import From Zotero", icon: BookOpen },
      { label: "Import RIS/BibTeX Zip", icon: Archive },
    ],
  },
  {
    label: "Browser Extension",
    items: [
      { label: "Downloads", icon: Download },
      { label: "Setup Guide", icon: BookOpen },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Usage", icon: LayoutDashboard },
      { label: "API Keys", icon: Key },
      { label: "Profile", icon: User },
    ],
  },
];

const STATS: { value: string; label: string; icon: LucideIcon; ok?: boolean }[] = [
  { value: "6", label: "Total Projects", icon: FolderOpen },
  { value: "327", label: "Total Documents", icon: FileText },
  { value: "336.1 MB", label: "Storage Used", icon: Database },
  { value: "100%", label: "Processed", icon: CheckCircle2, ok: true },
];

const PROJECTS: {
  name: string;
  created: string;
  docs: number;
  size: string;
  text: string;
}[] = [
  {
    name: "Research papers",
    created: "Mar 12, 2026",
    docs: 128,
    size: "84.2 MB",
    text: "Peer-reviewed papers, preprints and theses for literature reviews.",
  },
  {
    name: "Energy systems",
    created: "Feb 03, 2026",
    docs: 64,
    size: "112.8 MB",
    text: "Plant data, datasheets and commissioning reports.",
  },
  {
    name: "Circular economy",
    created: "Jan 21, 2026",
    docs: 41,
    size: "36.4 MB",
    text: "Recycling studies, LCA reports and material flow data.",
  },
  {
    name: "Standards and norms",
    created: "Dec 09, 2025",
    docs: 38,
    size: "58.1 MB",
    text: "ISO, DIN and VDI standards including revisions.",
  },
  {
    name: "Lecture notes",
    created: "Nov 18, 2025",
    docs: 33,
    size: "24.7 MB",
    text: "Course scripts, exercises and exam collections.",
  },
  {
    name: "Case files",
    created: "Oct 30, 2025",
    docs: 23,
    size: "19.9 MB",
    text: "Project documentation and test protocols.",
  },
];

const FOOTER: { value: string; label: string; ok?: boolean }[] = [
  { value: "6", label: "Projects" },
  { value: "327", label: "Documents" },
  { value: "336.1 MB", label: "Total Size" },
  { value: "100%", label: "Processed", ok: true },
];

export function ProductMock() {
  return (
    <div
      className="pm"
      data-slot="hero-app"
      role="img"
      aria-label="Sample of the awRAG library screen: sidebar with three navigation groups, status bar with four metrics, search row and a grid of project cards."
    >
      <aside className="pm-rail">
        <div className="pm-brand">
          <Image
            src="/media/RAGBox_Logo_v3.svg"
            alt=""
            width={23}
            height={18}
            unoptimized
            className="pm-logo"
          />
          <span className="pm-brandname">awRAG.io</span>
          <span className="pm-brandtag">app</span>
        </div>

        <div className="pm-navgroups">
          {NAV_GROUPS.map((group) => (
            <div className="pm-navgroup" key={group.label}>
              <span className="pm-navlabel">{group.label}</span>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <span
                    key={item.label}
                    className={item.active ? "pm-navitem is-on" : "pm-navitem"}
                  >
                    <Icon className="pm-ico" strokeWidth={1.8} aria-hidden="true" />
                    <span className="pm-navtext">{item.label}</span>
                    {item.count !== undefined ? (
                      <span className="pm-chip">{item.count}</span>
                    ) : null}
                  </span>
                );
              })}
            </div>
          ))}
        </div>

        <span className="pm-account">
          <span className="pm-avatar" aria-hidden="true" />
          <span className="pm-navtext">Account</span>
        </span>
      </aside>

      <div className="pm-main">
        <div className="pm-top">
          <div className="pm-stats">
            {STATS.map((stat) => {
              const Icon = stat.icon;
              return (
                <span
                  key={stat.label}
                  className={stat.ok ? "pm-stat is-ok" : "pm-stat"}
                >
                  <span className="pm-statval">{stat.value}</span>
                  <span className="pm-statlbl">{stat.label}</span>
                  <Icon className="pm-ico" strokeWidth={1.8} aria-hidden="true" />
                </span>
              );
            })}
          </div>

          <span className="pm-theme" aria-hidden="true">
            <Sun className="pm-ico is-sun" strokeWidth={1.8} />
            <Moon className="pm-ico" strokeWidth={1.8} />
          </span>
        </div>

        <div className="pm-body">
          <p className="pm-page t-page">Library</p>

          <div className="pm-head">
            <p className="pm-h3 t-h3">Projects</p>
            <p className="pm-desc">
              Organize your documents into projects for better management
            </p>
          </div>

          <div className="pm-tools">
            <span className="pm-input">
              <Search className="pm-ico" strokeWidth={1.8} aria-hidden="true" />
              <span className="pm-ph">Search projects by name or description</span>
            </span>
            <span className="pm-filter">
              <Filter className="pm-ico" strokeWidth={1.8} aria-hidden="true" />
              Filter
            </span>
          </div>

          <div className="pm-grid">
            {PROJECTS.map((project) => (
              <div className="pm-card" key={project.name}>
                <div className="pm-cardhead">
                  <span className="pm-cardico">
                    <FolderOpen className="pm-ico" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="pm-cardttl">
                    <span className="pm-cardname t-h4">{project.name}</span>
                    <span className="pm-carddate">
                      <Calendar className="pm-ico" strokeWidth={1.8} aria-hidden="true" />
                      Created {project.created}
                    </span>
                  </span>
                </div>

                <p className="pm-carddesc">{project.text}</p>

                <div className="pm-cardmeta">
                  <span className="pm-docs">
                    <FileText className="pm-ico" strokeWidth={1.8} aria-hidden="true" />
                    {project.docs} docs
                  </span>
                  <span className="pm-size">{project.size}</span>
                  <span className="pm-badge">Active</span>
                </div>

                <div className="pm-progress">
                  <div className="pm-prow">
                    <span>Processing Status</span>
                    <span className="pm-pct">100%</span>
                  </div>
                  <span className="pm-track">
                    <span className="pm-fill" />
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="pm-foot">
            {FOOTER.map((item) => (
              <div key={item.label} className={item.ok ? "pm-footitem is-ok" : "pm-footitem"}>
                <span className="pm-footval">{item.value}</span>
                <span className="pm-footlbl">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
