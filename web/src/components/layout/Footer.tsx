import { Link } from "react-router";
import { useSignOut, useUser } from "../../features/auth/hooks/useUser";
import { useT } from "../../i18n/i18n";
import LanguageSelect from "./LanguageSelect";

/*
 * A compact footer: one row (logo · links · language) and a small copyright line, about
 * 110 px on a desktop. With a handful of links, columns with headings and a tagline only add
 * height between the content and the end of the page.
 *
 * Colors, easy on the eyes: no pure black or white on the band (gray-900 / gray-100 for the
 * logo) and links in gray-600 / gray-400, about 7:1 contrast in both themes (WCAG AA asks
 * for 4.5:1). Hover brings a link to full strength.
 */
const linkClass = "text-sm text-gray-600 transition-colors hover:text-gray-900 dark:text-gray-400 dark:hover:text-white";

export default function Footer() {
  const { data: user } = useUser();
  const { mutate: signOut } = useSignOut();
  const { t } = useT();

  return (
    // bg-…/70 + backdrop-blur: a translucent tint over the page's own background. The hairline
    // on top separates it from the content without a heavy color change.
    <footer className="w-full border-t border-black/5 bg-surface/70 px-6 py-6 backdrop-blur-xl transition-colors duration-200 dark:border-white/10 dark:bg-raised-dark/60">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 md:flex-row md:justify-between">
        <Link to="/" className="text-lg font-extrabold tracking-tighter text-gray-900 transition-opacity hover:opacity-70 dark:text-gray-100">
          UrConnections
        </Link>

        <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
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
        </ul>

        <LanguageSelect />
      </div>

      <p className="mx-auto mt-4 max-w-7xl text-center text-[11px] text-gray-500 dark:text-gray-400 md:text-left">
        {t("footer.copyright", { year: 2026 })}
      </p>
    </footer>
  );
}
