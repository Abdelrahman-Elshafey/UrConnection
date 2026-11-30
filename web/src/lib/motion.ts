/**
 * Small, calm motion that the CSS alone can't do. Two rules keep it from becoming too much:
 * only opacity and translate are animated (the browser does those without layout work), and
 * visitors who ask their system for less motion get none (prefers-reduced-motion).
 */

export const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** For scrollTo / scrollIntoView: glide, unless the visitor asked for less motion. */
export const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? "auto" : "smooth");

// ---- Reveal on scroll ----------------------------------------------------------------------

/** Pause between the items of one row that come into view together, and its cap. */
const STAGGER_MS = 80;
const MAX_STAGGER = 4;

let observer: IntersectionObserver | null | undefined;

/**
 * One IntersectionObserver for the whole page (cheaper than one per element). The browser
 * calls it when watched elements cross into the viewport; it never runs on every scroll
 * event, so scrolling stays smooth. rootMargin -8% at the bottom: an item starts appearing
 * once it is a little way in, not while it is still under the edge of the screen.
 */
function getObserver(): IntersectionObserver | null {
  if (observer === undefined) {
    observer =
      typeof IntersectionObserver === "undefined" || prefersReducedMotion()
        ? null
        : new IntersectionObserver(
            (entries) => {
              // The browser doesn't promise to report a batch in reading order, so the stagger
              // used to start in the middle of a row now and then. Sort by position instead:
              // top to bottom, then left to right; each row then plays left to right, and the
              // rows of one batch start together (line by line).
              const arriving = entries
                .filter((entry) => entry.isIntersecting)
                .map((entry) => ({ element: entry.target as HTMLElement, box: entry.boundingClientRect }))
                .sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left);
              let rowTop = Number.NaN;
              let column = 0;
              for (const { element, box } of arriving) {
                // Same row = same top (give or take a pixel of rounding).
                if (Math.abs(box.top - rowTop) > 2) {
                  rowTop = box.top;
                  column = 0;
                }
                element.style.animationDelay = `${Math.min(column++, MAX_STAGGER) * STAGGER_MS}ms`;
                element.classList.replace("reveal-pending", "reveal-in");
                observer?.unobserve(element); // once: scrolling back up doesn't replay it
              }
            },
            { rootMargin: "0px 0px -8% 0px" },
          );
  }
  return observer;
}

/**
 * A ref callback: `<article ref={revealOnScroll}>` makes the element fade up the first time it
 * scrolls into view (styles: .reveal-pending / .reveal-in in index.css).
 *
 * Only for elements that start *below* the screen: what is visible when the page opens shows
 * at once, so it doesn't animate on top of the page-change fade, and nothing on screen ever
 * blinks. Without IntersectionObserver or with reduced motion, nothing is hidden at all.
 *
 * Module-level, so the ref is the same function on every render and React calls it only on
 * mount; the function it returns is React 19's ref cleanup, run on unmount.
 */
export function revealOnScroll(element: HTMLElement | null) {
  const io = getObserver();
  if (!element || !io || element.getBoundingClientRect().top < window.innerHeight) return;
  element.classList.add("reveal-pending");
  io.observe(element);
  return () => io.unobserve(element);
}
