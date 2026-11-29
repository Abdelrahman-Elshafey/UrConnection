import { FaGoogle } from "react-icons/fa";
import { useSearchParams } from "react-router";
import { buttonClass } from "../../../components/ui/buttonClass";
import { useT } from "../../../i18n/i18n";
import { withNext } from "../../../lib/nextPath";
import { GOOGLE_SIGN_IN_URL } from "../../../services/auth.service";

/** "Or continue with Google". On both the login and the sign-up page. */
export default function GoogleSignIn() {
  // The page that sent the user to sign in (?next=…): the API keeps it during the trip to
  // Google and redirects there afterwards (it checks it is a path on this site).
  const [searchParams] = useSearchParams();
  const { t } = useT();

  return (
    <>
      {/* A line on each side of the text, not one line under a white patch: the page glow
          shows through, and a patch would show as a white box. */}
      <div className="my-10 flex items-center gap-4">
        <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
        <span className="text-sm font-medium text-gray-500 dark:text-gray-400">{t("auth.orContinueWith")}</span>
        <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
      </div>
      {/* A plain <a>, not a router Link or fetch(): the whole page travels to Google and back.
          The API answers with a redirect to Google; Google then redirects back to the API. */}
      <a href={withNext(GOOGLE_SIGN_IN_URL, searchParams.get("next"))} className={buttonClass({ variant: "outline", size: "lg", block: true })}>
        <FaGoogle aria-hidden /> Google
      </a>
    </>
  );
}
