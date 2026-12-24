import type { Metadata } from "next";
import ClientPage from "./ClientPage";

export const metadata: Metadata = {
  title: "Support | awRAG.io",
  description: "Get help with awRAG.io.",
};

export default function Page() {
  return <ClientPage />;
}
