import type { Metadata } from "next";
import { Suspense } from "react";
import ClientPage from "./ClientPage";

export const metadata: Metadata = {
  title: "Sign In | awRAG.io",
  description: "Sign in to your awRAG.io account.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ClientPage />
    </Suspense>
  );
}
