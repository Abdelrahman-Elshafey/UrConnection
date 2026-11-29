import type { ReactNode } from "react";
import { cx } from "./cx";

interface PageHeroProps {
  /** First line, black/white. */
  lead: string;
  /** Second line, in the accent color. */
  accent: string;
  intro?: ReactNode;
  align?: "left" | "center";
  className?: string;
}

/**
 * The big two-line headline ("Your / Profile.") at the top of the main pages (audit D12).
 * Large but not screen-filling (up to text-8xl): on the home page the first groups must
 * still show without scrolling.
 */
export function PageHero({ lead, accent, intro, align = "left", className }: PageHeroProps) {
  const centered = align === "center";
  return (
    <div className={cx(centered && "flex flex-col items-center text-center", className)}>
      <h1 className="mb-6 flex flex-col text-5xl font-black leading-[0.9] tracking-tighter text-ink dark:text-ink-dark md:text-7xl lg:text-8xl">
        <span>{lead}</span>
        <span className="text-accent">{accent}</span>
      </h1>
      {intro && <p className="max-w-2xl text-lg font-medium leading-relaxed text-gray-500 dark:text-gray-400 md:text-xl">{intro}</p>}
    </div>
  );
}
