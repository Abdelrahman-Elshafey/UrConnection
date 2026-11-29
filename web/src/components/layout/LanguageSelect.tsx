import { useId, type ChangeEvent } from "react";
import { switchLocale, useT } from "../../i18n/i18n";
import { isLocale, LOCALE_NAMES, LOCALES } from "../../i18n/locales";
import { GlassSelect } from "../ui/GlassSelect";

interface LanguageSelectProps {
  /** "footer": small text styled like the footer's links. "menu": a labelled field in the phone menu. (The navbar uses LanguageMenu.) */
  variant?: "footer" | "menu";
}

/**
 * The language switcher in the footer and the phone menu. GlassSelect, like every dropdown on
 * the site: the list that opens is frosted glass in every browser, with the keyboard and
 * screen-reader support of a native select. (GlassSelect is already in the home bundle for
 * the home filters, so this adds nothing there.) In the footer it looks like the footer's
 * links and opens upwards (the footer is at the bottom of the screen), lined up with the
 * right edge; in the phone menu it gets a visible label and a field-like look.
 */
export default function LanguageSelect({ variant = "footer" }: LanguageSelectProps) {
  const { t, locale } = useT();
  const id = useId();

  const onChange = (e: ChangeEvent<HTMLSelectElement>) => {
    if (isLocale(e.target.value)) switchLocale(e.target.value);
  };
  // lang on each option: a screen reader says "Deutsch" with a German voice.
  const options = LOCALES.map((code) => (
    <option key={code} value={code} lang={code}>
      {LOCALE_NAMES[code]}
    </option>
  ));

  if (variant === "menu") {
    return (
      <div>
        <label htmlFor={id} className="mb-2 block px-4 text-sm font-semibold text-gray-600 dark:text-gray-300">
          {t("footer.language")}
        </label>
        <GlassSelect
          id={id}
          value={locale}
          onChange={onChange}
          chevron
          className="w-full rounded-2xl border border-black/5 bg-white/60 px-4 py-3 font-medium text-ink transition duration-300 ease-out hover:bg-white/90 focus-visible:border-accent dark:border-white/10 dark:bg-white/5 dark:text-ink-dark dark:hover:bg-white/10"
        >
          {options}
        </GlassSelect>
      </div>
    );
  }

  return (
    <GlassSelect
      aria-label={t("footer.language")}
      value={locale}
      onChange={onChange}
      chevron
      align="end"
      className="gap-1.5 rounded-full px-2 py-1 text-sm text-gray-600 transition-colors duration-300 ease-out hover:text-gray-900 focus-visible:text-gray-900 focus-visible:ring-2 focus-visible:ring-accent/40 dark:text-gray-400 dark:hover:text-ink-dark dark:focus-visible:text-ink-dark"
    >
      {options}
    </GlassSelect>
  );
}
