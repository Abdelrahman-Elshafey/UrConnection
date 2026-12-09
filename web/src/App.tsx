import type { ComponentType } from "react";
import { createBrowserRouter, redirect, RouterProvider, type LoaderFunctionArgs, type RouterNavigateOptions, type To } from "react-router";
import MainLayout from "./components/layout/MainLayout";
import RootLayout from "./components/layout/RootLayout";
import RouteError from "./components/layout/RouteError";
import { PageNotFound } from "./components/ui/NotFound";
import { PageSpinner } from "./components/ui/Spinner";
import { sessionQueryOptions } from "./features/auth/hooks/useUser";
import GroupList from "./features/groups/components/GroupList";
import { groupDetailQuery } from "./features/groups/hooks/useGroup";
import { safeNextPath, withNext } from "./lib/nextPath";
import { scrollBehavior } from "./lib/motion";
import { queryClient } from "./lib/queryClient";

// Who is signed in? Read through the ['session'] cache (GET /api/auth/me once, then
// cached), so route guards and components always agree. Resolves to a User or null.
const getCurrentUser = () => queryClient.ensureQueryData(sessionQueryOptions);

/** Loader for pages that need a session: no user → /login, then back here after signing in. */
async function requireAuth({ request }: LoaderFunctionArgs) {
  if (await getCurrentUser()) return null;
  const { pathname, search } = new URL(request.url);
  return redirect(withNext("/login", pathname + search));
}

/**
 * Loader for /admin: signed in → must be an admin, else home; nobody signed in → /login.
 * Convenience only (no admin page for others): the API refuses every admin request itself.
 */
async function requireAdmin(args: LoaderFunctionArgs) {
  const user = await getCurrentUser();
  if (!user) return requireAuth(args);
  return user.is_admin ? null : redirect("/");
}

/** Loader for /login and /signup: already signed in → where the user was going (or home). */
async function redirectIfAuth({ request }: LoaderFunctionArgs) {
  if (!(await getCurrentUser())) return null;
  return redirect(safeNextPath(new URL(request.url).searchParams.get("next")));
}

/**
 * Loader for /groups/:groupId (audit R3): starts fetching the group at the same moment the
 * page's code starts downloading, instead of after it (a "waterfall"). prefetchQuery never
 * throws: a missing group is stored in the cache and the page shows its own Not Found.
 */
async function prefetchGroup({ params }: LoaderFunctionArgs) {
  if (params.groupId) await queryClient.prefetchQuery(groupDetailQuery(params.groupId));
  return null;
}

/**
 * Code splitting (audit P1/R5): `lazy` downloads a page's JavaScript the first time someone
 * opens it, so the home page no longer ships the forms, the profile page and the auth pages.
 * Vite turns every `import("./x")` into its own file (a "chunk"). The home page (GroupList)
 * stays a normal import: it's where almost every visit starts, so it should be ready at once.
 * React Router runs a route's loader and its lazy() at the same time.
 */
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default });

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    // Shown on the first page load while route loaders and lazy pages load (e.g. the
    // session check before /profile). Without it the screen stays empty for that moment.
    hydrateFallbackElement: <PageSpinner />,
    // Last resort for errors outside the main frame (e.g. /login): a full-page error screen.
    errorElement: <RouteError />,
    children: [
      {
        path: "/",
        element: <MainLayout />,
        children: [
          {
            // Pathless route: catches errors of every page below and shows them inside
            // MainLayout, so the navbar stays and the user can navigate away (audit R4).
            errorElement: <RouteError />,
            children: [
              { index: true, element: <GroupList /> },
              { path: "groups/:groupId", loader: prefetchGroup, lazy: page(() => import("./features/groups/components/GroupDetail")) },
              { path: "groups/:groupId/edit", loader: requireAuth, lazy: page(() => import("./features/groups/components/EditGroupPage")) },
              { path: "create", loader: requireAuth, lazy: page(() => import("./features/groups/components/CreateGroupPage")) },
              { path: "profile", loader: requireAuth, lazy: page(() => import("./features/profile/components/ProfilePage")) },
              { path: "admin", loader: requireAdmin, lazy: page(() => import("./features/moderation/components/AdminPage")) },
              { path: "privacy", lazy: page(() => import("./features/legal/PrivacyPage")) },
              // Any other address: a real "not found" page instead of a blank screen.
              { path: "*", element: <PageNotFound /> },
            ],
          },
        ],
      },
      { path: "login", loader: redirectIfAuth, lazy: page(() => import("./features/auth/components/LoginPage")) },
      { path: "signup", loader: redirectIfAuth, lazy: page(() => import("./features/auth/components/SignupPage")) },
      // Email-link pages: public, because the link may be opened in another browser.
      { path: "verify-email", lazy: page(() => import("./features/auth/components/VerifyEmailPage")) },
      { path: "forgot-password", lazy: page(() => import("./features/auth/components/ForgotPasswordPage")) },
      { path: "reset-password", lazy: page(() => import("./features/auth/components/ResetPasswordPage")) },
    ],
  },
]);

/**
 * Smooth page changes (View Transitions API). With `viewTransition`, React Router keeps the
 * old page on screen until the new one is ready, then lets the browser cross-fade between
 * a picture of each (styled in index.css). The page swap, the scroll back to the top and a
 * change of height all happen hidden under that fade, so nothing visibly jumps.
 *
 * Every <Link>, <ButtonLink> and navigate() goes through router.navigate, so turning it on
 * here covers them all instead of adding viewTransition to each one. Only when the *page*
 * (the pathname) changes: filter changes on the home page only change ?search params, and
 * fading the whole page on every keystroke in the search box would feel slow. An explicit
 * `viewTransition: false` still wins. Browsers without the API just switch pages as before.
 *
 * A link to the page you are already on (the logo or "All groups" on the home page) has no
 * page to fade to. Instead of React Router's instant jump to the top, it glides there:
 * preventScrollReset stops the jump, scrollTo does the glide. Navigations that already ask
 * to keep the scroll position (filter changes) stay where they are.
 */
const navigateNow = router.navigate.bind(router);
const changesPage = (to: To) => {
  const pathname = typeof to === "string" ? new URL(to, window.location.href).pathname : to.pathname;
  return pathname !== undefined && pathname !== window.location.pathname;
};
router.navigate = ((to: To | number | null, options?: RouterNavigateOptions) => {
  if (typeof to === "number") return navigateNow(to); // navigate(-1): React Router replays the transition of that step by itself
  const newPage = to !== null && changesPage(to);
  // `??`, not spread defaults: <Link> always sends these options, as undefined when unset.
  const keepScroll = options?.preventScrollReset ?? false;
  if (!newPage && !keepScroll) window.scrollTo({ top: 0, behavior: scrollBehavior() });
  return navigateNow(to, { ...options, viewTransition: options?.viewTransition ?? newPage, preventScrollReset: keepScroll || !newPage });
}) as typeof router.navigate;

export default function App() {
  return <RouterProvider router={router} />;
}
