import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Cookie Policy | awRAG",
  description: "Learn about how awRAG uses cookies and similar technologies in compliance with GDPR.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const cookieLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Cookie Policy",
  url: `${SITE_URL}/cookie-policy`,
  lastReviewed: "2025-11-01",
  publisher: { "@id": ORG_ID },
};

export default function CookiePolicyPage() {
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={cookieLd} />
      <div className="container mx-auto max-w-3xl px-4 py-12">
        <Link href="/">
          <Button variant="ghost" size="sm" className="mb-8">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Home
          </Button>
        </Link>

        <h1 className="t-h1 mb-4">Cookie Policy</h1>
        <p className="t-caption mb-8">
          Effective Date: November 1, 2025 | Last Updated: November 1, 2025
        </p>

        {/* Rechtstext-Regel (2.3): 68ch Mass, Trennung erlaubt, kein Ueberlauf bei 360 px */}
        <div className="max-w-[68ch] [hyphens:auto] [overflow-wrap:anywhere]">
          <section className="mb-8">
            <h2 className="t-h2 mb-4">1. Introduction</h2>
            <p className="t-body mb-4">
              This Cookie Policy explains how awRAG.io ("awRAG," "we," "us," or "our") uses cookies and similar tracking technologies on our universal RAG-as-a-Service platform. This policy should be read in conjunction with our <Link href="/privacy-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Privacy Policy</Link>.
            </p>
            <p className="t-body mb-4">
              We are committed to transparency and GDPR compliance in our use of cookies. We only use essential cookies necessary for platform functionality and will always obtain your explicit consent before using any non-essential cookies.
            </p>
            <p className="t-body mb-4">
              <strong>Contact Information:</strong><br />
              awRAG.io - Owned and operated By Muhammed Alp<br />
              Gelderblomstr 73, 47138 Duisburg, Germany<br />
              Email: <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a>
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">2. What Are Cookies?</h2>
            <p className="t-body mb-4">
              Cookies are small text files that are stored on your device (computer, tablet, or mobile phone) when you visit a website. Cookies allow websites to recognize your device, remember your preferences, and provide essential functionality.
            </p>
            <p className="t-body mb-4">
              Cookies can be "session cookies" (temporary, deleted when you close your browser) or "persistent cookies" (remain on your device for a set period or until you delete them).
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">3. How We Use Cookies</h2>
            <p className="t-body mb-4">
              awRAG uses cookies for the following purposes:
            </p>

            <div className="mb-6">
              <h3 className="t-h3 mb-3">3.1 Essential Cookies (Strictly Necessary)</h3>
              <p className="t-body mb-3">
                These cookies are necessary for the Platform to function properly and cannot be disabled without significantly impacting your ability to use the service. Under GDPR, we do not need your consent to use essential cookies.
              </p>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr>
                      <th className="t-label border-b border-[var(--edge)] px-3 py-2 text-left">Cookie Name</th>
                      <th className="t-label border-b border-[var(--edge)] px-3 py-2 text-left">Purpose</th>
                      <th className="t-label border-b border-[var(--edge)] px-3 py-2 text-left">Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">sb-access-token</td>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">User authentication and session management</td>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">Session (expires on browser close)</td>
                    </tr>
                    <tr>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">sb-refresh-token</td>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">Maintains user session across visits</td>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">7 days</td>
                    </tr>
                    <tr>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">CSRF-token</td>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">Security - prevents cross-site request forgery attacks</td>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">Session</td>
                    </tr>
                    <tr>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">theme-preference</td>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">Remembers your dark/light mode preference</td>
                      <td className="border-b border-[var(--card-hair)] px-3 py-[14px]">1 year</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mb-6">
              <h3 className="t-h3 mb-3">3.2 Analytics Cookies (Non-Essential)</h3>
              <div className="rounded-block border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] bg-[var(--tile)] p-4 mb-4">
                <p className="t-h4 mb-2">Current status: no analytics cookies used</p>
                <p className="t-small">
                  awRAG currently does not use any analytics or tracking cookies. We prioritize your privacy and only use essential cookies for platform functionality.
                </p>
              </div>
              <p className="t-body mb-3">
                In the future, if we implement analytics to improve the Platform, we will:
              </p>
              <ul className="t-body list-disc pl-6 mb-4 space-y-2">
                <li>Request your explicit consent before setting any analytics cookies</li>
                <li>Provide a clear cookie consent banner with granular controls</li>
                <li>Use privacy-respecting analytics tools (e.g., Plausible, Fathom) that anonymize data</li>
                <li>Allow you to opt out at any time through cookie preferences</li>
                <li>Update this Cookie Policy with details about the specific cookies used</li>
              </ul>
            </div>

            <div className="mb-6">
              <h3 className="t-h3 mb-3">3.3 Marketing Cookies (Non-Essential)</h3>
              <div className="rounded-block border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] bg-[var(--tile)] p-4 mb-4">
                <p className="t-h4 mb-2">No marketing cookies used</p>
                <p className="t-small">
                  awRAG does not use marketing, advertising, or third-party tracking cookies. We do not share your data with advertisers or use cookies to track you across other websites.
                </p>
              </div>
            </div>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">4. GDPR Compliance & Cookie Consent</h2>
            <p className="t-body mb-4">
              Under the General Data Protection Regulation (GDPR) and the ePrivacy Directive, we are required to:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><strong>Obtain Explicit Consent:</strong> We must obtain your explicit, informed consent before setting non-essential cookies (analytics, marketing)</li>
              <li><strong>Provide Clear Information:</strong> We must clearly explain what cookies we use, why we use them, and how long they last</li>
              <li><strong>Allow Granular Control:</strong> You must be able to accept or reject different categories of cookies separately</li>
              <li><strong>Respect Opt-Out:</strong> You must be able to withdraw consent and delete cookies at any time</li>
              <li><strong>Block Before Consent:</strong> Non-essential cookies must not be set until you provide consent</li>
            </ul>

            <p className="t-body mb-4">
              <strong>Current Implementation:</strong> Since we only use essential cookies, no consent banner is currently required. If we introduce non-essential cookies in the future, we will implement a GDPR-compliant cookie consent mechanism before doing so.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">5. Third-Party Cookies</h2>
            <p className="t-body mb-4">
              <strong>Supabase Authentication:</strong> Our authentication system (Supabase) uses cookies to manage user sessions. These are essential cookies necessary for you to log in and use the Platform. Supabase's privacy practices are detailed in their <a href="https://supabase.com/privacy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
            </p>
            <p className="t-body mb-4">
              <strong>Payment Processor:</strong> When you make a payment, our third-party payment provider may set cookies to process your transaction securely. These cookies are controlled by the payment provider and are covered by their privacy policy.
            </p>
            <p className="t-body mb-4">
              <strong>No Third-Party Tracking:</strong> We do not allow third-party advertising networks, social media platforms, or analytics providers to set cookies on our Platform for tracking purposes.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">6. Managing Cookie Preferences</h2>
            <p className="t-body mb-4">
              You have several options for managing cookies:
            </p>

            <div className="mb-6">
              <h3 className="t-h3 mb-3">6.1 Browser Settings</h3>
              <p className="t-body mb-3">
                Most web browsers allow you to control cookies through their settings. You can:
              </p>
              <ul className="t-body list-disc pl-6 mb-4 space-y-2">
                <li>View and delete cookies stored on your device</li>
                <li>Block all cookies (note: this will prevent you from using the Platform)</li>
                <li>Block third-party cookies while allowing first-party cookies</li>
                <li>Set your browser to notify you when cookies are being set</li>
              </ul>
              <p className="t-body mb-3">
                Browser-specific cookie management guides:
              </p>
              <ul className="t-body list-disc pl-6 mb-4 space-y-1">
                <li><a href="https://support.google.com/chrome/answer/95647" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline" target="_blank" rel="noopener noreferrer">Google Chrome</a></li>
                <li><a href="https://support.mozilla.org/en-US/kb/enhanced-tracking-protection-firefox-desktop" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline" target="_blank" rel="noopener noreferrer">Mozilla Firefox</a></li>
                <li><a href="https://support.apple.com/guide/safari/manage-cookies-sfri11471/mac" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline" target="_blank" rel="noopener noreferrer">Safari</a></li>
                <li><a href="https://support.microsoft.com/en-us/microsoft-edge/delete-cookies-in-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a29ae09" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline" target="_blank" rel="noopener noreferrer">Microsoft Edge</a></li>
              </ul>
            </div>

            <div className="mb-6">
              <h3 className="t-h3 mb-3">6.2 Cookie Preferences (Future Feature)</h3>
              <p className="t-body mb-3">
                If we introduce non-essential cookies, we will provide a cookie preference center where you can:
              </p>
              <ul className="t-body list-disc pl-6 mb-4 space-y-2">
                <li>View all cookies we use with detailed descriptions</li>
                <li>Accept or reject cookie categories individually</li>
                <li>Change your preferences at any time</li>
                <li>Access your cookie settings from any page</li>
              </ul>
            </div>

            <div className="mb-6">
              <h3 className="t-h3 mb-3">6.3 Impact of Blocking Cookies</h3>
              <div className="rounded-block border border-[var(--warning)] bg-[var(--warning-soft)] p-4">
                <p className="t-h4 mb-2">Important notice</p>
                <p className="t-small">
                  If you block or delete essential cookies, you will not be able to log in or use the Platform. Essential cookies are strictly necessary for authentication, session management, and security.
                </p>
              </div>
            </div>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">7. Do Not Track (DNT) Signals</h2>
            <p className="t-body mb-4">
              Some web browsers include a "Do Not Track" (DNT) feature that signals to websites that you do not want to be tracked across websites. Since we do not use tracking or analytics cookies, DNT signals do not affect your experience on our Platform.
            </p>
            <p className="t-body mb-4">
              If we introduce analytics in the future, we will honor DNT signals and not set analytics cookies for users with DNT enabled.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">8. Local Storage & Session Storage</h2>
            <p className="t-body mb-4">
              In addition to cookies, we use browser local storage and session storage to:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Store user preferences (e.g., theme selection, UI settings)</li>
              <li>Cache application data for improved performance</li>
              <li>Temporarily store form data to prevent data loss</li>
            </ul>
            <p className="t-body mb-4">
              Like essential cookies, local storage is necessary for Platform functionality. You can clear local storage through your browser settings (Developer Tools → Application → Local Storage).
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">9. Updates to This Cookie Policy</h2>
            <p className="t-body mb-4">
              We may update this Cookie Policy from time to time to reflect changes in our use of cookies, legal requirements, or platform features. When we make material changes, we will:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li>Update the "Last Updated" date at the top of this policy</li>
              <li>Notify you via email or through a prominent notice on the Platform</li>
              <li>Request new consent if we introduce new cookie categories</li>
            </ul>
            <p className="t-body mb-4">
              We encourage you to review this Cookie Policy periodically to stay informed about how we use cookies.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">10. Contact Us</h2>
            <p className="t-body mb-4">
              If you have questions or concerns about our use of cookies, please contact us:
            </p>
            <p className="t-body mb-4">
              <strong>awRAG.io - Cookie Policy Inquiries</strong><br />
              Muhammed Alp<br />
              Gelderblomstr 73, 47138 Duisburg, Germany<br />
              Email: <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">contact@awrag.io</a>
            </p>
          </section>

          <section className="mb-8">
            <h2 className="t-h2 mb-4">11. Additional Resources</h2>
            <p className="t-body mb-4">
              For more information about cookies and privacy, visit:
            </p>
            <ul className="t-body list-disc pl-6 mb-4 space-y-2">
              <li><a href="https://www.allaboutcookies.org/" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline" target="_blank" rel="noopener noreferrer">All About Cookies</a> - General information about cookies</li>
              <li><a href="https://ec.europa.eu/info/law/law-topic/data-protection_en" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline" target="_blank" rel="noopener noreferrer">European Commission - Data Protection</a> - GDPR information</li>
              <li><a href="https://www.youronlinechoices.eu/" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline" target="_blank" rel="noopener noreferrer">Your Online Choices</a> - Opt out of behavioral advertising</li>
            </ul>
          </section>
        </div>

        <div className="mt-12 border-t border-[var(--card-hair)] pt-8">
          <p className="t-caption text-center">
            Last Updated: November 1, 2025 | <Link href="/privacy-policy" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Privacy Policy</Link> | <Link href="/terms-of-service" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Terms of Service</Link> | <Link href="/security" className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline">Security & Compliance</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
