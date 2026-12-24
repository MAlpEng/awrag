import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Terms of Service | awRAG",
  description: "Read the terms and conditions for using awRAG.io, a portable, privacy-first knowledge library accessible from any website via browser extension and programmatically via REST API and OAuth.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const tosLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Terms of Service",
  url: `${SITE_URL}/terms-of-service`,
  lastReviewed: "2026-06-29",
  publisher: { "@id": ORG_ID },
};

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={tosLd} />
      <div className="container mx-auto max-w-3xl px-4 py-12">
        <Link href="/">
          <Button variant="ghost" size="sm" className="mb-8">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Home
          </Button>
        </Link>

        <h1 className="t-h1 mb-4">Terms of Service</h1>
        <p className="t-caption mb-8">
          Effective Date: November 1, 2025 | Last Updated: June 29, 2026
        </p>

        {/* Rechtstext-Regel (2.3): 68ch Mass, Trennung erlaubt, kein Ueberlauf bei 360 px */}
        <div className="max-w-[68ch] [hyphens:auto] [overflow-wrap:anywhere]">
          <section className="mb-8">
            <h2 className="t-h2 mb-4">1. Introduction & Acceptance</h2>
            <p className="t-body mb-4">
              Welcome to awRAG.io ("awRAG," "we," "us," or "our"). These Terms of Service ("Terms") govern your access to and use of awRAG.io, a portable, privacy-first knowledge library that lets you upload documents once and access them from any website you work on via the browser extension, or programmatically via REST API and OAuth, including our website, browser extension, applications, and services (collectively, the "Platform").
            </p>
            <p className="t-body mb-4">
              By accessing or using the Platform, you agree to be bound by these Terms and our <Link href="/privacy-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Privacy Policy</Link>. If you do not agree to these Terms, you may not use the Platform.
            </p>
            <p className="t-body mb-4">
              <strong>Service Provider:</strong><br />
              awRAG.io - Owned and operated By Muhammed Alp<br />
              Gelderblomstr 73, 47138 Duisburg, Germany<br />
              Email: <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a>
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">2. Service Description</h2>
            <p className="t-body mb-4">
              awRAG provides a portable, privacy-first knowledge library that enables users to:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Upload and process documents for intelligent querying from any AI assistant or any website</li>
              <li>Generate vector embeddings from uploaded content</li>
              <li>Connect and query documents using any AI model via MCP (Model Context Protocol), REST API, and OAuth 2.0</li>
              <li>Perform semantic search and retrieval across document collections</li>
              <li>Access AI-powered document analysis and question-answering capabilities via a browser extension that works on every website (Gmail, Slack, Google Docs, LinkedIn, and thousands more)</li>
            </ul>
            <p className="t-body mb-4">
              We reserve the right to modify, suspend, or discontinue any aspect of the Platform at any time, with or without notice.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">3. Account Registration & Eligibility</h2>
            <p className="t-body mb-4">
              <strong>Eligibility:</strong> You must be at least 16 years old to use the Platform. By creating an account, you represent and warrant that you meet this age requirement and have the legal capacity to enter into these Terms.
            </p>
            <p className="t-body mb-4">
              <strong>Account Creation:</strong> To access certain features of the Platform, you must create an account by providing accurate, current, and complete information, including a valid email address.
            </p>
            <p className="t-body mb-4">
              <strong>Account Security:</strong> You are responsible for:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Maintaining the confidentiality of your account credentials</li>
              <li>All activities that occur under your account</li>
              <li>Notifying us immediately of any unauthorized access or security breach</li>
              <li>Ensuring your account information remains accurate and up to date</li>
            </ul>
            <p className="t-body mb-4">
              We reserve the right to suspend or terminate accounts that violate these Terms or engage in fraudulent, abusive, or illegal activities.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">4. Subscriptions & Payments</h2>
            <p className="t-body mb-4">
              <strong>Subscription Plans:</strong> awRAG offers various subscription tiers with different features, usage limits, and pricing. Current plans and pricing are available on our website.
            </p>
            <p className="t-body mb-4">
              <strong>Payment Processing:</strong> All payments are processed securely through our third-party payment provider. We do not store your full payment card details. By providing payment information, you authorize us to charge the applicable subscription fees to your payment method.
            </p>
            <p className="t-body mb-4">
              <strong>Automatic Renewal:</strong> Subscriptions automatically renew at the end of each billing cycle (monthly or annual) unless you cancel before the renewal date. You will be charged the then-current subscription fee for the renewal period.
            </p>
            <p className="t-body mb-4">
              <strong>Cancellation:</strong> You may cancel your subscription at any time through your account settings or by contacting us at <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a>. Cancellation takes effect at the end of the current billing period. No refunds are provided for partial billing periods.
            </p>
            <p className="t-body mb-4">
              <strong>Price Changes:</strong> We may change subscription prices at any time. If we increase your subscription price, we will notify you at least 30 days before the change takes effect. Continued use of the Platform after a price change constitutes acceptance of the new price.
            </p>
            <p className="t-body mb-4">
              <strong>Free Trials:</strong> We may offer free trial periods for certain subscription plans. At the end of the trial period, your subscription will automatically convert to a paid subscription unless you cancel before the trial ends.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">5. No Refund Policy</h2>
            <p className="t-body mb-4">
              All subscription payments are final and non-refundable. We do not offer refunds for any subscription fees, partial billing periods, or unused portions of your subscription.
            </p>
            <p className="t-body mb-4">
              <strong>Exceptions:</strong> Refunds may only be issued in the following exceptional circumstances at our sole discretion:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Billing Errors:</strong> If you were charged incorrectly due to a technical billing error on our part, we will refund the incorrect charge</li>
              <li><strong>Duplicate Charges:</strong> If you were accidentally charged multiple times for the same subscription period, we will refund the duplicate charges</li>
            </ul>
            <p className="t-body mb-4">
              <strong>Important:</strong> You are responsible for canceling your subscription before the next renewal date to avoid being charged. Once a subscription renewal charge has been processed, it is non-refundable.
            </p>
            <p className="t-body mb-4">
              If you believe you have been charged in error, please contact us at <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a> immediately with your account details and explanation. We will review your request and respond within 3-5 business days.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">6. User Responsibilities & Acceptable Use</h2>
            <p className="t-body mb-4">
              You agree to use the Platform in compliance with all applicable laws and regulations. You are solely responsible for the content you upload, process, and query through the Platform.
            </p>
            <p className="t-body mb-4">
              <strong>Prohibited Activities:</strong> You may not:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Upload or process content that is illegal, harmful, threatening, abusive, harassing, defamatory, obscene, or otherwise objectionable</li>
              <li>Upload content that infringes on intellectual property rights, privacy rights, or other rights of third parties</li>
              <li>Use the Platform to distribute malware, viruses, or other malicious code</li>
              <li>Attempt to gain unauthorized access to the Platform, other user accounts, or our systems</li>
              <li>Reverse engineer, decompile, or attempt to extract source code from the Platform</li>
              <li>Use automated tools (bots, scrapers) to access the Platform without our prior written consent</li>
              <li>Resell, lease, or sublicense access to the Platform without authorization</li>
              <li>Use the Platform to generate spam, phishing content, or fraudulent materials</li>
              <li>Abuse or circumvent usage limits, rate limits, or subscription restrictions</li>
              <li>Interfere with or disrupt the Platform's operation or other users' access</li>
            </ul>
            <p className="t-body mb-4">
              Violation of these acceptable use policies may result in immediate account suspension or termination without refund.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">7. Intellectual Property Rights</h2>
            <p className="t-body mb-4">
              <strong>Platform Ownership:</strong> The Platform, including all software, code, designs, graphics, logos, and content provided by awRAG, is owned by awRAG and protected by copyright, trademark, and other intellectual property laws. These Terms do not grant you any ownership rights to the Platform.
            </p>
            <p className="t-body mb-4">
              <strong>User Content:</strong> You retain all ownership rights to the content you upload to the Platform. By uploading content, you grant awRAG a limited, non-exclusive, worldwide license to:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Process, store, and transmit your content as necessary to provide the Platform services</li>
              <li>Generate embeddings, perform vector searches, and enable AI querying of your content</li>
              <li>Create backups and ensure data resilience</li>
            </ul>
            <p className="t-body mb-4">
              This license terminates when you delete your content or close your account, except for content retained in backups for a limited period as described in our <Link href="/privacy-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Privacy Policy</Link>.
            </p>
            <p className="t-body mb-4">
              <strong>Feedback:</strong> If you provide feedback, suggestions, or ideas about the Platform, you grant awRAG an unrestricted, perpetual, royalty-free right to use such feedback without any obligation to you.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">8. Third-Party Services & AI Models</h2>
            <p className="t-body mb-4">
              The Platform allows you to connect third-party AI models (e.g., OpenAI GPT, Google Gemini, Anthropic Claude) via the MCP (Model Context Protocol). When you use third-party AI services:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>You are responsible for complying with the third party's terms of service and privacy policy</li>
              <li>You acknowledge that data sent to third-party AI providers is subject to their data handling practices</li>
              <li>awRAG is not responsible for the performance, accuracy, or availability of third-party AI services</li>
              <li>You are responsible for any costs associated with third-party AI API usage</li>
            </ul>
            <p className="t-body mb-4">
              We use <strong>third-party AI services</strong> for vector embedding generation and reranking services. By using the Platform, you acknowledge that your document content may be processed by our third-party AI partners in accordance with their privacy policies and our Data Processing Agreements.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">9. Data Security & GDPR Compliance</h2>
            <p className="t-body mb-4">
              We take data security seriously and implement industry-standard security measures to protect your data. All your data is stored exclusively in the European Union:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Database Storage:</strong> EU data centers (Switzerland 🇨🇭)</li>
              <li><strong>Application Hosting:</strong> EU data centers (Finland 🇫🇮)</li>
              <li><strong>Encryption:</strong> SSL/TLS in transit, encryption at rest</li>
            </ul>
            <p className="t-body mb-4">
              For details on data protection and your rights under GDPR, please refer to our <Link href="/privacy-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Privacy Policy</Link>.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">10. Disclaimers & Warranties</h2>
            <p className="t-h4 mb-4">
              THE PLATFORM IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EITHER EXPRESS OR IMPLIED.
            </p>
            <p className="t-body mb-4">
              We disclaim all warranties, including but not limited to:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Warranties of merchantability, fitness for a particular purpose, and non-infringement</li>
              <li>Warranties regarding the accuracy, reliability, or completeness of AI-generated results</li>
              <li>Warranties that the Platform will be uninterrupted, error-free, or secure</li>
              <li>Warranties regarding the accuracy of embeddings, search results, or AI model outputs</li>
            </ul>
            <p className="t-body mb-4">
              You acknowledge that:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>AI-generated results may contain errors, inaccuracies, or biases</li>
              <li>You are responsible for verifying the accuracy of AI outputs before relying on them</li>
              <li>We do not guarantee specific uptime, performance, or availability levels</li>
              <li>The Platform may be subject to maintenance, updates, or temporary disruptions</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">11. Limitation of Liability</h2>
            <p className="t-h4 mb-4">
              TO THE FULLEST EXTENT PERMITTED BY APPLICABLE LAW, AWRAG AND ITS OPERATORS SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES ARISING OUT OF OR RELATING TO YOUR USE OF THE PLATFORM.
            </p>
            <p className="t-body mb-4">
              This includes, but is not limited to, damages for:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Loss of profits, revenue, data, or business opportunities</li>
              <li>Service interruptions or data loss</li>
              <li>Errors or inaccuracies in AI-generated results</li>
              <li>Unauthorized access to or disclosure of your data</li>
              <li>Third-party actions or services (including AI model providers)</li>
            </ul>
            <p className="t-body mb-4">
              Our total liability to you for any claims arising from your use of the Platform shall not exceed the amount you paid us in the 12 months preceding the claim, or €100, whichever is greater.
            </p>
            <p className="t-body mb-4">
              These limitations apply even if we have been advised of the possibility of such damages. Some jurisdictions do not allow the exclusion or limitation of certain damages, so these limitations may not apply to you.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">12. Indemnification</h2>
            <p className="t-body mb-4">
              You agree to indemnify, defend, and hold harmless awRAG, its operators, and affiliates from any claims, damages, losses, liabilities, and expenses (including reasonable attorney fees) arising out of or relating to:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Your use of the Platform or violation of these Terms</li>
              <li>Content you upload or process through the Platform</li>
              <li>Infringement of third-party intellectual property or privacy rights</li>
              <li>Your violation of applicable laws or regulations</li>
              <li>Your use of third-party AI services connected via MCP</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">13. Account Termination & Suspension</h2>
            <p className="t-body mb-4">
              <strong>Termination by You:</strong> You may terminate your account at any time by contacting us at <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a> or through your account settings. Upon termination, your subscription will end at the current billing period, and your data will be deleted in accordance with our <Link href="/privacy-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Privacy Policy</Link>.
            </p>
            <p className="t-body mb-4">
              <strong>Termination by Us:</strong> We reserve the right to suspend or terminate your account immediately, without notice or refund, if:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>You violate these Terms or our acceptable use policies</li>
              <li>You engage in fraudulent, abusive, or illegal activities</li>
              <li>Your account poses a security risk to the Platform or other users</li>
              <li>You fail to pay subscription fees or other charges</li>
              <li>We are required to do so by law or legal process</li>
            </ul>
            <p className="t-body mb-4">
              Upon termination, your right to use the Platform immediately ceases. Sections of these Terms that by their nature should survive termination (including disclaimers, limitations of liability, and indemnification) will remain in effect.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">14. Changes to Terms of Service</h2>
            <p className="t-body mb-4">
              We may update these Terms from time to time to reflect changes in our practices, legal requirements, or platform features. When we make material changes, we will:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Update the "Last Updated" date at the top of these Terms</li>
              <li>Notify you via email or through a prominent notice on the Platform</li>
              <li>Give you the opportunity to review the changes before they take effect</li>
            </ul>
            <p className="t-body mb-4">
              Your continued use of the Platform after changes take effect constitutes acceptance of the updated Terms. If you do not agree to the changes, you must stop using the Platform and may terminate your account.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">15. Dispute Resolution</h2>
            <p className="t-body mb-4">
              If you have a dispute with awRAG, we encourage you to first contact us at <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a> to attempt to resolve the issue informally.
            </p>
            <p className="t-body mb-4">
              If informal resolution is not successful, any disputes arising out of or relating to these Terms or the Platform will be resolved through binding arbitration in accordance with the rules of a recognized arbitration institution, unless prohibited by applicable law.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">16. Miscellaneous</h2>
            <p className="t-body mb-4">
              <strong>Entire Agreement:</strong> These Terms, together with our Privacy Policy and Cookie Policy, constitute the entire agreement between you and awRAG regarding the Platform.
            </p>
            <p className="t-body mb-4">
              <strong>Severability:</strong> If any provision of these Terms is found to be invalid or unenforceable, the remaining provisions will remain in full force and effect.
            </p>
            <p className="t-body mb-4">
              <strong>Waiver:</strong> Our failure to enforce any provision of these Terms does not constitute a waiver of that provision or our right to enforce it in the future.
            </p>
            <p className="t-body mb-4">
              <strong>Assignment:</strong> You may not assign or transfer these Terms or your account without our prior written consent. We may assign these Terms without restriction.
            </p>
            <p className="t-body mb-4">
              <strong>Force Majeure:</strong> We are not liable for any failure or delay in performance due to circumstances beyond our reasonable control, including natural disasters, war, terrorism, internet failures, or government actions.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">17. Contact Information</h2>
            <p className="t-body mb-4">
              If you have questions, concerns, or requests regarding these Terms, please contact us:
            </p>
            <p className="t-body mb-4">
              <strong>awRAG.io</strong><br />
              Operated by Muhammed Alp<br />
              Gelderblomstr 73, 47138 Duisburg, Germany<br />
              Email: <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a>
            </p>
          </section>
        </div>

        <div className="mt-12 border-t border-[var(--card-hair)] pt-8">
          <p className="t-caption text-center">
            Last Updated: June 29, 2026 | <Link href="/privacy-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Privacy Policy</Link> | <Link href="/cookie-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Cookie Policy</Link> | <Link href="/security" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Security & Compliance</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
