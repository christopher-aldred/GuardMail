import { PublicNav } from "../components/PublicNav";
import { Footer } from "../components/Footer";
import { useT } from "../i18n";
import { useSeo } from "../hooks/useSeo";
import { ShieldIcon } from "../components/Icons";

const LAST_UPDATED = "2 July 2026";

export function TermsPage() {
  const t = useT();
  useSeo({
    title: "Terms of Service | Guard Mail",
    description:
      "The terms under which you may use AI Guard Mail, including acceptable use, subscriptions, liability, and termination.",
    path: "/terms",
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
                <h1 className="text-3xl font-bold">{t('legal.termsTitle')}</h1>
              </div>
              <p className="text-gray-400 text-sm">
                Last updated: {LAST_UPDATED}
              </p>
              <p className="text-gray-400 text-sm mt-4 italic">
                {t('legal.englishOnlyNote')}
              </p>
              <p className="text-gray-400 leading-relaxed mt-4">
                These Terms govern your use of AI Guard Mail at aiguard.email.
                By creating an account or using the service you agree to them.
              </p>
            </div>

            <Section title="1. The service">
              <p className="leading-relaxed">
                AI Guard Mail provides a secure email mailbox with LLM Guard
                prompt-injection scanning, ClamAV malware scanning, spam
                filtering, an MCP server for AI-agent access, and a web
                interface. We aim to keep the service available but do not
                guarantee uninterrupted or error-free operation.
              </p>
            </Section>

            <Section title="2. Eligibility">
              <p className="leading-relaxed">
                You must be at least 13 years old and legally able to enter a
                contract. You are responsible for keeping your API key and
                password confidential.
              </p>
            </Section>

            <Section title="3. Acceptable use">
              <ul className="list-disc list-outside ml-5 space-y-2">
                <li>
                  You may not use Guardmail to send spam, phishing, malware, or
                  unlawful content.
                </li>
                <li>
                  You may not attempt to access another user&rsquo;s data,
                  reverse-engineer the service, or disrupt its operation.
                </li>
                <li>
                  You may not use the service for money, cryptocurrency, or
                  investment transfers, or to display advertising, consistent
                  with our ChatGPT app listing.
                </li>
                <li>
                  You are responsible for the content you send and must hold the
                  rights to any third-party material you transmit.
                </li>
              </ul>
            </Section>

            <Section title="4. Subscriptions and billing">
              <p className="leading-relaxed">
                Free, Hobby, Pro, and Custom tiers are billed monthly in GBP via
                Stripe. Tier limits (daily and monthly email counts) are
                enforced automatically. You can cancel at any time; access
                continues until the end of the paid period. Fees are
                non-refundable except where required by law.
              </p>
            </Section>

            <Section title="5. Security scanning">
              <p className="leading-relaxed">
                Inbound messages are always scanned by LLM Guard and ClamAV.
                Outbound scanning is on by default and can be disabled in your
                security settings. Scanning is provided on a best-effort basis
                and does not guarantee that every malicious message will be
                caught. You should not rely solely on Guardmail for security.
              </p>
            </Section>

            <Section title="6. MCP and AI-agent access">
              <p className="leading-relaxed">
                The MCP server exposes your mailbox to AI agents you authorise
                with your API key. You are responsible for the actions of agents
                you connect. Quarantined content is redacted before reaching an
                agent, but you should review tool calls before approving
                sensitive actions.
              </p>
            </Section>

            <Section title="7. Your content">
              <p className="leading-relaxed">
                You retain ownership of your email content. You grant us a
                limited licence to process it solely to operate, secure, and
                improve the service. We do not use your email content to train
                third-party AI models.
              </p>
            </Section>

            <Section title="8. Termination">
              <p className="leading-relaxed">
                You may delete your account at any time. We may suspend or
                terminate accounts that violate these Terms or applicable law.
                On termination, your data is deleted within 30 days unless
                retention is required by law.
              </p>
            </Section>

            <Section title="9. Disclaimer">
              <p className="leading-relaxed">
                The service is provided &ldquo;as is&rdquo; without warranties of
                any kind. We do not warrant that scanning will detect all
                threats or that the service will be error-free.
              </p>
            </Section>

            <Section title="10. Limitation of liability">
              <p className="leading-relaxed">
                To the maximum extent permitted by law, our liability for any
                claim arising from the service is limited to the amount you paid
                in the 12 months preceding the claim. We are not liable for
                indirect or consequential losses.
              </p>
            </Section>

            <Section title="11. Governing law">
              <p className="leading-relaxed">
                These Terms are governed by the laws of England and Wales. Any
                disputes will be resolved in the courts of England, without
                prejudice to your mandatory consumer rights.
              </p>
            </Section>

            <Section title="12. Changes to these Terms">
              <p className="leading-relaxed">
                We may update these Terms by posting changes on this page.
                Material changes will be notified by email. Continued use after
                a change constitutes acceptance.
              </p>
            </Section>

            <Section title="13. Contact">
              <p className="leading-relaxed">
                Questions about these Terms? Email
                {" "}<a href="mailto:help@aiguard.email" className="text-blue-400 underline">help@aiguard.email</a>{" "}
                or see our{" "}
                <a href="/privacy" className="text-blue-400 underline">Privacy Policy</a>.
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