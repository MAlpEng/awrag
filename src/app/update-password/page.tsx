import type { Metadata } from "next";
import ClientPage from "./ClientPage";

export const metadata: Metadata = {
  title: "Set a new password | awRAG.io",
  description: "Choose a new password for your awRAG.io account.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ClientPage />;
}
