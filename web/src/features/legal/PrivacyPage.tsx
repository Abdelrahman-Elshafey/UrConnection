import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "../../components/ui/cx";
import { glassPanel } from "../../components/ui/glass";
import { PageHero } from "../../components/ui/PageHero";
import { useT } from "../../i18n/i18n";
import { pageTitle } from "../../lib/pageTitle";
import { CONTACT_EMAIL, OPERATOR, PRIVACY_TEXT, SECTION_KEYS, UPDATED } from "./privacyText";

const linkClass = "font-semibold text-accent hover:underline";

/** A sentence with "{email}" as a mail link and "{operator}" as the name. */
function Filled({ text }: { text: string }) {
  const parts: ReactNode[] = text.split(/(\{email\}|\{operator\})/).map((part, i) =>
    part === "{email}" ? (
      <a key={i} href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
        {CONTACT_EMAIL}
      </a>
    ) : part === "{operator}" ? (
      <Fragment key={i}>{OPERATOR}</Fragment>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
  return <>{parts}</>;
}

/**
 * /privacy: what the site stores, why, for how long, and who else sees it (audit S19, GDPR
 * art. 13). Public, no loader. The text lives in privacyText.ts, in this page's own chunk.
 */
export default function PrivacyPage() {
  const { t, locale } = useT();
  const text = PRIVACY_TEXT[locale];
  // "T12:00" keeps the day the same in every time zone.
  const date = new Date(`${UPDATED}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="min-h-screen px-6 py-10">
      <title>{pageTitle(text.tabTitle)}</title>
      <div className="mx-auto max-w-3xl">
        <PageHero lead={text.heroLead} accent={text.heroAccent} intro={text.intro} className="mb-4" />
        <p className="mb-10 text-sm text-gray-500 dark:text-gray-400">{text.updated.replace("{date}", date)}</p>

        <div className={cx("space-y-10 rounded-[40px] p-10 md:p-16", glassPanel)}>
          {SECTION_KEYS.map((key) => {
            const section = text.sections[key];
            return (
              <section key={key} aria-labelledby={`privacy-${key}`}>
                <h2 id={`privacy-${key}`} className="mb-3 text-xl font-bold tracking-tight text-ink dark:text-ink-dark">
                  {section.heading}
                </h2>
                <div className="space-y-3 leading-relaxed text-gray-600 dark:text-gray-300">
                  {section.paragraphs?.map((p) => (
                    <p key={p}>
                      <Filled text={p} />
                    </p>
                  ))}
                  {section.items && (
                    <ul className="list-disc space-y-2 pl-5 marker:text-gray-400">
                      {section.items.map((item) => (
                        <li key={item}>
                          <Filled text={item} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {key === "rights" && (
                    <p>
                      <Link to="/profile" className={linkClass}>
                        {text.profileLink}
                      </Link>
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        <p className="mt-10 text-center text-sm text-gray-500 dark:text-gray-400">
          <Link to="/" className={linkClass}>
            {t("common.returnHome")}
          </Link>
        </p>
      </div>
    </div>
  );
}
