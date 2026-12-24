"use client";

import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Download, Sparkles } from "lucide-react";
import { useExtensionDetected } from "@/hooks/useExtensionDetected";

const IMAGE_SRC_DEFAULT = "/media/search_page_image_full_v5.png";
const IMAGE_SRC_ACTIVE = "/media/search_page_image_full_v5_active_extension_detected.png";

export default function SearchPage() {
  const extensionActive = useExtensionDetected();

  return (
    <div className="md:-mx-4 md:-my-6 lg:-mx-8 lg:-my-8 relative min-h-screen w-full overflow-hidden">
      {/* Desktop: image background */}
      <div className="hidden md:block absolute inset-0">
        <Image
          src={extensionActive ? IMAGE_SRC_ACTIVE : IMAGE_SRC_DEFAULT}
          alt=""
          fill
          priority
          className="object-contain"
        />

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="flex flex-col sm:flex-row items-center gap-4 pointer-events-auto translate-y-[12vh]">
            {!extensionActive && (
              <Link href="/app/downloads">
                <Button className="t-body-s">
                  Install Extension
                  <Download className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            )}

            <Link href="/app/how-to-use/browser-extension">
              <Button variant="outline" className="t-body-s [box-shadow:var(--inner),var(--shadow-s)]">
                Learn More
                <Sparkles className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>

        {!extensionActive && (
          <Link
            href="/app/downloads"
            aria-label="Install Extension"
            className="absolute bottom-0 right-0 h-1/4 w-1/4 pointer-events-auto"
          />
        )}
      </div>

      {/* Mobile: simple hero section */}
      <div className="md:hidden flex flex-col items-center pt-8 pb-20 px-6 text-center space-y-6">
        <h1 className="font-brand t-display-3 font-bold leading-tight tracking-tight">
          Your Knowledge Library
          <br />
          <span>At Your Fingertips</span>
        </h1>

        <p className="max-w-sm t-lead">
          The fastest way to search your documents is the awRAG.io browser extension. Install once, access everywhere.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4 w-full">
          {!extensionActive && (
            <Link href="/app/downloads" className="w-full sm:w-auto">
              <Button
                size="lg"
                className="h-12 w-full px-8 t-body sm:w-auto"
              >
                Install Extension
                <Download className="ml-2 w-5 h-5" />
              </Button>
            </Link>
          )}

          <Link href="/app/how-to-use/browser-extension" className="w-full sm:w-auto">
            <Button
              size="lg"
              variant="outline"
              className="w-full sm:w-auto h-12 px-8 t-body"
            >
              Learn More
              <Sparkles className="ml-2 w-5 h-5" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
