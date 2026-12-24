"use client";

import * as React from "react";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

/*
 * Vertrag 2.8: der Umschalter schreibt 'awrag-theme' und setzt die Klasse neu.
 * Der Startwert wird erst nach dem Mount gelesen — der Server rendert ohne
 * Klasse, ein Renderzeit-Wert wuerde einen Hydration-Mismatch erzeugen.
 * Bis dahin bleibt Moon stehen (still), nicht das Icon des echten Zustands.
 */
type Theme = "light" | "dark";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  const handleToggle = () => {
    const next: Theme = document.documentElement.classList.contains("dark") ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("awrag-theme", next);
    } catch {
      /* Privater Modus / Storage gesperrt: die Klasse allein traegt den Zustand. */
    }
    setTheme(next);
  };

  const isDark = theme === "dark";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={handleToggle}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
    >
      {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </Button>
  );
}
