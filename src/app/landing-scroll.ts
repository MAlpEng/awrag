"use client";

import { useEffect } from "react";

/*
 * Spec v2, Welle 5 + Karte "Tilt-Fahrt an die Mockup koppeln":
 * Die Fahrt haengt NICHT an `scrollY / innerHeight` (das lief ueber die volle
 * Viewport-Hoehe, die Mockup war laengst durch, bevor sie waagerecht stand).
 * Bezugspunkt ist der gemessene Rahmen und seine Startlage:
 *
 *   p = (startTop - top) / (0.2 * vh)   ->  --tilt = 26 - 26 * p
 *   0 px Scroll  -> 26deg (Ruhewinkel)
 *   0.1 * vh     -> 13deg
 *   0.2 * vh     ->  0deg (und bleibt 0, wenn er weiter hochlaeuft)
 *
 * 0.5 * vh war zu langsam: die Mockup war optisch laengst durch, bevor die
 * Bewegung bei 450 px flach stand. 0.2 * vh (bei 900 px Viewport = 180 px)
 * ist ~2,5x schneller und fertig, bevor man an der Stelle vorbei ist.
 *
 * `startTop` ist die Lage der Buehne im Dokument (bei jeder Breite neu
 * gemessen), nicht ein angenommener Viewport-Anteil: die Formel mit
 * `0.75 * vh` als Anker war eine Annahme ueber die Startlage, die auf dieser
 * Seite nie zutrifft (Rahmen startet bei ~0.39 * vh).
 *
 * Geschrieben wird genau eine CSS-Variable, gedrosselt auf einen Frame
 * (requestAnimationFrame); kein Layout-Property, keine Transition, kein
 * zweiter Effekt. Unter 1024 px setzt die Media-Query in globals.css 0deg,
 * bei prefers-reduced-motion bleibt der Ruhezustand konstant: in beiden
 * Faellen fasst das Skript den Wert nicht an (Property wird entfernt, CSS
 * gewinnt).
 */
export function LandingTilt() {
  useEffect(() => {
    const tilt = document.querySelector<HTMLElement>(".product-tilt");
    if (!tilt) return;
    const frameEl = tilt.querySelector<HTMLElement>(".product-frame");
    if (!frameEl) return;
    /* Gemessen wird die UNVERFORMTE Layout-Oberkante des Rahmens: die Buehne
       (.product-stage) traegt denselben Kasten ohne Transform. `frame.getBoundingClientRect()`
       selbst wandert mit dem Winkel (26deg -> top 436,9 px statt 355 px bei 900 px
       Viewport), dadurch zoege sich die Formel pro Tick selbst nach unten und der
       Ruhezustand haenge davon ab, wie oft ein Tick lief. */
    const anchor = frameEl.closest<HTMLElement>(".product-stage") ?? frameEl;
    /* Lage der Buehne im DOKUMENT (scrollY-unabhaengig, also auch nach Reload
       mitten auf der Seite richtig) — bei jeder Breiten-Aenderung neu. */
    let startTop = 0;
    const measure = () => {
      startTop = anchor.getBoundingClientRect().top + window.scrollY;
    };

    const desktop = window.matchMedia("(min-width: 1024px)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const write = () => {
      frame = 0;
      if (!desktop.matches || reduce.matches) {
        tilt.style.removeProperty("--tilt");
        return;
      }
      const vh = window.innerHeight || 1;
      const top = anchor.getBoundingClientRect().top;
      const p = Math.min(1, Math.max(0, (startTop - top) / (0.2 * vh)));
      const value = Math.round((26 - 26 * p) * 100) / 100;
      tilt.style.setProperty("--tilt", `${value}deg`);
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(write);
    };

    const scheduleResize = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        measure();
        write();
      });
    };

    measure();
    write();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", scheduleResize);
    desktop.addEventListener("change", scheduleResize);
    reduce.addEventListener("change", schedule);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", scheduleResize);
      desktop.removeEventListener("change", scheduleResize);
      reduce.removeEventListener("change", schedule);
      tilt.style.removeProperty("--tilt");
    };
  }, []);

  return null;
}
