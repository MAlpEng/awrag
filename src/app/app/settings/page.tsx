import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageShell } from "@/components/layout/PageShell";
import { Key, User, Download, BookOpen } from "lucide-react";

export const dynamic = "force-dynamic";

const settingsSections = [
  {
    href: "/app/settings/api-keys",
    icon: Key,
    title: "API Keys",
    description: "Manage your API keys for external access",
  },
  {
    href: "/app/profile",
    icon: User,
    title: "Profile",
    description: "Edit your display name and account details",
  },
  {
    href: "/app/downloads",
    icon: Download,
    title: "Downloads",
    description: "Download browser extensions and tools",
  },
  {
    href: "/app/import",
    icon: BookOpen,
    title: "Import",
    description: "Import references from Zotero or RIS/BibTeX",
  },
];

export default function SettingsPage() {
  return (
    <PageShell title="Settings" description="Manage your account and preferences">
      <div className="grid gap-4 sm:grid-cols-2">
        {settingsSections.map((section) => {
          const Icon = section.icon;
          return (
            <Link key={section.href} href={section.href} className="block">
              <Card className="group h-full p-5 transition-[background-color,border-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
                <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
                  <Icon className="h-5 w-5" strokeWidth={1.8} />
                </span>
                <h3 className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">
                  {section.title}
                </h3>
                <p className="mt-1 t-caption leading-[20px] text-[var(--ink-3)]">
                  {section.description}
                </p>
              </Card>
            </Link>
          );
        })}
      </div>
    </PageShell>
  );
}
