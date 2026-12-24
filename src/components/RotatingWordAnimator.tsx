"use client";

import * as React from "react";

const WORDS = [
  "Like Google Drive. But yours.",
  "AI search. Zero exploitation.",
  "Accessible from everywhere.",
];
const DISPLAY_MS = 2800;
const ANIM_DURATION = 500;

export function RotatingWordAnimator() {
  const [index, setIndex] = React.useState(0);
  const [anim, setAnim] = React.useState<"in" | "out" | "idle">("idle");
  const reducedMotion = React.useRef(false);

  React.useEffect(() => {
    reducedMotion.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
  }, []);

  React.useEffect(() => {
    if (reducedMotion.current) return;

    const tick = () => {
      setAnim("out");
      setTimeout(() => {
        setIndex((prev) => (prev + 1) % WORDS.length);
        setAnim("in");
        setTimeout(() => setAnim("idle"), ANIM_DURATION);
      }, ANIM_DURATION);
    };

    const id = setInterval(tick, DISPLAY_MS + ANIM_DURATION * 2);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="rot-word-container">
      <span
        key={index}
        className={
          anim === "out"
            ? "rot-word-out"
            : anim === "in"
              ? "rot-word-in"
              : ""
        }
      >
        {WORDS[index]}
      </span>
    </span>
  );
}
