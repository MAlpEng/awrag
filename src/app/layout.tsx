import type { Metadata } from "next";
import { Inter, Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { ToastProvider } from "@/hooks/useToast";
import { Toaster } from "@/components/ui/toaster";
import { AuthWrapper } from "@/components/auth/AuthWrapper";
import AuthFragmentBridge from "@/components/auth/AuthFragmentBridge";
import { DragDropPrevention } from "@/components/layout/DragDropPrevention";
import { DocumentStatusListener } from "@/components/layout/DocumentStatusListener";
import { JsonLd } from "@/components/seo/JsonLd";

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": ORG_ID,
  name: "awRAG.io",
  url: SITE_URL,
  logo: `${SITE_URL}/media/RAGBox_Logo_v3.svg`,
  email: "contact@awrag.io",
  sameAs: [
    "https://www.linkedin.com/company/awrag-io/",
    "https://www.youtube.com/@awRAG-io",
    "https://chromewebstore.google.com/details/awragio/jgeklloljcfdjacnfnegddjkdmhiogoo",
    "https://addons.mozilla.org/en-US/firefox/addon/awrag-io/",
  ],
};

const websiteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "awRAG.io",
  url: SITE_URL,
  publisher: { "@id": ORG_ID },
};

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter"
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope"
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains"
});

/* Theme: localStorage 'awrag-theme' gewinnt immer. Ohne gespeicherte Wahl
   starten Marketing-Routen hell (Papier ist die Markenflaeche, Vertrag 2.8),
   nur die App-/Auth-Routen folgen der Systempraeferenz. Steht im <head>,
   laeuft also vor dem ersten Paint — kein Flash. */
const themeScript = `(function(){try{var s=localStorage.getItem('awrag-theme');var a=/^\\/(app|login|signup|oauth|auth|forgot-password)(\\/|$)/.test(location.pathname);var d=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var t=s||(a?d:'light');document.documentElement.classList.toggle('dark',t==='dark');}catch(e){}})();`;

export const metadata: Metadata = {
  title: "awRAG | Open-source knowledge engine for your documents",
  description: "An open-source, self-hostable knowledge and search engine. Upload your documents once, get cited answers in any AI tool. Run it on your own hardware under AGPL-3.0, or let us run it in the EU.",
  keywords: ["RAG", "AI", "open source", "self-hosted", "AGPL-3.0", "document search", "knowledge engine", "AI search", "cited answers", "data privacy", "EU data sovereignty", "semantic search", "browser extension", "knowledge library"],
  authors: [{ name: "awRAG Team" }],
  creator: "awRAG",
  publisher: "awRAG",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  openGraph: {
    title: "awRAG | Open-source knowledge engine for your documents",
    description: "Open-source, self-hostable knowledge search for your own documents. Cited answers in any AI tool, on your hardware or in the EU.", url: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    siteName: "awRAG",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "awRAG - open-source knowledge and search engine",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "awRAG | Open-source knowledge engine for your documents",
    description: "Open-source, self-hostable knowledge search for your own documents. Cited answers in any AI tool, on your hardware or in the EU.", images: ["/og-image.jpg"],
    creator: "@awrag",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={cn(inter.variable, manrope.variable, jetbrainsMono.variable)}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="icon" href="/favicon.png" type="image/png" />
        <link rel="icon" href="/media/RAGBox_Logo_v3_white.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/favicon.png" />
        <link rel="manifest" href="/manifest.json" />
        <JsonLd data={organizationLd} />
        <JsonLd data={websiteLd} />
      </head>
      <body className={cn(
        "min-h-screen bg-background font-sans antialiased",
        inter.variable
      )}>
        <DragDropPrevention />
        <AuthFragmentBridge />
        <ToastProvider>
          <AuthWrapper>
            <div id="root">
              {children}
            </div>
          </AuthWrapper>
          <Toaster />
          <DocumentStatusListener />
        </ToastProvider>
      </body>
    </html>
  );
}