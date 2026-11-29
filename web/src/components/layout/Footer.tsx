import type { ReactNode } from "react";
import { Link } from "react-router";
import { useSignOut, useUser } from "../../features/auth/hooks/useUser";
import { useT } from "../../i18n/i18n";
import LanguageSelect from "./LanguageSelect";

/*
 * Look: a frosted, see-through band in the site's grey (Apple-style), not a solid block.
 * Colors are chosen for contrast on that band: gray-600 on light grey and gray-400 on the
 * dark band are both about 7:1 (WCAG AA asks for 4.5:1), black/white for the headings.
 */
const linkClass = "text-xs text-gray-600 transition-colors hover:text-black dark:text-gray-400 dark:hover:text-white md:text-sm";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    // mx-2 on phones: with mx-4 the three columns were wider than a phone screen.
    <div className="mx-2 text-center md:mx-4">
      <h2 className="mb-3 text-[11px] font-bold uppercase tracking-widest text-black dark:text-white">{title}</h2>
      <ul className="space-y-2">{children}</ul>
    </div>
  );
}

export default function Footer() {
  const { data: user } = useUser();
  const { mutate: signOut } = useSignOut();
  const { t } = useT();

  return (
    // bg-…/70 + backdrop-blur: translucent glass over the page's own background. The hairline
    // on top separates it from the content without a heavy color change.
    <footer className="w-full border-t border-black/5 bg-surface/70 px-2 pb-4 pt-10 backdrop-blur-xl transition-colors duration-200 dark:border-white/10 dark:bg-raised-dark/60">
      <div className="mx-auto max-w-7xl">
        <div className="flex items-start justify-around">
          <Column title={t("footer.explore")}>
            <li>
              <Link to="/" className={linkClass}>
                {t("footer.allGroups")}
              </Link>
            </li>
            <li>
              <Link to="/create" className={linkClass}>
                {t("footer.createGroup")}
              </Link>
            </li>
          </Column>

          <div className="text-center">
            <Link to="/" className="mb-2 block text-xl font-extrabold tracking-tighter text-black transition-opacity hover:opacity-70 dark:text-white sm:text-2xl md:text-3xl">
              UrConnections
            </Link>
            <p className="mx-auto max-w-xs text-xs leading-relaxed text-gray-600 dark:text-gray-400">
              {t("footer.tagline")}
            </p>
          </div>

          <Column title={t("footer.account")}>
            {user ? (
              <>
                <li>
                  <Link to="/profile" className={linkClass}>
                    {t("footer.profile")}
                  </Link>
                </li>
                <li>
                  <button onClick={() => signOut()} className={linkClass}>
                    {t("footer.signOut")}
                  </button>
                </li>
              </>
            ) : (
              <>
                <li>
                  <Link to="/login" className={linkClass}>
                    {t("footer.signIn")}
                  </Link>
                </li>
                <li>
                  <Link to="/signup" className={linkClass}>
                    {t("footer.register")}
                  </Link>
                </li>
              </>
            )}
          </Column>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-black/5 pt-4 dark:border-white/10 md:flex-row">
          <p className="text-xs text-gray-500 dark:text-gray-400">{t("footer.copyright", { year: 2026 })}</p>
          <LanguageSelect />
        </div>
      </div>
    </footer>
  );
}
