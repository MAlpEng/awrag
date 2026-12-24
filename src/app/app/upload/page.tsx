"use client";

import * as React from "react";
import { UploadZone } from "@/components/upload/UploadZone";
import { PageShell } from "@/components/layout/PageShell";

export default function UploadPage() {
  return (
    <PageShell
      title="Upload"
      description="Add documents to your library. They become searchable right after processing."
    >
      <React.Suspense fallback={null}>
        <UploadZone onFilesUploaded={(files) => console.log("Files uploaded:", files)} />
      </React.Suspense>
    </PageShell>
  );
}
