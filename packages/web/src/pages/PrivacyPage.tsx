import { PublicNav } from "../components/PublicNav";
import { Footer } from "../components/Footer";
import { useT } from "../i18n";
import { useSeo } from "../hooks/useSeo";
import { ShieldIcon } from "../components/Icons";

const LAST_UPDATED = "2 July 2026";

export function PrivacyPage() {
  const t = useT();
  useSeo({
    title: "Privacy Policy | Guard Mail",
    description:
      "How AI Guard Mail collects, uses, stores, and protects your data — including email content, account information, security scanning, and your rights.",
    path: "/privacy",
  });

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 relative">
      <div className="hero-bg" />
      <div className="relative z-10">
        <PublicNav />

        <main className="max-w-3xl mx-auto px-6 py-12">
          <div className="space-y-8 fade-up">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <ShieldIcon size={28} className="text-blue-400" />
                <h1 className="text-3xl font-bold">{t('legal.privacyTitle')}</h1>
              </div>
              <p className="text-gray-400 text-sm">
                Last updated: {LAST_UPDATED}
              </p>
              <p className="text-gray-400 text-sm mt-4 italic">
                {t('legal.englishOnlyNote')}
              </p>
              <p className="text-gray-400 leading-relaxed mt-4">
                AI Guard Mail (&ldquo;we&rdquo;, &ldquo;us&rdquo;) operates the
                secure email service at aiguard.email. This policy explains what
                data we collect, why we collect it, how long we keep it, and the
                rights you have over it.
              </p>
            </div>

            <Section title="1. Data we collect">
              <ul className="list-disc list-outside ml-5 space-y-2">
                <li>
                  <strong>Account data:</strong> username, recovery email
                  address, hashed password, and subscription tier. We do not
                  store passwords in plaintext.
                </li>
                <li>
                  <strong>Email content:</strong> the subject, sender, recipients,
                  body, and attachments of emails sent to and from your
                  Guardmail address. This is the core of the service — without
                  it we cannot deliver, filter, or scan your mail.
                </li>
                <li>
                  <strong>Security scan metadata:</strong> verdicts produced by
                  LLM Guard, ClamAV, and the spam filter for each message. These
                  are stored alongside the email so you can see why a message
                  was flagged.
                </li>
                <li>
                  <strong>Usage and billing data:</strong> send counts against
                  your tier quota, Stripe checkout identifiers, and basic
                  request logs (timestamps, IP, status codes) for rate limiting
                  and abuse prevention.
                </li>
              </ul>
            </Section>

            <Section title="2. Why we process your data">
              <p className="leading-relaxed">
                To provide the email service you signed up for: delivering and
                storing mail, scanning inbound and outbound messages for prompt
                injection and malware, filtering spam, and enforcing quota. We
                also process data to comply with legal obligations and to keep
                the service secure.
              </p>
            </Section>

            <Section title="3. Security scanning (LLM Guard & ClamAV)">
              <p className="leading-relaxed">
                Every inbound message, and every outbound message when outbound
                scanning is enabled, is analysed by LLM Guard for prompt
                injection and toxicity, and by ClamAV for malware. Scan verdicts
                are persisted with the email. When an email is shared with an
                MCP client (such as an AI agent), quarantined content is
                redacted so the original payload never reaches the agent&rsquo;s
                context window. Unscanned emails are withheld from MCP
                consumers until scanning completes.
              </p>
            </Section>

            <Section title="4. Data retention">
              <ul className="list-disc list-outside ml-5 space-y-2">
                <li>
                  Emails and attachments are retained for the life of your
                  account unless you delete them.
                </li>
                <li>
                  Deleted emails are purged from the database and object store
                  within 30 days.
                </li>
                <li>
                  Request logs are retained for up to 90 days for security and
                  abuse investigation.
                </li>
                <li>
                  On account deletion, all personal data is removed within 30
                  days.
                </li>
              </ul>
            </Section>

            <Section title="5. Data sharing">
              <p className="leading-relaxed">
                We do not sell your data. We share the minimum necessary with
                our infrastructure and delivery providers: a hosting platform
                (Railway), a database (PostgreSQL), an email delivery provider
                (Resend), and a payments provider (Stripe). Each processor is
                bound by appropriate data-protection terms. Your email content
                is never shared with third-party AI training services.
              </p>
            </Section>

            <Section title="6. International transfers">
              <p className="leading-relaxed">
                Your data may be processed in the United Kingdom and the
              European Economic Area. Where data is transferred outside these
              regions, we rely on Standard Contractual Clauses or an
              equivalent transfer mechanism.
              </p>
            </Section>

            <Section title="7. Your rights">
              <p className="leading-relaxed">
                Under UK GDPR / EU GDPR you have the right to access, rectify,
                erase, restrict, or port your personal data, and to object to
                certain processing. To exercise any of these rights, email
                {" "}<a href="mailto:help@aiguard.email" className="text-blue-400 underline">help@aiguard.email</a>.
                You also have the right to lodge a complaint with the
                Information Commissioner&rsquo;s Office (ICO).
              </p>
            </Section>

            <Section title="8. Children">
              <p className="leading-relaxed">
                Guardmail is not directed at children under 13 and we do not
                knowingly collect their data. Marketing to under-13s is
                prohibited on our ChatGPT app listing.
              </p>
            </Section>

            <Section title="9. Changes to this policy">
              <p className="leading-relaxed">
                We will update this page when the policy changes. Material
                changes will be notified via email to your registered address.
                Continued use after a change constitutes acceptance.
              </p>
            </Section>

            <Section title="10. Contact">
              <p className="leading-relaxed">
                Questions about this policy or your data? Email
                {" "}<a href="mailto:help@aiguard.email" className="text-blue-400 underline">help@aiguard.email</a>{" "}
                or see our{" "}
                <a href="/terms" className="text-blue-400 underline">Terms of Service</a>.
              </p>
            </Section>
          </div>
        </main>

        <Footer />
      </div>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="text-gray-400 text-sm leading-relaxed space-y-2">
        {children}
      </div>
    </section>
  );
}