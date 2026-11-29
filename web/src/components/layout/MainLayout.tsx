import { Outlet } from "react-router";
import VerifyEmailBanner from "../../features/auth/components/VerifyEmailBanner";
import Footer from "./Footer";
import Navbar from "./Navbar";

/** The frame around every main page: navbar, the unverified-email banner, the page, footer. */
export default function MainLayout() {
  return (
    // isolate: a new stacking context, so the glow's -z-10 stays above this background and
    // below everything else.
    <div className="isolate flex min-h-screen flex-col bg-white transition-colors duration-200 selection:bg-accent selection:text-white dark:bg-black">
      {/* The soft color behind the glass cards and footer (.page-glow in index.css). Pages
          inside this layout have no background of their own, so it shows through them. */}
      <div aria-hidden className="page-glow pointer-events-none fixed inset-0 -z-10" />
      <Navbar />
      <VerifyEmailBanner />
      <main className="w-full flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
