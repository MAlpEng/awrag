import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Shield, Lock, FileCheck, Globe, ShieldCheck, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TrustBadges } from "@/components/legal/TrustBadges";
import { DataLocationVerification } from "@/components/legal/DataLocationVerification";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Security & Compliance | awRAG",
  description: "Learn about awRAG's security infrastructure, GDPR compliance, and European data storage practices.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const securityLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Security & Compliance",
  url: `${SITE_URL}/security`,
  lastReviewed: "2025-11-01",
  about: { "@id": ORG_ID },
  publisher: { "@id": ORG_ID },
};

const stats = [
  { value: "100%", label: "EU-hosted" },
  { value: "SOC 2", label: "Standards" },
  { value: "AES-256", label: "Encryption" },
  { value: "TLS 1.3", label: "In transit" },
];

/* Pruefliste mit Haekchen in --success, Text in Body-Groesse (2.4/2.5) */
function CheckList({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="space-y-1">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2">
          <Check className="mt-1 h-[13px] w-[13px] flex-shrink-0 text-[var(--success)]" />
          <span className="t-body-s">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function BulletList({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="space-y-1">
      {items.map((item, i) => (
        <li key={i} className="t-body-s list-disc ml-5">
          {item}
        </li>
      ))}
    </ul>
  );
}

function SubCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-surface border border-[var(--card-hair)] bg-[var(--row)] p-4">
      <h3 className="t-h4 mb-2">{title}</h3>
      {children}
    </div>
  );
}

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={securityLd} />
      <div className="mx-auto max-w-6xl px-6 py-10">
        <Link href="/">
          <Button variant="ghost" size="sm" className="mb-8">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Button>
        </Link>

        {/* Hero-Block: --bg + Punkt-Raster, kein Gradient, kein Glow */}
        <div className="hero-block mb-12 overflow-hidden rounded-surface p-8 md:p-14">
          <div className="text-center">
            <div className="mb-6 inline-flex h-16 w-16 items-center justify-center rounded-surface border border-[var(--edge)] bg-[var(--tile)]">
              <ShieldCheck className="h-8 w-8 text-[var(--accent-text)]" />
            </div>
            <h1 className="t-display-1 mb-4">Security and compliance</h1>
            <p className="t-lead mx-auto mb-10 max-w-3xl">
              We believe your documents belong to you, not to a corporation&apos;s AI training
              pipeline. That&apos;s why we built awRAG from the ground up with absolute data
              sovereignty, SOC 2 standards, and zero-compromise privacy.
            </p>

            <div className="mx-auto grid max-w-3xl grid-cols-2 gap-4 md:grid-cols-4">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-4 text-center [box-shadow:var(--inner),var(--shadow-s)]"
                >
                  <div className="t-lead font-mono font-semibold leading-[24px] tabular-nums text-[var(--ink)]">
                    {stat.value}
                  </div>
                  <div className="t-caption mt-1">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <TrustBadges />

        <div className="mt-12 space-y-12">
          <section>
            <Card className="p-6 md:p-8">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                  <Globe className="h-6 w-6 text-[var(--ink-2)]" />
                </div>
                <div className="min-w-0">
                  <h2 className="t-h3 mb-3">100% European data storage</h2>
                  <p className="t-body mb-4">
                    All your data stays exclusively within the European Union. We prioritize data
                    sovereignty and GDPR compliance by hosting all infrastructure in EU data
                    centers.
                  </p>
                  <div className="grid gap-4 md:grid-cols-2">
                    <SubCard title="Database and storage">
                      <p className="t-body-s mb-2">
                        <strong className="text-[var(--ink)]">PostgreSQL Database</strong>
                        <br />
                        EU data centers (Finland)
                      </p>
                      <p className="t-caption">
                        Your documents, embeddings, and user data are stored in our own PostgreSQL
                        instance on the enterprise-grade application host in Finland.
                      </p>
                    </SubCard>
                    <SubCard title="Application hosting">
                      <p className="t-body-s mb-2">
                        <strong className="text-[var(--ink)]">Application Infrastructure</strong>
                        <br />
                        EU data centers (Finland)
                      </p>
                      <p className="t-caption">
                        Our application runs on enterprise-grade infrastructure in Finland,
                        ensuring low latency and high availability.
                      </p>
                    </SubCard>
                  </div>
                </div>
              </div>
            </Card>
          </section>

          <section>
            <DataLocationVerification />
          </section>

          <section>
            <Card className="p-6 md:p-8">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                  <Shield className="h-6 w-6 text-[var(--ink-2)]" />
                </div>
                <div className="min-w-0">
                  <h2 className="t-h3 mb-3">Built with SOC 2 standards</h2>
                  <p className="t-body mb-4">
                    At awRAG, data security comes first. That&apos;s why we don&apos;t just use
                    SOC 2-certified infrastructure;{" "}
                    <strong className="text-[var(--ink)]">
                      the awRAG application itself is built strictly according to SOC 2 principles
                    </strong>
                    .
                  </p>
                  <div className="grid gap-4 md:grid-cols-2">
                    <SubCard title="Application-level security controls">
                      <CheckList
                        items={[
                          "Complete audit logging for all OAuth events",
                          "90-day retention policy for security logs",
                          "Rate limiting to prevent brute-force attacks",
                          "Row Level Security (RLS) on all database tables",
                        ]}
                      />
                    </SubCard>
                    <SubCard title="SOC 2-certified infrastructure">
                      <CheckList
                        items={[
                          "Database: PostgreSQL on the SOC 2-certified host (Finland)",
                          "Hosting: SOC 2 Type II + ISO 27001 (Finland)",
                          "AI processing: embeddings self-hosted in the EU, inference in an EU region",
                          "End-to-end encrypted data transmission",
                        ]}
                      />
                    </SubCard>
                  </div>
                </div>
              </div>
            </Card>
          </section>

          <section>
            <h2 className="t-h2 mb-6 flex items-center gap-3">
              <Lock className="h-7 w-7 text-[var(--ink-2)]" />
              Data encryption and security
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="p-6">
                <h3 className="t-h4 mb-3">Encryption in transit</h3>
                <p className="t-body-s mb-3">
                  All data transmitted between your device and our servers is encrypted using
                  industry-standard SSL/TLS protocols (HTTPS). This ensures that your documents and
                  queries cannot be intercepted during transmission.
                </p>
                <CheckList
                  items={[
                    "TLS 1.3 encryption",
                    "256-bit SSL certificates",
                    "Secure WebSocket connections",
                    "HTTPS-only policy (no insecure HTTP)",
                  ]}
                />
              </Card>

              <Card className="p-6">
                <h3 className="t-h4 mb-3">Encryption at rest</h3>
                <p className="t-body-s mb-3">
                  Your documents, vector embeddings, and personal data are encrypted when stored in
                  our databases using AES-256 encryption. This protects your data even in the
                  unlikely event of physical server access.
                </p>
                <CheckList
                  items={[
                    "AES-256 database encryption",
                    "Encrypted file storage",
                    "Encrypted backups",
                    "Secure key management",
                  ]}
                />
              </Card>

              <Card className="p-6">
                <h3 className="t-h4 mb-3">Access controls</h3>
                <p className="t-body-s mb-3">
                  Strict Row Level Security (RLS) policies ensure complete data isolation. Your
                  documents and queries are accessible only to you, not to other users, not even to
                  our team without explicit authorization.
                </p>
                <CheckList
                  items={[
                    "Row Level Security (RLS) policies",
                    "Multi-tenant data isolation",
                    "Secure authentication (Supabase Auth)",
                    "Role-based access control (RBAC)",
                  ]}
                />
              </Card>

              <Card className="p-6">
                <h3 className="t-h4 mb-3">Authentication security</h3>
                <p className="t-body-s mb-3">
                  We use industry-standard authentication practices to protect your account from
                  unauthorized access. Passwords are hashed using bcrypt, and we support secure
                  session management.
                </p>
                <CheckList
                  items={[
                    "Bcrypt password hashing",
                    "Secure session tokens",
                    "CSRF protection",
                    "Email verification",
                  ]}
                />
              </Card>
            </div>
          </section>

          <section>
            <h2 className="t-h2 mb-6 flex items-center gap-3">
              <FileCheck className="h-7 w-7 text-[var(--ink-2)]" />
              GDPR compliance
            </h2>
            <Card className="mb-6 p-6">
              <p className="t-body mb-4">
                awRAG is fully compliant with the General Data Protection Regulation (GDPR), the
                EU&apos;s comprehensive data protection law. We are committed to protecting your
                privacy rights and ensuring transparent data processing.
              </p>
              <div className="grid gap-6 md:grid-cols-3">
                <div>
                  <h3 className="t-h4 mb-2">Your rights</h3>
                  <BulletList
                    items={[
                      "Right to access your data",
                      "Right to rectification",
                      "Right to erasure",
                      "Right to data portability",
                      "Right to object",
                      "Right to withdraw consent",
                    ]}
                  />
                </div>
                <div>
                  <h3 className="t-h4 mb-2">Our commitments</h3>
                  <BulletList
                    items={[
                      "Transparent data processing",
                      "Data minimization principle",
                      "Purpose limitation",
                      "Storage limitation",
                      "Lawful processing basis",
                      "Data breach notification",
                    ]}
                  />
                </div>
                <div>
                  <h3 className="t-h4 mb-2">Technical measures</h3>
                  <BulletList
                    items={[
                      "Privacy by design",
                      "Privacy by default",
                      "Pseudonymization",
                      "Encryption standards",
                      "Access logging",
                      "Security monitoring",
                    ]}
                  />
                </div>
              </div>
            </Card>
            <p className="t-body-s">
              For detailed information about our GDPR compliance practices and your data rights,
              please refer to our{" "}
              <Link href="/privacy-policy" className="text-[var(--accent-text)] hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="t-h2 mb-6">Infrastructure security and application controls</h2>
            <p className="t-body mb-6">
              Security at awRAG operates on two levels:{" "}
              <strong className="text-[var(--ink)]">SOC 2-certified infrastructure providers</strong>{" "}
              and{" "}
              <strong className="text-[var(--ink)]">
                application-level security controls built according to SOC 2 principles
              </strong>
              . This dual-layer approach ensures comprehensive protection for your data.
            </p>
            <div className="space-y-6">
              <div className="border-l-2 border-[var(--accent-line)] pl-4">
                <h3 className="t-h4 mb-2">Database infrastructure (SOC 2 Type 2 certified)</h3>
                <p className="t-body-s mb-2">
                  Our database and authentication infrastructure is built on enterprise-grade,
                  SOC 2-certified cloud services:
                </p>
                <BulletList
                  items={[
                    <>
                      <strong className="text-[var(--ink)]">PostgreSQL Database:</strong>{" "}
                      industry-leading relational database with advanced security features
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">EU data centers:</strong> Finland
                      location with ISO 27001 and SOC 2 Type 2 certifications
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">Automated backups:</strong> regular
                      backups ensure data resilience and disaster recovery
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">DDoS protection:</strong>{" "}
                      enterprise-grade protection against distributed denial-of-service attacks
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">Network isolation:</strong> advanced
                      network security ensuring complete data isolation
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">Application controls:</strong> Row Level
                      Security (RLS) policies on all tables for multi-tenant data isolation
                    </>,
                  ]}
                />
              </div>

              <div className="border-l-2 border-[var(--accent-line)] pl-4">
                <h3 className="t-h4 mb-2">
                  Application hosting (SOC 2 Type II + ISO 27001 certified)
                </h3>
                <p className="t-body-s mb-2">
                  Our application is hosted on enterprise-grade, SOC 2-certified infrastructure in
                  the European Union:
                </p>
                <BulletList
                  items={[
                    <>
                      <strong className="text-[var(--ink)]">EU data centers:</strong> Finland
                      location with SOC 2 Type II + ISO 27001 certifications
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">High-performance storage:</strong>{" "}
                      ultra-fast SSD storage for optimal performance
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">99.99% uptime SLA:</strong>{" "}
                      enterprise-grade reliability and availability
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">Redundant infrastructure:</strong>{" "}
                      multiple layers of redundancy prevent data loss
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">Real-time monitoring:</strong> 24/7
                      monitoring ensures rapid incident response
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">Application controls:</strong> OAuth
                      audit logging with 90-day retention for security compliance
                    </>,
                  ]}
                />
              </div>

              <div className="border-l-2 border-[var(--accent-line)] pl-4">
                <h3 className="t-h4 mb-2">AI processing security (GDPR compliant)</h3>
                <p className="t-body-s mb-2">
                  Vector embeddings are generated on our own application infrastructure in the EU -
                  document data is not sent to a third party for embedding. Language-model calls
                  (query understanding, reranking and answer generation) go to an inference provider
                  inside the EU:
                </p>
                <BulletList
                  items={[
                    <>
                      <strong className="text-[var(--ink)]">Self-hosted embeddings:</strong> vectors
                      are computed on the same EU host as the application (Finland) and stored in our
                      EU database
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">EU model inference:</strong> query
                      understanding, reranking and answer generation call a language-model inference
                      provider in the EU (region eu-south1)
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">Secure API communication:</strong> all
                      data sent to the inference provider is encrypted in transit using TLS
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">No model training:</strong> your data is
                      never used to train AI models
                    </>,
                    <>
                      <strong className="text-[var(--ink)]">Temporary processing only:</strong> only
                      the document passages needed for a single request are sent with it
                    </>,
                  ]}
                />
              </div>
            </div>
          </section>

          <section>
            <h2 className="t-h2 mb-6">Security monitoring and incident response</h2>
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <h3 className="t-h4 mb-3">Continuous monitoring</h3>
                <p className="t-body-s mb-3">
                  We maintain 24/7 security monitoring to detect and respond to potential threats:
                </p>
                <CheckList
                  items={[
                    "Real-time threat detection",
                    "Anomaly detection and alerting",
                    "Access logging and audit trails",
                    "Intrusion detection systems",
                    "Regular security scans and audits",
                  ]}
                />
              </div>
              <div>
                <h3 className="t-h4 mb-3">Incident response</h3>
                <p className="t-body-s mb-3">In the unlikely event of a security incident:</p>
                <CheckList
                  items={[
                    "Immediate incident containment and mitigation",
                    "Notification to supervisory authority within 72 hours (GDPR requirement)",
                    "User notification if high risk to rights and freedoms",
                    "Forensic analysis and root cause investigation",
                    "Implementation of corrective measures",
                  ]}
                />
              </div>
            </div>
          </section>

          <section>
            <h2 className="t-h2 mb-6">Third-party service providers</h2>
            <p className="t-body-s mb-6">
              We carefully select and vet all third-party service providers to ensure they meet our
              security and privacy standards. All processors are bound by Data Processing
              Agreements (DPAs) as required by GDPR.
            </p>
            <div className="overflow-x-auto rounded-surface border border-[var(--card-edge)] bg-[var(--card)] px-4 [box-shadow:var(--inner),var(--shadow-s)]">
              <table className="min-w-full">
                <thead>
                  <tr className="border-b border-[var(--edge)]">
                    <th className="t-label py-2 pr-4 text-left">Service Provider</th>
                    <th className="t-label py-2 pr-4 text-left">Purpose</th>
                    <th className="t-label py-2 pr-4 text-left">Data Location</th>
                    <th className="t-label py-2 text-left">Compliance</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-[var(--card-hair)]">
                    <td className="t-body-s py-3 pr-4 text-[var(--ink)]">Cloud Infrastructure</td>
                    <td className="t-body-s py-3 pr-4">Database, Auth, Storage</td>
                    <td className="t-body-s py-3 pr-4">Finland (EU)</td>
                    <td className="t-body-s py-3">SOC 2, ISO 27001, GDPR</td>
                  </tr>
                  <tr className="border-b border-[var(--card-hair)]">
                    <td className="t-body-s py-3 pr-4 text-[var(--ink)]">Application Hosting</td>
                    <td className="t-body-s py-3 pr-4">Web Application, embedding service</td>
                    <td className="t-body-s py-3 pr-4">Finland (EU)</td>
                    <td className="t-body-s py-3">SOC 2 Type II, ISO 27001, GDPR</td>
                  </tr>
                  <tr className="border-b border-[var(--card-hair)]">
                    <td className="t-body-s py-3 pr-4 text-[var(--ink)]">AI Processing Services</td>
                    <td className="t-body-s py-3 pr-4">Vector Embeddings (self-hosted)</td>
                    <td className="t-body-s py-3 pr-4">Finland (EU), same host as the application</td>
                    <td className="t-body-s py-3">GDPR, no third party involved</td>
                  </tr>
                  <tr>
                    <td className="t-body-s py-3 pr-4 text-[var(--ink)]">
                      Language Model Inference (Nebius)
                    </td>
                    <td className="t-body-s py-3 pr-4">
                      Query understanding, reranking, answer generation
                    </td>
                    <td className="t-body-s py-3 pr-4">EU (region eu-south1)</td>
                    <td className="t-body-s py-3">GDPR</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="t-caption mt-3">
              Embeddings are computed by our own service on the application host in Finland and
              stored in our EU database; no document data leaves the EU for embedding. The remaining
              external processor is the language-model provider, which serves query understanding,
              reranking and answer generation from an EU region (eu-south1). Data is sent per request
              for that request only and is never used to train models.
            </p>
          </section>

          <section>
            <h2 className="t-h2 mb-6">Data portability and user control</h2>
            <Card className="p-6">
              <h3 className="t-h4 mb-3">No vendor lock-in</h3>
              <p className="t-body mb-4">
                Unlike other platforms, awRAG is built on the principle of data freedom. You
                maintain full control over your data at all times:
              </p>
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <h4 className="t-h4 mb-2">Export your data</h4>
                  <CheckList
                    items={[
                      "Download all your documents anytime",
                      "Export vector embeddings in standard formats",
                      "Access query history and conversation logs",
                      "Machine-readable data formats (JSON, CSV)",
                    ]}
                  />
                </div>
                <div>
                  <h4 className="t-h4 mb-2">Delete your data</h4>
                  <CheckList
                    items={[
                      "Delete individual documents or entire projects",
                      "Request complete account deletion (GDPR right to erasure)",
                      "Data deletion within 90 days of request",
                      "Permanent deletion from backups",
                    ]}
                  />
                </div>
              </div>
            </Card>
          </section>

          <section>
            <h2 className="t-h2 mb-6">Responsible disclosure</h2>
            <p className="t-body-s mb-4">
              We take security vulnerabilities seriously and appreciate the security research
              community&apos;s efforts to keep awRAG secure.
            </p>
            <Card className="p-6">
              <h3 className="t-h4 mb-3">Report a security vulnerability</h3>
              <p className="t-body-s mb-3">
                If you discover a security vulnerability in awRAG, please report it responsibly:
              </p>
              <BulletList
                items={[
                  <>
                    Email us at{" "}
                    <a href="mailto:contact@awrag.io" className="text-[var(--accent-text)] hover:underline">
                      contact@awrag.io
                    </a>{" "}
                    with &quot;Security Vulnerability&quot; in the subject line
                  </>,
                  "Provide detailed information about the vulnerability and steps to reproduce",
                  "Allow us reasonable time to address the issue before public disclosure",
                  "We commit to acknowledging your report within 48 hours",
                ]}
              />
              <p className="t-caption mt-4">
                We do not currently offer a bug bounty program, but we deeply appreciate responsible
                disclosure and will acknowledge security researchers who help keep awRAG secure.
              </p>
            </Card>
          </section>

          <section>
            <h2 className="t-h2 mb-6">Contact our security team</h2>
            <p className="t-body-s mb-4">
              For security-related questions, concerns, or to request our Data Processing Agreement
              (DPA), please contact:
            </p>
            <p className="t-body-s">
              <strong className="text-[var(--ink)]">awRAG.io, Security and Compliance</strong>
              <br />
              Muhammed Alp
              <br />
              Gelderblomstr 73, 47138 Duisburg, Germany
              <br />
              Email:{" "}
              <a href="mailto:contact@awrag.io" className="text-[var(--accent-text)] hover:underline">
                contact@awrag.io
              </a>
            </p>
          </section>
        </div>

        <div className="mt-12 border-t border-[var(--card-hair)] pt-8">
          <p className="t-caption text-center">
            Last updated: November 1, 2025 |{" "}
            <Link href="/privacy-policy" className="text-[var(--accent-text)] hover:underline">
              Privacy Policy
            </Link>{" "}
            |{" "}
            <Link href="/terms-of-service" className="text-[var(--accent-text)] hover:underline">
              Terms of Service
            </Link>{" "}
            |{" "}
            <Link href="/cookie-policy" className="text-[var(--accent-text)] hover:underline">
              Cookie Policy
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
