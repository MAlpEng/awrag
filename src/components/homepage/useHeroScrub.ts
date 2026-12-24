"use client";

import { useEffect, type RefObject } from "react";

/**
 * Scroll-getriebene Hero-Sequenz fuer den awRAG-Film.
 *
 * Drei Phasen, identisch zur Mechanik der Laiers-Startseite:
 *
 * 1) Tilt    — scrollY 0 … 0.2 * vh: der Rahmen kippt von 26deg auf 0deg
 *              (`LandingTilt` in landing-scroll.ts). Der Film steht still.
 * 2) Scrub   — ab dem Kipp-Ende wird die Geste abgefangen: die Seite bleibt
 *              stehen, das Scroll-Delta laeuft in die Zeitachse des Films.
 *              Rate haengt am Delta (schnelle Geste = schnellerer Vorspul),
 *              nicht an der Scroll-Position.
 * 3) Release — ist der letzte Frame erreicht, faengt niemand mehr ab; die
 *              Seite laeuft normal weiter. Weil die Seite in Phase 2 nie bewegt
 *              wurde, gibt es keine aufgestaute Scroll-Strecke zum Nachholen.
 *
 * Warum eigenes rAF und kein natives `scroll`-Mapping: verlangt ist, dass die
 * Seite steht und die Geste die Zeit treibt (Scroll-Jacking). Ein Mapping von
 * Scroll-Position auf Zeit laesst die Seite mitlaufen und der Film waere nach
 * einer Viewport-Hoehe durch.
 *
 * Der geschriebene Wert ist nie die Geste selbst, sondern ein Ziel; ein rAF-Loop
 * laeuft mit fester Rate darauf zu (Lerp), damit ungleichmaessige Wheel-Events
 * nicht als Ruckeln ankommen. Deadband verhindert Seeks, die weniger zeigen als
 * sie kosten; waehrend ein Seek laeuft, startet kein zweiter.
 *
 * Datensparsam: das Video bekommt seine Quelle erst, wenn Scrub moeglich ist
 * (>= 861 px breit, keine reduzierte Bewegung). Auf Telefon und bei
 * prefers-reduced-motion bleibt das Poster stehen, es wird kein Videobyte geladen.
 */

/** Basis-Rate: Sekunde Film pro Pixel Geste. 41,4-s-Film => ~3760 px Scroll.
 *  Traeger laufen: 0.022 -> 0.011, damit eine Geste deutlich weniger Film
 *  vorwaerts schiebt und die Szenen-Wische nicht mehr durchrauschen. */
const SECONDS_PER_PX = 0.011;
/** Impuls-Aufschlag: ein grosser Wheel-Notch spult mehr als viele kleine. */
const IMPULSE_REF_PX = 300;
const IMPULSE_MAX_GAIN = 0.6;
/** Anteil des Wegs zum Ziel pro Frame. */
const LERP = 0.18;
/** Unter diesem Abstand (s) lohnt kein Seek. */
const DEADBAND = 0.008;
/** Ab hier gilt der Film als am Ende. */
const END_EPS = 0.05;
/** Band unterhalb des Lock-Punkts, in dem Aufwaerts-Scrollen zurueckspult. */
const RELEASE_SLACK_PX = 64;
/** Ein Seek, der so lange haengt, gilt als verloren (iOS). */
const SEEK_STUCK_MS = 700;
/** Kipp-Ende aus landing-scroll.ts: --tilt ist bei 0.2 * vh auf 0deg. */
const TILT_PORTION = 0.2;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

const gestureSeconds = (deltaPx: number) => {
  const gain = 1 + Math.min(Math.abs(deltaPx) / IMPULSE_REF_PX, IMPULSE_MAX_GAIN);
  return deltaPx * SECONDS_PER_PX * gain;
};

const keyStep = (event: KeyboardEvent): number => {
  switch (event.key) {
    case "ArrowDown":
      return 0.12;
    case "PageDown":
      return 0.9;
    case "ArrowUp":
      return -0.12;
    case "PageUp":
      return -0.9;
    case " ":
      return event.shiftKey ? -0.9 : 0.9;
    default:
      return 0;
  }
};

