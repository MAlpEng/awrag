import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Privacy Policy | awRAG",
  description: "Learn how awRAG protects your data with GDPR-compliant privacy practices and European data storage.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const privacyLd = {
  "@context": "https://schema.org",
  "@type": "PrivacyPolicy",
  name: "Privacy Policy",
  url: `${SITE_URL}/privacy-policy`,
  lastReviewed: "2025-11-01",
  publisher: { "@id": ORG_ID },
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={privacyLd} />
      <div className="container mx-auto max-w-3xl px-4 py-12">
        <Link href="/">
          <Button variant="ghost" size="sm" className="mb-8">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Home
          </Button>
        </Link>

        <h1 className="t-h1 mb-4">Privacy Policy</h1>
        <p className="t-caption mb-8">
          Effective Date: November 1, 2025 | Last Updated: November 1, 2025
        </p>

        {/* Rechtstext-Regel (2.3): 68ch Mass, Trennung erlaubt, kein Ueberlauf bei 360 px */}
        <div className="max-w-[68ch] [hyphens:auto] [overflow-wrap:anywhere]">
          <section className="mb-8">
            <h2 className="t-h2 mb-4">1. Introduction</h2>
            <p className="t-body mb-4">
              This Privacy Policy describes how awRAG.io ("awRAG," "we," "us," or "our") collects, uses, and protects your personal information when you use our universal RAG-as-a-Service platform.
            </p>
            <p className="t-body mb-4">
              awRAG is operated by Muhammed Alp, located in Gelderblomstr 73, 47138 Duisburg, Germany. We are committed to protecting your privacy and ensuring the security of your data in compliance with the General Data Protection Regulation (GDPR).
            </p>
            <p className="t-body mb-4">
              <strong>Contact Information:</strong><br />
              awRAG.io - Owned and operated By Muhammed Alp<br />
              Gelderblomstr 73, 47138 Duisburg, Germany<br />
              Email: <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a>
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">2. Data Controller</h2>
            <p className="t-body mb-4">
              The data controller responsible for your personal data is:
            </p>
            <p className="t-body mb-4">
              <strong>Muhammed Alp</strong><br />
              awRAG.io<br />
              Gelderblomstr 73, 47138 Duisburg, Germany<br />
              Email: <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a>
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">3. What Data We Collect</h2>
            <p className="t-body mb-4">
              We collect the following types of personal data when you use our platform:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Account Information:</strong> Email address, name (if provided), and password (encrypted)</li>
              <li><strong>Document Data:</strong> Files and documents you upload to our platform for RAG processing</li>
              <li><strong>Usage Data:</strong> Information about how you interact with our platform, including query history, document processing logs, and feature usage</li>
              <li><strong>Technical Data:</strong> IP address, browser type, device information, and access logs</li>
              <li><strong>Payment Information:</strong> Processed securely through our third-party payment provider (we do not store full payment card details)</li>
              <li><strong>Communication Data:</strong> Messages you send us through contact forms or support requests</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">4. How We Use Your Data</h2>
            <p className="t-body mb-4">
              We process your personal data for the following purposes:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Service Provision:</strong> To provide, maintain, and improve our RAG-as-a-Service platform</li>
              <li><strong>Document Processing:</strong> To generate embeddings, perform vector searches, and enable AI-powered document querying</li>
              <li><strong>Account Management:</strong> To create and manage your user account, authenticate access, and manage subscriptions</li>
              <li><strong>Customer Support:</strong> To respond to your inquiries, provide technical support, and communicate important updates</li>
              <li><strong>Platform Security:</strong> To detect and prevent fraud, abuse, and security threats</li>
              <li><strong>Legal Compliance:</strong> To comply with applicable laws, regulations, and legal obligations</li>
              <li><strong>Service Improvement:</strong> To analyze usage patterns and improve our platform features (anonymized data only)</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">5. Legal Basis for Processing</h2>
            <p className="t-body mb-4">
              Under GDPR, we process your personal data based on the following legal grounds:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Contractual Necessity:</strong> Processing necessary to perform our service contract with you (account management, document processing, subscription services)</li>
              <li><strong>Legitimate Interests:</strong> Processing necessary for our legitimate business interests, such as improving our platform, ensuring security, and preventing fraud (balanced against your rights)</li>
              <li><strong>Legal Obligation:</strong> Processing required to comply with legal and regulatory requirements</li>
              <li><strong>Consent:</strong> For specific processing activities where we obtain your explicit consent (you can withdraw consent at any time)</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">6. European Data Storage & Security</h2>
            <div className="rounded-block border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] bg-[var(--tile)] p-6 mb-4">
              <h3 className="t-h3 mb-3">All your data storage in Europe</h3>
              <p className="t-body mb-3">
                <strong>At awRAG, data security comes first.</strong> That's why we don't just use SOC 2-certified infrastructure for storing customer data; the awRAG application itself is built strictly according to SOC 2 principles.
              </p>
              <p className="t-body mb-3">
                We prioritize data security and GDPR compliance by storing all your data exclusively within the European Union. While some AI processing occurs temporarily outside the EU (see Section 10: International Data Transfers), all storage remains in the EU:
              </p>
              <ul className="t-body list-disc pl-6 space-y-2">
                <li><strong>Database Storage:</strong> EU data centers (Switzerland 🇨🇭)</li>
                <li><strong>Application Hosting:</strong> EU data centers (Finland 🇫🇮)</li>
                <li><strong>File Storage:</strong> EU data centers (Switzerland 🇨🇭)</li>
              </ul>
            </div>
            <p className="t-body mb-4">
              <strong>Security Measures:</strong>
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Encryption in Transit:</strong> All data transmitted between your device and our servers is encrypted using SSL/TLS protocols</li>
              <li><strong>Encryption at Rest:</strong> Your documents and data are encrypted when stored in our databases and file storage</li>
              <li><strong>Access Controls:</strong> Strict Row Level Security (RLS) policies ensure your data is isolated and accessible only to you</li>
              <li><strong>Authentication:</strong> Secure user authentication with encrypted password storage</li>
              <li><strong>Regular Backups:</strong> Automated backups ensure data resilience and disaster recovery</li>
              <li><strong>Security Monitoring:</strong> Continuous monitoring for security threats and anomalous activity</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">7. Third-Party Service Providers</h2>
            <p className="t-body mb-4">
              We work with trusted third-party service providers to deliver our platform. These providers have access to your data only to perform specific tasks on our behalf and are obligated to protect your information:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Cloud Infrastructure Providers:</strong> Enterprise-grade EU-based hosting and database services with GDPR compliance</li>
              <li><strong>AI Processing Services (100% GDPR Compliant):</strong> Vector embeddings and reranking services provided by third-party AI providers with full GDPR Data Processing Agreement (DPA), EU-approved Standard Contractual Clauses (SCCs), SOC 2 Type 2 certification, and Transfer Impact Assessments</li>
              <li><strong>Payment Processor:</strong> Secure payment processing (specific provider details in Terms of Service)</li>
            </ul>
            <p className="t-body mb-4">
              <strong>We maintain 100% GDPR compliance</strong> by ensuring all third-party processors have binding Data Processing Agreements (DPAs) with EU-approved Standard Contractual Clauses (SCCs) where required. All processors undergo regular security audits and compliance assessments.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">8. Data Retention</h2>
            <p className="t-body mb-4">
              We retain your personal data only as long as necessary to fulfill the purposes outlined in this Privacy Policy:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Account Data:</strong> Retained while your account is active and for up to 90 days after account deletion (to prevent accidental data loss)</li>
              <li><strong>Document Data:</strong> Retained while your account is active or until you delete specific documents</li>
              <li><strong>Usage Logs:</strong> Retained for up to 12 months for security and troubleshooting purposes</li>
              <li><strong>Legal Records:</strong> Retained as required by applicable laws and regulations</li>
            </ul>
            <p className="t-body mb-4">
              After the retention period expires, we securely delete or anonymize your personal data.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">9. Your Rights Under GDPR</h2>
            <p className="t-body mb-4">
              As a data subject under GDPR, you have the following rights regarding your personal data:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Right of Access:</strong> You can request a copy of all personal data we hold about you</li>
              <li><strong>Right to Rectification:</strong> You can request correction of inaccurate or incomplete personal data</li>
              <li><strong>Right to Erasure ("Right to be Forgotten"):</strong> You can request deletion of your personal data under certain circumstances</li>
              <li><strong>Right to Restriction of Processing:</strong> You can request that we limit how we use your personal data</li>
              <li><strong>Right to Data Portability:</strong> You can request your data in a structured, machine-readable format for transfer to another service</li>
              <li><strong>Right to Object:</strong> You can object to certain types of data processing, including processing based on legitimate interests</li>
              <li><strong>Right to Withdraw Consent:</strong> Where processing is based on consent, you can withdraw it at any time</li>
              <li><strong>Right to Lodge a Complaint:</strong> You can file a complaint with your local data protection authority if you believe your rights have been violated</li>
            </ul>
            <p className="t-body mb-4">
              To exercise any of these rights, please contact us at <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a>. We will respond to your request within 30 days as required by GDPR.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">10. International Data Transfers</h2>
            <p className="t-body mb-4">
              All your data is <strong>stored</strong> within the European Union (EU). However, we do transfer document content outside the EU for <strong>temporary processing</strong> in the following cases:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>AI Embedding Generation (Third-Party AI Service - 100% GDPR Compliant):</strong> When you upload documents, the text content is temporarily sent to our third-party AI processing partner to generate vector embeddings. The embeddings are then stored in our EU database (Switzerland). Our AI partner processes the data temporarily and does not retain it. <strong>This transfer is fully GDPR-compliant and protected by Data Processing Agreements (DPA) with Standard Contractual Clauses (SCCs) approved by the European Commission.</strong> Our AI partner is SOC 2 Type 2 certified and conducts Transfer Impact Assessments (TIA) to ensure EU data protection standards are maintained.</li>
              <li><strong>User-Initiated AI Queries:</strong> When you explicitly connect third-party AI models (e.g., OpenAI, Google Gemini) via MCP protocol, data transfer is initiated by you and subject to the third party's privacy policy</li>
              <li><strong>Legal Requirements:</strong> Where required by law or to protect our legal rights</li>
            </ul>
            <p className="t-body mb-4">
              <strong>Important Distinction:</strong> While document processing may temporarily occur outside the EU, all <strong>data storage</strong> (documents, embeddings, user data, backups) remains exclusively within the European Union. <strong>We maintain 100% GDPR compliance</strong> by ensuring all non-EU processors have binding Data Processing Agreements (DPAs) with EU-approved Standard Contractual Clauses (SCCs) and undergo regular Transfer Impact Assessments.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">11. Cookies and Tracking Technologies</h2>
            <p className="t-body mb-4">
              We use cookies and similar technologies to provide and improve our platform. For detailed information about our use of cookies, please refer to our <Link href="/cookie-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Cookie Policy</Link>.
            </p>
            <p className="t-body mb-4">
              We only use essential cookies required for platform functionality (authentication, session management). We do not use analytics or marketing cookies without your explicit consent.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">12. Data Breach Notification</h2>
            <p className="t-body mb-4">
              In the unlikely event of a data breach that poses a risk to your rights and freedoms, we will:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Notify the relevant supervisory authority within 72 hours of becoming aware of the breach (as required by GDPR)</li>
              <li>Notify affected users without undue delay if the breach is likely to result in a high risk to their rights and freedoms</li>
              <li>Provide information about the nature of the breach, likely consequences, and measures taken to address it</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">13. Children's Privacy</h2>
            <p className="t-body mb-4">
              Our platform is not intended for children under the age of 16. We do not knowingly collect personal data from children under 16. If we become aware that we have collected personal data from a child under 16, we will take steps to delete such information promptly.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">14. Changes to This Privacy Policy</h2>
            <p className="t-body mb-4">
              We may update this Privacy Policy from time to time to reflect changes in our practices, legal requirements, or platform features. When we make material changes, we will:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Update the "Last Updated" date at the top of this policy</li>
              <li>Notify you via email or through a prominent notice on our platform</li>
              <li>Give you the opportunity to review the changes before they take effect (for material changes)</li>
            </ul>
            <p className="t-body mb-4">
              We encourage you to review this Privacy Policy periodically to stay informed about how we protect your data.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">15. Contact Us</h2>
            <p className="t-body mb-4">
              If you have any questions, concerns, or requests regarding this Privacy Policy or our data practices, please contact us:
            </p>
            <p className="t-body mb-4">
              <strong>awRAG.io - Data Controller</strong><br />
              Muhammed Alp<br />
              Gelderblomstr 73, 47138 Duisburg, Germany<br />
              Email: <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a>
            </p>
            <p className="t-body mb-4">
              We are committed to resolving any privacy concerns you may have and will respond to your inquiries within a reasonable timeframe.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">16. Data Protection Authority</h2>
            <p className="t-body mb-4">
              If you are not satisfied with our response to your privacy concerns, you have the right to lodge a complaint with your local data protection authority or the lead supervisory authority in the EU.
            </p>
          </section>
        </div>

        <div className="mt-12 border-t border-[var(--card-hair)] pt-8">
          <p className="t-caption text-center">
            Last Updated: November 1, 2025 | <Link href="/terms-of-service" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Terms of Service</Link> | <Link href="/cookie-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Cookie Policy</Link> | <Link href="/security" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Security & Compliance</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
