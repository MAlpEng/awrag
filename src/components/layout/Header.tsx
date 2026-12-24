"use client";

import * as React from "react";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { UserMenu } from "@/components/layout/UserMenu";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import {
  User,
  HelpCircle,
  Menu,
  X,
  ChevronDown
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useInfoToast } from "@/hooks/useToast";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { User as SupabaseUser } from "@supabase/supabase-js";

interface HeaderProps {
  // Simplified header with no sidebar toggle
}

/*
 * Akzent-Budget (Vertrag 2.5): genau ein gefuellter CTA je Viewport.
 * Auf Routen, deren erster Viewport bereits einen gefuellten CTA traegt,
 * tritt der Header-Button zurueck auf secondary; sonst ist er der Primaer-CTA.
 * Gemessen 20.12.2026: nur "/" hat einen Hero-CTA (Create Account).
 */
const ROUTES_WITH_PRIMARY_HERO_CTA = new Set<string>(["/", "/self-host"]);

/*
 * Sammelpunkt der Startseiten-Anker (Karte t_e8adf55c). Reihenfolge = Seitenfolge;
 * zwei Gruppen, damit "Our Mission" nicht als Produkt-Feature gelesen wird.
 * Jeder Eintrag bleibt zusaetzlich im Drawer und im Footer verlinkt.
 */
const PRODUCT_MENU: Array<{ href: string; label: string; group: string }> = [
  { href: "/#extension", label: "Extension", group: "Product" },
  { href: "/#knowledge-storage", label: "Knowledge storage", group: "Product" },
  { href: "/#technology", label: "Technology", group: "Product" },
  { href: "/#our-mission", label: "Our Mission", group: "Company" },
];


