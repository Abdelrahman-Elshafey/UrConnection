import { Outlet } from "react-router";
import VerifyEmailBanner from "../../features/auth/components/VerifyEmailBanner";
import { PageGlow } from "../ui/PageGlow";
import Footer from "./Footer";
import Navbar from "./Navbar";

/** The frame around every main page: navbar, the unverified-email banner, the page, footer. */
export default function MainLayout() {
  return (
    // isolate: a new stacking context, so the glow's -z-10 stays above this background and
    // below everything else.
    <div className="isolate flex min-h-screen flex-col bg-white transition-colors duration-200 selection:bg-accent selection:text-white dark:bg-canvas-dark">
      {/* Pages inside this layout have no background of their own, so the glow shows through. */}
      <PageGlow />
      <Navbar />
      <VerifyEmailBanner />
      <main className="w-full flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
