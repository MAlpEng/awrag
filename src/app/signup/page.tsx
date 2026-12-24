import type { Metadata } from "next";
import { Suspense } from "react";
import ClientPage from "./ClientPage";

export const metadata: Metadata = {
  title: "Create Account | awRAG.io",
  description: "Join the resistance against Big Tech data exploitation. Create your free account and take control of your documents.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ClientPage />
    </Suspense>
  );
}
