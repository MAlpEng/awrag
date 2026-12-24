"use client";

import { useRef } from "react";
import { useHeroScrub } from "./useHeroScrub";

/**
 * Der Hero-Film der Startseite: eine gerenderte Komposition statt des
 * Markup-Mockups (siehe `docs/media/hero-film.md` in product-video-studio).
 *
 * Rolle im Layout: reines Bild. Die Stage-/Tilt-Mechanik (.product-stage,
 * .product-tilt, .product-frame) bleibt unveraendert — der Film sitzt im
 * Medienbereich und traegt keinen eigenen Rahmen.
 *
 * Warum <video> und kein Autoplay-Loop: der Film wird gescrubbt (siehe
 * useHeroScrub). Auf Telefon und bei prefers-reduced-motion bleibt das Poster
 * stehen und es wird kein Videobyte geladen — `preload="none"`, die Quelle
 * setzt der Hook erst, wenn Scrub moeglich ist.
 */
export function HeroFilm() {
  const videoRef = useRef<HTMLVideoElement>(null);
  useHeroScrub(videoRef);

  return (
    <div className="hero-film" data-hero-film>
      <video
        ref={videoRef}
        className="hero-film-video"
        poster="/media/hero/awrag-hero-poster.webp"
        data-src="/media/hero/awrag-hero-scrub.mp4"
        muted
        playsInline
        preload="none"
        disablePictureInPicture
        aria-hidden="true"
        tabIndex={-1}
      />
    </div>
  );
}