const keyScrollPx = (event: KeyboardEvent) =>
  event.key.startsWith("Arrow") ? 40 : window.innerHeight * 0.875;

export const useHeroScrub = (videoRef: RefObject<HTMLVideoElement | null>) => {
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const wide = window.matchMedia("(min-width: 861px)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    let target = 0;
    let lastWrite = 0;
    let raf = 0;
    let attached = false;
    let seeking = false;
    let seekAt = 0;
    let seekStalls = 0;
    let primed = false;
    let lastPhase = "";
    let srcLoaded = false;

    const source = video.dataset.src ?? "";

    const lockPx = () => window.innerHeight * TILT_PORTION;
    const duration = () =>
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 41.4;
    const canScrub = () => wide.matches && !reduce.matches && video.readyState >= 1;
    const inZone = (y: number) => y >= lockPx() - 1 && y <= lockPx() + RELEASE_SLACK_PX;

    const stop = () => {
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const publish = () => {
      const total = duration();
      let phase = "tilt";
      if (reduce.matches) phase = "reduced";
      else if (!wide.matches) phase = "narrow";
      else if (video.currentTime >= total - END_EPS) phase = "released";
      else if (video.currentTime > 0.02 || window.scrollY >= lockPx()) phase = "scrub";
      if (phase !== lastPhase) {
        lastPhase = phase;
        video.dataset.heroPhase = phase;
      }
    };

    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(tick);
    };

    const tick = () => {
      raf = 0;
      if (!canScrub()) return;
      const total = duration();
      target = clamp(target, 0, total);
      const current = video.currentTime;
      const gap = target - current;

      if (seeking && performance.now() - seekAt > SEEK_STUCK_MS) {
        seeking = false;
        if (++seekStalls > 2) {
          publish();
          return;
        }
      }

      if (!seeking && Math.abs(gap) >= DEADBAND) {
        seeking = true;
        seekAt = performance.now();
        lastWrite = current + gap * LERP;
        video.currentTime = lastWrite;
      }

      if (Math.abs(target - video.currentTime) >= DEADBAND) schedule();
      publish();
    };

    const nudge = (seconds: number) => {
      target = clamp(target + seconds, 0, duration());
      schedule();
    };

    /** Die Seite auf den Lock-Punkt stellen, damit der Stand im Abschnitt eindeutig ist. */
    const lock = () => {
      const y = lockPx();
      if (Math.abs(window.scrollY - y) > 0.5) {
        window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
      }
    };

    /** iOS malt ein mute Video erst nach einmal play(); ohne das bleibt der Frame leer. */
    const prime = () => {
      if (primed || !canScrub() || video.currentTime > 0.05) return;
      primed = true;
      const started = video.play();
      if (started && typeof started.then === "function") {
        started
          .then(() => {
            video.pause();
            video.currentTime = 0;
            target = 0;
          })
          .catch(() => {});
      } else {
        video.pause();
      }
    };

    const wheelPx = (event: WheelEvent) => {
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
      return event.deltaY * unit;
    };

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || !canScrub()) return;
      const delta = wheelPx(event);
      if (!delta) return;

      const total = duration();
      const y = window.scrollY;
      const anchor = lockPx();

      if (delta > 0) {
        if (target >= total - END_EPS) return; // fertig, Seite laeuft weiter
        if (y >= anchor + RELEASE_SLACK_PX) return; // unterhalb des Filmblicks: nativ
        if (y + delta < anchor) return; // Tilt laeuft noch: nativ
        event.preventDefault();
        lock();
        const carry = Math.max(0, y + delta - anchor);
        nudge(gestureSeconds(carry));
        return;
      }

      if (target <= 0.02) return; // erster Frame: nativ zurueck in den Tilt
      if (y < anchor - 1) return; // schon im Tilt: nativ
      const toLock = y - anchor;
      if (Math.abs(delta) <= toLock) return; // Geste endet vor dem Lock: nativ
      event.preventDefault();
      lock();
      nudge(-gestureSeconds(Math.abs(delta) - toLock));
    };

    let touchY = 0;
    let touchDrives = false;

    const onTouchStart = (event: TouchEvent) => {
      touchDrives = false;
      if (!event.touches.length) return;
      touchY = event.touches[0].clientY;
      if (!canScrub()) return;
      touchDrives = inZone(window.scrollY);
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!touchDrives || !event.touches.length) return;
      const y = event.touches[0].clientY;
      const delta = touchY - y;
      touchY = y;
      if (!delta) return;
      const total = duration();
      if (delta > 0 && target >= total - END_EPS) {
        touchDrives = false;
        return;
      }
      if (delta < 0 && target <= 0.02) {
        touchDrives = false;
        return;
      }
      event.preventDefault();
      lock();
      nudge(gestureSeconds(delta));
    };

    const onTouchEnd = () => {
      touchDrives = false;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const step = keyStep(event);
      if (!step || !canScrub()) return;

      const total = duration();
      const y = window.scrollY;
      const anchor = lockPx();

      if (step > 0) {
        if (target >= total - END_EPS) return;
        if (y >= anchor + RELEASE_SLACK_PX) return;
        if (!inZone(y) && y + keyScrollPx(event) < anchor) return;
      } else {
        if (target <= 0.02) return;
        if (!inZone(y)) return;
      }

      event.preventDefault();
      lock();
      nudge(step);
    };

    const onSeeked = () => {
      seeking = false;
      seekStalls = 0;
      // Ein Seek, den niemand hier angefordert hat (Browser-Restore, fremdes
      // Skript): Ziel nachziehen, statt den Film zuruecklaufen zu lassen.
      if (Math.abs(video.currentTime - lastWrite) > 0.25) {
        target = video.currentTime;
        lastWrite = video.currentTime;
      }
      if (Math.abs(target - video.currentTime) >= DEADBAND) schedule();
      publish();
    };

    const onScroll = () => {
      // Wege, die den Lock ohne Abfangen ueberfahren (Touch-Swipe, Tasten-
      // Sprung, Anker-Link): ist der Rahmen wieder in der Kipp-Zone und der
      // Film steht am Ende, wird er wieder scharf.
      if (
        wide.matches &&
        !reduce.matches &&
        video.readyState >= 1 &&
        window.scrollY < lockPx() - 4 &&
        video.currentTime >= duration() - END_EPS
      ) {
        target = 0;
        lastWrite = 0;
        video.currentTime = 0;
      }
      publish();
    };

    const onActivity = () => prime();

    const attach = () => {
      if (attached) return;
      attached = true;
      target = video.currentTime;
      window.addEventListener("wheel", onWheel, { passive: false });
      window.addEventListener("touchstart", onTouchStart, { passive: true });
      window.addEventListener("touchmove", onTouchMove, { passive: false });
      window.addEventListener("touchend", onTouchEnd, { passive: true });
      window.addEventListener("touchcancel", onTouchEnd, { passive: true });
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("pointerdown", onActivity, { passive: true });
      window.addEventListener("touchstart", onActivity, { passive: true });
      video.addEventListener("seeked", onSeeked);
      prime();
    };

    const detach = () => {
      if (!attached) return;
      attached = false;
      touchDrives = false;
      seeking = false;
      stop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("touchstart", onActivity);
      video.removeEventListener("seeked", onSeeked);
    };

    /** Quelle nur laden, wenn gescrubbt werden kann (Daten sparen). */
    const loadSource = () => {
      if (srcLoaded || !source) return;
      srcLoaded = true;
      video.preload = "auto";
      video.src = source;
      video.load();
    };

    const unloadSource = () => {
      if (!srcLoaded) return;
      srcLoaded = false;
      primed = false;
      video.removeAttribute("src");
      video.preload = "none";
      video.load();
    };

    const syncMode = () => {
      if (wide.matches && !reduce.matches) {
        loadSource();
        if (canScrub()) attach();
      } else {
        detach();
        stop();
        unloadSource();
        video.currentTime = 0;
        target = 0;
      }
      publish();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    wide.addEventListener("change", syncMode);
    reduce.addEventListener("change", syncMode);
    video.addEventListener("loadedmetadata", syncMode);
    syncMode();

    return () => {
      detach();
      window.removeEventListener("scroll", onScroll);
      wide.removeEventListener("change", syncMode);
      reduce.removeEventListener("change", syncMode);
      video.removeEventListener("loadedmetadata", syncMode);
    };
  }, [videoRef]);
};