export function Header({}: HeaderProps) {
  const infoToast = useInfoToast();
  const router = useRouter();
  const pathname = usePathname();
  const headerCtaVariant = ROUTES_WITH_PRIMARY_HERO_CTA.has(pathname)
    ? "secondary"
    : "default";
  const [searchQuery, setSearchQuery] = useState("");
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // Scrollzustand der schwebenden Pille: ab 8 px bekommt sie Abhebung,
  // dichtere Flaeche und tieferen Schatten. Nur transform/Farbe, kein Layout.
  const [scrolled, setScrolled] = useState(false);
  // Produkt-Menue (Karte t_e8adf55c): die vier Textanker der Startseite stehen
  // ab lg in einem Sammelpunkt statt als vier Pille-Eintraege. Die Sektionen
  // bleiben einzeln erreichbar (Menue, Drawer, Footer).
  const [productOpen, setProductOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Produkt-Menue schliessen: Escape und Klick ausserhalb. Der Hover-Pfad steht
  // am Wrapper (onMouseEnter/onMouseLeave), Tastatur und Touch brauchen das hier.
  useEffect(() => {
    if (!productOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProductOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target && !target.closest("[data-product-menu]")) setProductOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [productOpen]);

  // Get user session on component mount
  useEffect(() => {
    const supabase = createClient();

    // Get initial session
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);
    };

    getUser();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, []);


  // Get user display name with priority: first_name + last_name > full_name > email prefix
  const getUserDisplayName = () => {
    if (!user) return "User";

    // Try first_name + last_name
    const firstName = user.user_metadata?.first_name;
    const lastName = user.user_metadata?.last_name;
    if (firstName && lastName) return `${firstName} ${lastName}`;
    if (firstName) return firstName;

    // Try full_name (OAuth providers)
    if (user.user_metadata?.full_name) return user.user_metadata.full_name;

    // Fallback to email prefix
    if (user.email) return user.email.split("@")[0];

    return "User";
  };

  const scrollToSection = (sectionId: string) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith('/#')) {
      e.preventDefault();
      const sectionId = href.substring(2);
      if (window.location.pathname === '/') {
        scrollToSection(sectionId);
      } else {
        router.push('/');
        setTimeout(() => scrollToSection(sectionId), 100);
      }
    }
  };
  return (
    <>
      {/* Mobile Menu Overlay */}
      {mobileMenuOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-[var(--overlay)] z-[55] md:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          />

          {/* Mobile Menu Panel — Drawer-Vertrag: --drawer-solid, --edge-2, --r-xl, --shadow-xl.
              z-60: der Drawer liegt ueber der schwebenden Pille (z-50), sonst deckt die Pille
              seinen Kopf samt eigenem Schliessen-Button zu. */}
          <div className="fixed right-0 top-0 h-full w-[280px] bg-[var(--drawer-solid)] z-[60] md:hidden flex flex-col border-l border-[var(--edge-2)] rounded-l-sheet [box-shadow:var(--shadow-xl)] animate-in slide-in-from-right [animation-duration:var(--dur-3)] [animation-timing-function:var(--ease)]">
            {/* Close Button */}
            <div className="flex items-center justify-end p-4 border-b border-[var(--edge)]">
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-control text-[var(--ink-2)] transition-colors hover:bg-[var(--row)] hover:text-[var(--ink)]"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Navigation Links */}
            <nav className="flex-1 overflow-y-auto p-4">
              {user ? (
                /* Logged-in user navigation */
                <div className="flex flex-col gap-2">
                  <Link href="/" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Home
                    </Button>
                  </Link>
                  <Link href="/#our-mission" onClick={(e) => { handleNavClick(e, '/#our-mission'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Our Mission
                    </Button>
                  </Link>
                  <Link href="/#knowledge-storage" onClick={(e) => { handleNavClick(e, '/#knowledge-storage'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Knowledge Storage
                    </Button>
                  </Link>
                  <Link href="/#extension" onClick={(e) => { handleNavClick(e, '/#extension'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Extension
                    </Button>
                  </Link>
                  {/* Karte #787: im Drawer ist immer Platz; die Desktop-Pille ist
                      gemessen voll (9 px Reserve, "Agents" kostet 66 px). */}
                  <Link href="/connect" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Connect your agent
                    </Button>
                  </Link>
                  <Link href="/#technology" onClick={(e) => { handleNavClick(e, '/#technology'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Technology
                    </Button>
                  </Link>
                  <Link href="/self-host" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Open source
                    </Button>
                  </Link>
                  <Link href="/see-it-used" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      See it used
                    </Button>
                  </Link>
                  <Link href="/blog" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Blog
                    </Button>
                  </Link>
                  <Link href="/#pricing" onClick={(e) => { handleNavClick(e, '/#pricing'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Pricing
                    </Button>
                  </Link>

                  <div className="border-t border-[var(--edge)] my-4" />

                  {/* Theme — eigene Zeile im Drawer, gleiches aria-label wie in der Kopfleiste */}
                  <div className="flex items-center justify-between px-3 py-1">
                    <span className="t-body-s text-[var(--ink-2)]">Theme</span>
                    <ThemeToggle />
                  </div>

                  {/* User Info */}
                  <div className="px-3 py-2">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="h-8 w-8 rounded-control border border-[var(--edge)] bg-[var(--tile)] text-[var(--ink-2)] flex items-center justify-center">
                        <User className="h-4 w-4" />
                      </div>
                      <div className="flex flex-col">
                        <span className="t-body-s leading-[22px] font-medium text-[var(--ink)]">
                          {getUserDisplayName()}
                        </span>
                        <span className="t-caption leading-[20px] text-[var(--ink-3)]">
                          {user.email}
                        </span>
                      </div>
                    </div>
                  </div>

                  <LogoutButton variant="ghost" size="default" className="w-full justify-start" />
                </div>
              ) : (
                /* Non-logged-in user navigation */
                <div className="flex flex-col gap-2">
                  <Link href="/" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Home
                    </Button>
                  </Link>
                  <Link href="/#our-mission" onClick={(e) => { handleNavClick(e, '/#our-mission'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Our Mission
                    </Button>
                  </Link>
                  <Link href="/#knowledge-storage" onClick={(e) => { handleNavClick(e, '/#knowledge-storage'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Knowledge Storage
                    </Button>
                  </Link>
                  <Link href="/#extension" onClick={(e) => { handleNavClick(e, '/#extension'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Extension
                    </Button>
                  </Link>
                  {/* Karte #787: im Drawer ist immer Platz; die Desktop-Pille ist
                      gemessen voll (9 px Reserve, "Agents" kostet 66 px). */}
                  <Link href="/connect" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Connect your agent
                    </Button>
                  </Link>
                  <Link href="/#technology" onClick={(e) => { handleNavClick(e, '/#technology'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Technology
                    </Button>
                  </Link>
                  <Link href="/self-host" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Open source
                    </Button>
                  </Link>
                  <Link href="/see-it-used" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      See it used
                    </Button>
                  </Link>
                  <Link href="/blog" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Blog
                    </Button>
                  </Link>
                  <Link href="/#pricing" onClick={(e) => { handleNavClick(e, '/#pricing'); setMobileMenuOpen(false); }}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Pricing
                    </Button>
                  </Link>

                  <div className="border-t border-[var(--edge)] my-4" />

                  {/* Theme — eigene Zeile im Drawer, gleiches aria-label wie in der Kopfleiste */}
                  <div className="flex items-center justify-between px-3 py-1">
                    <span className="t-body-s text-[var(--ink-2)]">Theme</span>
                    <ThemeToggle />
                  </div>

                  {/* Sign in/Sign up buttons */}
                  <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="ghost" size="default" className="w-full justify-start">
                      Sign in
                    </Button>
                  </Link>
                  {/* Drawer ist eine eigene Overlay-Flaeche: hier bleibt Sign up der Primaer-CTA */}
                  <Link href="/signup" onClick={() => setMobileMenuOpen(false)}>
                    <Button size="default" className="w-full">
                      Sign up
                    </Button>
                  </Link>
                </div>
              )}
            </nav>
          </div>
        </>
      )}

      {/* Platzhalter haelt die Hoehe der schwebenden Pille im Flow, damit keine
          Seite Inhalt unter die Pille schiebt (Wert = --nav-top + --nav-h + 8). */}
      <div aria-hidden="true" className="nav-offset" />

      <header className={cn("nav-shell", scrolled && "is-scrolled")}>
        <div className="nav-pill">
        {/* Logo - Left Side */}
        <Link href="/" className="flex items-center gap-3 cursor-pointer">
          <div className="w-[3vw] h-[3vw] min-w-8 min-h-8 max-w-12 max-h-12 relative flex items-center justify-center">
            <Image
              src="/media/RAGBox_Logo_v3.svg"
              alt="awRAG.io Logo"
              fill
              className="object-contain"
              sizes="(max-width: 768px) 2rem, 3rem"
            />
          </div>
          <div className="flex items-center">
            <span className="t-h3 font-bold text-[var(--ink)] leading-none font-brand tracking-[0.14em]">awRAG.io</span>
          </div>
        </Link>

        {/* Navigation & Actions - Right Side */}
        <div className="flex items-center gap-2">
          {/* Navigation Links */}
          <nav className="hidden md:flex items-center gap-0">
              <Link href="/">
                <Button variant="ghost" size="default" className="whitespace-nowrap px-2">Home</Button>
              </Link>

              {/* Sammelpunkt statt vier Einzelanker (Karte t_e8adf55c). Die
                  Pille ist gemessen voll (9 px Reserve bei xl); "Connect your
                  agent" braucht ~130 px, die vier Anker zusammen ~330 px.
                  Deshalb: ein Eintrag mit Menue, alle Ziele bleiben darin
                  einzeln erreichbar (zusaetzlich Drawer + Footer). */}
              <div
                data-product-menu
                className="relative hidden lg:block"
                onMouseEnter={() => setProductOpen(true)}
                onMouseLeave={() => setProductOpen(false)}
              >
                <Button
                  variant="ghost"
                  size="default"
                  className="whitespace-nowrap px-2"
                  aria-haspopup="menu"
                  aria-expanded={productOpen}
                  aria-controls="product-menu-panel"
                  onClick={() => setProductOpen((open) => !open)}
                >
                  Product
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "h-4 w-4 transition-transform [transition-duration:var(--dur-1)]",
                      productOpen && "rotate-180"
                    )}
                  />
                </Button>

                {productOpen && (
                  /* pt-2 statt Abstand: der Zwischenraum gehoert zum Menue,
                     sonst schliesst der Hover beim Weg vom Trigger zum Panel. */
                  <div className="absolute left-0 top-full z-[70] pt-2">
                    <div
                      id="product-menu-panel"
                      role="menu"
                      className="w-[252px] rounded-surface border border-[var(--edge-2)] bg-[var(--drawer-solid)] p-2 [box-shadow:var(--shadow-xl)]"
                    >
                      {["Product", "Company"].map((group) => (
                        <div key={group} className="mb-1 last:mb-0">
                          <p className="t-label px-3 pb-1 pt-2 text-[var(--ink-3)]">{group}</p>
                          {PRODUCT_MENU.filter((item) => item.group === group).map((item) => (
                            <Link
                              key={item.href}
                              href={item.href}
                              role="menuitem"
                              className="flex w-full items-center rounded-control px-3 py-2 t-body-s text-[var(--ink-2)] transition-colors [transition-duration:var(--dur-1)] hover:bg-[var(--row)] hover:text-[var(--ink)]"
                              onClick={(e) => {
                                handleNavClick(e, item.href);
                                setProductOpen(false);
                              }}
                            >
                              {item.label}
                            </Link>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <Link href="/#pricing" onClick={(e) => handleNavClick(e, '/#pricing')}>
                <Button variant="ghost" size="default" className="whitespace-nowrap px-2">Pricing</Button>
              </Link>
              {/* Der Agenten-Anschluss gehoert in die Pille, nicht nur in den
                  Drawer: /connect ist die zweite Produktflaeche neben der App.
                  Ghost statt gefuellt — der gefuellte Fleck bleibt "Sign up". */}
              <Link href="/connect" className="hidden lg:flex">
                <Button variant="ghost" size="default" className="whitespace-nowrap px-2">Connect your agent</Button>
              </Link>
              {/* "Open source" ersetzt "Technology" in der Desktop-Pille: die
                  Lizenz ist jetzt die Position, das Technologie-Kapitel steht
                  im Product-Menue, im Drawer und im Footer. */}
              <Link href="/self-host" className="hidden xl:flex">
                <Button variant="ghost" size="default" className="whitespace-nowrap px-2">Open source</Button>
              </Link>
              <Link href="/see-it-used">
                <Button variant="ghost" size="default" className="whitespace-nowrap px-2">See it used</Button>
              </Link>
              <Link href="/blog" className="hidden xl:flex">
                <Button variant="ghost" size="default" className="whitespace-nowrap px-2">Blog</Button>
              </Link>
            </nav>

          {/* Mobile Hamburger Menu Button - Morphs to X when open */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden flex items-center justify-center p-2 rounded-control text-[var(--ink-2)] transition-colors hover:bg-[var(--row)] hover:text-[var(--ink)]"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          >
            {mobileMenuOpen ? (
              <X className="h-6 w-6 transition-transform" />
            ) : (
              <Menu className="h-6 w-6 transition-transform" />
            )}
          </button>

          {/* Theme toggle — Desktop; mobil steht er als eigene Zeile im Drawer */}
          <div className="hidden md:flex items-center">
            <ThemeToggle />
          </div>

          {/* User Actions */}
          <div className="flex items-center gap-2">
          {loading ? (
            /* Loading state */
            <div className="h-8 w-8 rounded-control border border-[var(--edge)] bg-[var(--row)] animate-pulse" />
          ) : (
            <>
              {/* Help - always visible */}
              <Link href="/support">
                <Button
                  variant="ghost"
                  size="icon"
                >
                  <HelpCircle className="h-5 w-5" />
                  <span className="sr-only">Help</span>
                </Button>
              </Link>

              {user ? (
                /* Authenticated user */
                <div className="ml-2">
                  <UserMenu
                    userName={getUserDisplayName()}
                    userEmail={user.email || ""}
                  />
                </div>
              ) : (
                /* Not authenticated - show login/signup buttons (hidden on mobile, in hamburger menu) */
                <div className="hidden md:flex items-center gap-1">
                  <Link href="/login">
                    <Button variant="ghost" size="sm" className="whitespace-nowrap">
                      Sign in
                    </Button>
                  </Link>
                  <Link href="/signup">
                    <Button variant={headerCtaVariant} size="sm" className="whitespace-nowrap">
                      Sign up
                    </Button>
                  </Link>
                </div>
              )}
            </>
          )}
          </div>
        </div>
      </div>
    </header>
    </>
  );
}