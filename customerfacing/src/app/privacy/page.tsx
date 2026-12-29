import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocumentHeader } from "@/components/legal/legal-document-header";
import { LegalProse } from "@/components/legal/legal-prose";
import { SiteFooter } from "@/components/marketing/site-footer";

export const metadata: Metadata = {
  title: "Privacy Policy — Salio",
  description: "Draft policy describing how Salio collects and handles data.",
};

export default function PrivacyPage() {
  return (
    <div className="flex min-h-full flex-col bg-background">
      <LegalDocumentHeader
        title="Privacy Policy"
        description="How Salio collects, uses, and protects data. Draft prepared 29 December 2026 — not yet reviewed by counsel or in effect."
      />

      <LegalProse>
        <section>
          <h2>1. Scope</h2>
          <p>
            This Policy covers two kinds of data: <strong>Account Data</strong>{" "}
            (information about you and your business as a Salio Customer)
            and <strong>Customer Data</strong> (records your business enters
            into Salio about your own customers — e.g. a credit balance or
            purchase history). For Account Data, we act as the data
            controller. For Customer Data, your business is the controller
            and we act as a data processor acting on your instructions,
            consistent with how a point-of-sale system is actually used.
          </p>
        </section>

        <section>
          <h2>2. Data we collect</h2>
          <p>We collect:</p>
          <ul>
            <li>
              <strong>Account Data:</strong> business name, owner/staff
              names, email, phone number, and role within your company;
            </li>
            <li>
              <strong>Transaction Data:</strong> sales, payments, inventory,
              staff commission, and till-reconciliation records you create
              while using the Service;
            </li>
            <li>
              <strong>Customer Data:</strong> information your business
              chooses to record about its own customers, such as names,
              phone numbers, and credit balances;
            </li>
            <li>
              <strong>Usage and device data:</strong> log data, IP address,
              browser type, and similar technical information collected
              automatically when you use the Service.
            </li>
          </ul>
        </section>

        <section>
          <h2>3. How we use data</h2>
          <p>We use data to:</p>
          <ul>
            <li>Operate the Service — process sales, payments, and reconciliation;</li>
            <li>Provide customer support and respond to requests;</li>
            <li>Maintain security, detect fraud, and prevent abuse;</li>
            <li>Improve and develop the Service;</li>
            <li>Comply with legal obligations.</li>
          </ul>
          <p>
            We do not sell Account Data or Customer Data to third parties.
          </p>
        </section>

        <section>
          <h2>4. Who we share data with</h2>
          <p>
            We share data with service providers who help us operate Salio
            — for example, hosting, email delivery, and authentication
            providers — under agreements that limit their use of it to
            providing those services to us. We may also disclose data where
            required by law or to protect the rights, safety, or property of
            Salio, our Customers, or others.
          </p>
        </section>

        <section>
          <h2>5. Data retention</h2>
          <p>
            We retain Account Data and Customer Data for as long as your
            account is active, and for a reasonable period after closure to
            meet legal, accounting, or dispute-resolution needs. Exact
            retention periods are still being finalized and will be
            specified here before this Policy takes effect.
          </p>
        </section>

        <section>
          <h2>6. Security</h2>
          <p>
            We use reasonable technical and organizational measures to
            protect data against unauthorized access, loss, or misuse. No
            method of transmission or storage is completely secure, and we
            cannot guarantee absolute security.
          </p>
        </section>

        <section>
          <h2>7. Your rights</h2>
          <p>
            Depending on applicable law (for example, Kenya&apos;s Data
            Protection Act, 2019, given Salio&apos;s stated market — to be
            confirmed for your specific jurisdiction), you may have the
            right to access, correct, delete, or export your Account Data,
            and to object to or restrict certain processing. To exercise
            these rights, contact us at{" "}
            <strong>[privacy contact email]</strong>. Requests about
            Customer Data (your own customers&apos; records) should be
            directed to the business that collected it, since that business
            controls that data.
          </p>
        </section>

        <section>
          <h2>8. Cookies and local storage</h2>
          <p>
            We use essential cookies and browser storage to keep you signed
            in and remember basic preferences. We do not currently use
            third-party advertising or tracking cookies. This section will
            be expanded into a full cookie policy if that changes.
          </p>
        </section>

        <section>
          <h2>9. Children&apos;s privacy</h2>
          <p>
            Salio is a business tool and is not directed to, or knowingly
            used by, children. We do not knowingly collect data from
            children.
          </p>
        </section>

        <section>
          <h2>10. Changes to this Policy</h2>
          <p>
            We may update this Policy as the Service develops. We will post
            the updated version here with a new effective date.
          </p>
        </section>

        <section>
          <h2>11. Contact</h2>
          <p>
            Questions about this Policy: <strong>[privacy contact email]</strong>.
            See also our <Link href="/terms">Terms of Service</Link>.
          </p>
        </section>
      </LegalProse>

      <SiteFooter />
    </div>
  );
}
