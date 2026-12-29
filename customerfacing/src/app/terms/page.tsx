import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocumentHeader } from "@/components/legal/legal-document-header";
import { LegalProse } from "@/components/legal/legal-prose";
import { SiteFooter } from "@/components/marketing/site-footer";

export const metadata: Metadata = {
  title: "Terms of Service — Salio",
  description: "Draft terms governing use of the Salio point-of-sale platform.",
};

export default function TermsPage() {
  return (
    <div className="flex min-h-full flex-col bg-background">
      <LegalDocumentHeader
        title="Terms of Service"
        description="These terms govern your use of Salio. Draft prepared 29 December 2026 — not yet reviewed by counsel or in effect."
      />

      <LegalProse>
        <section>
          <h2>1. Acceptance of these Terms</h2>
          <p>
            By creating an account or otherwise using Salio (the
            &ldquo;Service&rdquo;), you agree to these Terms on behalf of
            yourself and, if you are acting for a business, that business
            (the &ldquo;Customer&rdquo;). If you do not agree, do not use the
            Service.
          </p>
        </section>

        <section>
          <h2>2. What Salio is</h2>
          <p>
            Salio is a multi-tenant point-of-sale platform for retail and
            service businesses: sales and payment capture (cash, mobile
            money, and store credit), staff commission tracking, customer
            credit ledgers, inventory, and daily till reconciliation. Salio
            is operated by <strong>[Company Legal Name]</strong>, a company
            incorporated in <strong>[Jurisdiction]</strong> with its
            registered address at <strong>[Registered Address]</strong>.
          </p>
        </section>

        <section>
          <h2>3. Accounts and registration</h2>
          <p>
            You must provide accurate information when creating an account
            and keep your login credentials confidential. You are
            responsible for all activity carried out under your account,
            including by staff you grant access to. Tell us promptly at{" "}
            <strong>[support contact email]</strong> if you suspect
            unauthorized access.
          </p>
        </section>

        <section>
          <h2>4. Acceptable use</h2>
          <p>You agree not to:</p>
          <ul>
            <li>Use the Service for any unlawful purpose, including fraud or money laundering;</li>
            <li>Attempt to access another Customer&apos;s data or accounts without authorization;</li>
            <li>Reverse-engineer, resell, or sublicense the Service except as these Terms allow;</li>
            <li>Interfere with or disrupt the integrity or performance of the Service.</li>
          </ul>
        </section>

        <section>
          <h2>5. Your data and content</h2>
          <p>
            You own the business data you enter into Salio — your sales,
            inventory, staff, and customer records. You grant us a license
            to host, process, and display that data solely to provide and
            improve the Service. See our{" "}
            <Link href="/privacy">Privacy Policy</Link> for how we handle
            data, including data about your own customers.
          </p>
        </section>

        <section>
          <h2>6. Fees and payment</h2>
          <p>
            Pricing is not yet published. Any fees for the Service will be
            set out in an order form, in-app pricing page, or separate
            written agreement at the time you subscribe, and this section
            will be updated accordingly before the Service is billed.
          </p>
        </section>

        <section>
          <h2>7. Intellectual property</h2>
          <p>
            Salio, its logo, and the underlying software are owned by{" "}
            <strong>[Company Legal Name]</strong> or its licensors. These
            Terms do not grant you any rights to our trademarks or branding
            beyond what is needed to use the Service as intended.
          </p>
        </section>

        <section>
          <h2>8. Termination</h2>
          <p>
            You may stop using the Service at any time. We may suspend or
            terminate access for a material breach of these Terms,
            non-payment, or unlawful use, with notice where practicable. On
            termination, you may request an export of your business data
            within a reasonable period, as described in our{" "}
            <Link href="/privacy">Privacy Policy</Link>.
          </p>
        </section>

        <section>
          <h2>9. Disclaimers and limitation of liability</h2>
          <p>
            The Service is provided &ldquo;as is.&rdquo; To the maximum
            extent permitted by law, <strong>[Company Legal Name]</strong>{" "}
            disclaims warranties of any kind and is not liable for indirect,
            incidental, or consequential damages arising from use of the
            Service. Nothing in these Terms excludes liability that cannot
            be excluded under applicable law.
          </p>
        </section>

        <section>
          <h2>10. Governing law</h2>
          <p>
            These Terms are governed by the laws of{" "}
            <strong>[Jurisdiction]</strong>, without regard to conflict-of-law
            principles, subject to final confirmation by legal counsel.
          </p>
        </section>

        <section>
          <h2>11. Changes to these Terms</h2>
          <p>
            We may update these Terms as the Service develops. We will post
            the updated version here with a new effective date; continued
            use after changes take effect constitutes acceptance.
          </p>
        </section>

        <section>
          <h2>12. Contact</h2>
          <p>
            Questions about these Terms: <strong>[support contact email]</strong>.
          </p>
        </section>
      </LegalProse>

      <SiteFooter />
    </div>
  );
}
