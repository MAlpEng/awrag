import { Play } from "lucide-react";
import { Card } from "@/components/ui/card";

interface VideoPlaceholderProps {
  title?: string;
  description?: string;
  aspectRatio?: "16/9" | "4/3";
}

export function VideoPlaceholder({
  title = "Demo Video",
  description = "Watch how it works in action",
  aspectRatio = "16/9",
}: VideoPlaceholderProps) {
  return (
    <div className="space-y-4">
      {(title || description) && (
        <div className="space-y-2 text-center">
          {title && <h3 className="t-h3">{title}</h3>}
          {description && <p className="t-body-s">{description}</p>}
        </div>
      )}

      <Card className="group relative overflow-hidden p-0">
        <div
          className="relative flex items-center justify-center bg-[var(--tile)]"
          style={{ aspectRatio }}
        >
          <div className="relative z-10 flex flex-col items-center gap-6">
            <div className="flex h-16 w-16 items-center justify-center rounded-pill border border-[var(--edge-2)] bg-[var(--card)] transition-colors [transition-duration:var(--dur-2)] group-hover:bg-[var(--glass-3)]">
              <Play className="ml-1 h-7 w-7 text-[var(--ink)]" fill="currentColor" />
            </div>

            <div className="space-y-2 text-center">
              <p className="t-h4">Video Coming Soon</p>
              <p className="t-caption">Placeholder for demo video</p>
            </div>
          </div>

          <div className="absolute bottom-4 right-4 rounded-pill border border-[var(--edge)] bg-[var(--card)] px-4 py-2">
            <p className="t-caption font-medium text-[var(--ink-2)]">Click to play</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
