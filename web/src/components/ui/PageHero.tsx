import type { ReactNode } from "react";
import { cx } from "./cx";

interface PageHeroProps {
  /** First line, black/white. */
  lead: string;
  /** Second line, in the accent color. */
  accent: string;
  intro?: ReactNode;
  align?: "left" | "center";
  /**
   * "page" (default): the big two-line headline of a landing or overview page.
   * "task": one smaller line for pages where you came to fill in a form (create, edit), so
   * the first field is on screen at once.
   */
  size?: "page" | "task";
  className?: string;
}

/**
 * The big two-line headline ("Your / Profile.") at the top of the main pages (audit D12).
 * Large but not screen-filling (up to text-8xl): on the home page the first groups must
 * still show without scrolling.
 */
export function PageHero({ lead, accent, intro, align = "left", size = "page", className }: PageHeroProps) {
  const centered = align === "center";
  const task = size === "task";
  return (
    <div className={cx(centered && "flex flex-col items-center text-center", className)}>
      <h1
        className={cx(
          "font-black tracking-tighter text-ink dark:text-ink-dark",
          // One line that may wrap (a space between the words), or two stacked lines.
          task ? "mb-3 text-4xl leading-tight md:text-5xl" : "mb-6 flex flex-col text-5xl leading-[0.9] md:text-7xl lg:text-8xl",
        )}
      >
        <span>{lead}</span>
        {task && " "}
        <span className="text-accent">{accent}</span>
      </h1>
      {intro && (
        <p className={cx("max-w-2xl font-medium leading-relaxed text-gray-500 dark:text-gray-400", task ? "text-base md:text-lg" : "text-lg md:text-xl")}>
          {intro}
        </p>
      )}
    </div>
  );
}
