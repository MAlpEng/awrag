import { Metadata } from "next";
import ClientPage from "./ClientPage";

export const metadata: Metadata = {
  title: "Reset Password | awRAG",
  description: "Enter your email to receive a password reset link.",
};

export default function ForgotPasswordPage() {
  return <ClientPage />;
}
