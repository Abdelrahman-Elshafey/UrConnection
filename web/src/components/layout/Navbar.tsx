import { useCallback, useId, useState } from "react";
import { Link, useLocation } from "react-router";
import { FiMenu } from "react-icons/fi";
import { useSignOut, useUser } from "../../features/auth/hooks/useUser";
import { useT } from "../../i18n/i18n";
import { Avatar } from "../ui/Avatar";
import { ButtonLink } from "../ui/Button";
import { Logo } from "../ui/Logo";
import { withNext } from "../../lib/nextPath";
import LanguageMenu from "./LanguageMenu";
import MobileMenu from "./MobileMenu";

const navText = "text-xs font-bold uppercase tracking-widest text-gray-500 transition-colors hover:text-ink dark:text-gray-400 dark:hover:text-ink-dark";

/**
 * Sticky top bar. From `sm` up: logo, language switch, account links, "Create Group".
 * On phones: logo, "Create Group" and a ☰ button; the account links, sign-out and the
 * language switch live in MobileMenu (there is no room for them in a 390px bar).
 */
export default function Navbar() {
  const { pathname, search } = useLocation();
  const { data: user } = useUser();
  const { mutate: signOut } = useSignOut();
  const { t } = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  // Stable, so MobileMenu's matchMedia effect doesn't re-subscribe on every render.
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  return (
    <nav className="sticky top-0 z-50 [view-transition-name:site-nav] border-b border-gray-100 bg-white/80 backdrop-blur-md transition-colors duration-300 dark:border-raised-dark dark:bg-raised-dark/80">
      <div className="mx-auto flex h-(--nav-height) max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="mr-4 shrink-0 transition-opacity hover:opacity-70">
          <Logo className="h-7 sm:h-10" />
        </Link>

        <div className="flex items-center gap-3 sm:gap-4">
          {/* Desktop only: on phones these are in the menu. */}
          <div className="hidden items-center gap-4 sm:flex">
            <LanguageMenu />
            {user ? (
              <>
                {/* One link for picture + label (it used to be two links to the same page, B30). */}
                {user.is_admin && (
                  <Link to="/admin" className={navText}>
                    {t("nav.admin")}
                  </Link>
                )}
                <Link to="/profile" className={`flex items-center gap-2 ${navText}`}>
                  <Avatar user={user} />
                  <span>{t("nav.profile")}</span>
                </Link>
                <button type="button" onClick={() => signOut()} className={navText}>
                  {t("nav.signOut")}
                </button>
              </>
            ) : (
              // After signing in, come back to this page (e.g. the group you were looking at).
              <Link to={withNext("/login", pathname + search)} className={navText}>
                {t("nav.signIn")}
              </Link>
            )}
          </div>

          {/* Not on the create page itself: it would link to where you are, and the form has
              its own "Cancel and return" link at the top. */}
          {pathname !== "/create" && (
            <ButtonLink to="/create" size="xs" className="whitespace-nowrap">
              {t("nav.createGroup")}
            </ButtonLink>
          )}

          {/* -mr-2: the 44px tap target reaches the edge, the icon lines up with the page. */}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={t("nav.openMenu")}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-2xl text-ink transition-colors hover:bg-surface dark:text-ink-dark dark:hover:bg-surface-dark sm:hidden"
          >
            <FiMenu aria-hidden />
          </button>
        </div>
      </div>

      <MobileMenu id={menuId} open={menuOpen} onClose={closeMenu} />
    </nav>
  );
}
