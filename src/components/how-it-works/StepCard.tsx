import { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

interface StepCardProps {
  stepNumber: number;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Haelt die Prop fuer Aufrufer kompatibel; Farbe traegt hier keine Bedeutung mehr (2.5). */
  accentColor?: "purple" | "blue" | "green";
}

export function StepCard({
  stepNumber,
  title,
  description,
  icon: Icon,
}: StepCardProps) {
  return (
    <Card className="group relative h-full p-6 transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
      {/* Schrittnummer: Flaeche --card, Zahl --ink, kein Gradient */}
      <div className="t-mono absolute -left-3 -top-3 flex h-9 w-9 items-center justify-center rounded-pill border border-[var(--card-edge)] bg-[var(--card)] font-semibold text-[var(--ink)] [box-shadow:var(--shadow-s)]">
        {stepNumber}
      </div>

      <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
        <Icon className="h-5 w-5 text-[var(--ink-2)]" />
      </div>

      <h3 className="t-h3 mb-2">{title}</h3>

      <p className="t-body-s">{description}</p>
    </Card>
  );
}
