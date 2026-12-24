import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";
import { YouTubeEmbed } from "@/components/how-it-works/YouTubeEmbed";
import { ArrowRight, Play, Sparkles } from "lucide-react";

export const metadata: Metadata = {
  title: "See it used | awRAG.io",
  description:
    "Short videos and full tutorials: import a Zotero library, ask a question inside any AI tool, and get an answer drawn from your own documents.",
};

interface LocalVideo {
  src: string;
  poster: string;
  title: string;
  duration: string;
  description: string;
}

interface YouTubeVideo {
  videoId: string;
  title: string;
  duration: string;
  description: string;
}

// Derived from the produced files (ffprobe), keep in sync with public/media/see-it-used/.
const LOCAL_VIDEOS: LocalVideo[] = [
  {
    src: "/media/see-it-used/extension-showcase.mp4",
    poster: "/media/see-it-used/extension-showcase.webp",
    title: "A private alternative to Google Drive",
    duration: "1:12",
    description: "Why your papers belong in awRAG: your data stays yours, on EU-only servers.",
  },
  {
    src: "/media/see-it-used/browser-extension-in-action.mp4",
    poster: "/media/see-it-used/browser-extension-in-action.webp",
    title: "Your documents inside Gemini",
    duration: "1:48",
    description: "Ask a niche question and let the extension answer from your own documents, with sources.",
  },
  {
    src: "/media/see-it-used/zotero-import-with-extension.mp4",
    poster: "/media/see-it-used/zotero-import-with-extension.webp",
    title: "From Zotero library to cited answer",
    duration: "1:30",
    description: "Connect Zotero, open the extension on any page, get the answer from your papers.",
  },
];

const YOUTUBE_VIDEOS: YouTubeVideo[] = [
  {
    videoId: "agsTnigowcw",
    title: "Access your knowledge from any AI assistant",
    duration: "14:35",
    description: "Full walkthrough: stop re-uploading documents and reach your knowledge from any AI tool.",
  },
  {
    videoId: "rj1t2kE3PEM",
    title: "Use your entire Zotero library at any AI",
    duration: "2:54",
    description: "Import a whole reference library once, then query it from ChatGPT, Gemini, or Claude.",
  },
  {
    videoId: "2_Ov7jr8qv8",
    title: "Connect your research library to any AI tool",
    duration: "3:39",
    description: "RIS/BibTeX import from Zotero, Mendeley, Citavi, or EndNote in one ZIP.",
  },
];

function Meta({ title, duration, description }: { title: string; duration: string; description: string }) {
  return (
    <div className="space-y-2 px-1 pt-4">
      {/* Zwei Titelzeilen reservieren, damit Dauer und Beschreibung in einer Reihe auf gleicher Hoehe beginnen */}
      <div className="flex items-baseline justify-between gap-3 sm:min-h-[3rem] md:min-h-[3.5rem]">
        <h3 className="t-body-s font-semibold text-[var(--ink)]">{title}</h3>
        <span className="t-mono shrink-0">{duration}</span>
      </div>
      <p className="t-caption">{description}</p>
    </div>
  );
}

export default function Page() {
  return (
    <div className="min-h-screen bg-background">
      <Header />

      <section className="pb-10 pt-16 md:pt-20">
        <div className="mx-auto max-w-3xl space-y-5 px-6 text-center">
          <Badge variant="secondary">
            <Play className="mr-2 inline h-4 w-4" />
            See it used
          </Badge>
          <h1 className="t-h1">
            Real workflows,
            <br />
            not feature lists
          </h1>
          <p className="t-lead">
            Six videos: from a Zotero library to an answer inside the AI tool you already use.
            Short clips first, full tutorials below.
          </p>
        </div>
      </section>

      <section className="pb-16" aria-labelledby="short-demos">
        <div className="mx-auto max-w-6xl space-y-8 px-6">
          <div className="flex items-center gap-3">
            <h2 id="short-demos" className="t-h3">
              Short demos
            </h2>
            <div className="h-px flex-1 bg-[var(--card-hair)]" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 lg:grid-cols-3">
            {LOCAL_VIDEOS.map((video) => (
              <figure key={video.src} className="group">
                <div className="relative aspect-[9/16] overflow-hidden rounded-surface border border-[var(--card-edge)] bg-[var(--tile)] [box-shadow:var(--inner),var(--shadow-s)]">
                  <video
                    className="h-full w-full object-cover"
                    controls
                    playsInline
                    preload="metadata"
                    poster={video.poster}
                    aria-label={`${video.title}, ${video.duration} video`}
                  >
                    <source src={video.src} type="video/mp4" />
                    Your browser cannot play this video.
                  </video>
                </div>
                <figcaption>
                  <Meta title={video.title} duration={video.duration} description={video.description} />
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-20" aria-labelledby="full-tutorials">
        <div className="mx-auto max-w-6xl space-y-8 px-6">
          <div className="flex items-center gap-3">
            <h2 id="full-tutorials" className="t-h3">
              Full tutorials
            </h2>
            <div className="h-px flex-1 bg-[var(--card-hair)]" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 lg:grid-cols-3">
            {YOUTUBE_VIDEOS.map((video) => (
              <figure key={video.videoId}>
                <YouTubeEmbed
                  videoId={video.videoId}
                  title={`${video.title}, awRAG.io`}
                />
                <figcaption>
                  <Meta title={video.title} duration={video.duration} description={video.description} />
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-24">
        <div className="mx-auto max-w-3xl px-6">
          <div className="space-y-5 rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 text-center [box-shadow:var(--inner),var(--shadow-s)] md:p-8">
            <h2 className="t-h2">Try it with your own documents</h2>
            <p className="t-body">
              Upload a few PDFs, ask a question, and see the answer with sources in under a minute.
            </p>
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup">
                <Button size="lg">
                  Create Account
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/how-to-use">
                <Button size="lg" variant="secondary">
                  <Sparkles className="h-4 w-4" />
                  How It Works
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
