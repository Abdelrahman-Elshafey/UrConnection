import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
} from "react";
import { FiCheck, FiChevronDown } from "react-icons/fi";
import { cx } from "./cx";

interface Option {
  value: string;
  label: string;
  disabled: boolean;
  /** The option's language (the language picker: "Deutsch" read with a German voice). */
  lang?: string;
}

type GlassSelectProps = ComponentProps<"select"> & {
  /** A chevron at the end of the button (form fields; the home filters go without). */
  chevron?: boolean;
  /** Which edge the list lines up with: "start" (left, default) or "end" (right, for a
   * dropdown at the right edge of the screen, like the footer's language picker). */
  align?: "start" | "end";
};

/** The <option> children, as data: value, text, disabled. */
function readOptions(children: ComponentProps<"select">["children"]): Option[] {
  return Children.toArray(children)
    .filter((child): child is ReactElement<ComponentProps<"option">> => isValidElement(child) && child.type === "option")
    .map((option) => ({
      value: String(option.props.value ?? ""),
      label: Children.toArray(option.props.children).join(""),
      disabled: !!option.props.disabled,
      lang: option.props.lang,
    }));
}

// The value setter of a real <select>: setting .value through it, then sending a "change"
// event, is exactly what a user's pick does, so React's onChange (and react-hook-form) runs.
const setNativeValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;

const TYPEAHEAD_RESET_MS = 600;

/**
 * A dropdown with a frosted-glass list in every browser. A native <select>'s list is drawn by
 * the browser (and Firefox/Safari don't let a page restyle it), so this draws its own: a
 * button that shows the choice, and a list under it.
 *
 * It takes the same props and <option> children as a <select>, and keeps a real, hidden
 * <select> as the source of truth. So it drops into forms unchanged: react-hook-form's
 * {...register("country")} (name, onChange, ref) and controlled value/onChange both keep
 * working, and picking an option fires the same change event a native pick would.
 *
 * Accessibility follows the "select-only combobox" pattern (WAI-ARIA APG):
 *   - the button is role="combobox" with aria-expanded/aria-controls; the label (htmlFor →
 *     id), aria-invalid and aria-describedby from Field go on the button, not the select;
 *   - focus stays on the button; aria-activedescendant points at the highlighted option;
 *   - ↓ ↑ Enter Space open; then ↓ ↑ Home End PageUp PageDown move, Enter/Space pick,
 *     Escape closes; typing letters jumps to the first match (e.g. "ger" → Germany).
 */
export function GlassSelect({
  chevron = false,
  align = "start",
  className,
  children,
  id,
  disabled,
  value,
  defaultValue,
  ref,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  ...select
}: GlassSelectProps) {
  const options = readOptions(children);
  const generatedId = useId();
  const buttonId = id ?? `${generatedId}-button`;
  const listId = `${generatedId}-list`;

  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const selectRef = useRef<HTMLSelectElement | null>(null);
  const typeahead = useRef({ text: "", timer: 0 });

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [placement, setPlacement] = useState<"down" | "up">("down");

  // The hidden select's element, also handed to whoever passed a ref (react-hook-form).
  const setSelect = useCallback(
    (element: HTMLSelectElement | null) => {
      selectRef.current = element;
      if (typeof ref === "function") ref(element);
      else if (ref) ref.current = element;
    },
    [ref],
  );

  // The current value. Controlled (`value` prop, the home filters): that prop. Otherwise
  // (react-hook-form) the hidden select's own value, read whenever it fires "change" and on
  // every render, so a form reset or setValue("city", "") shows up too.
  const subscribe = useCallback((notify: () => void) => {
    const element = selectRef.current;
    element?.addEventListener("change", notify);
    return () => element?.removeEventListener("change", notify);
  }, []);
  const fallback = String(defaultValue ?? options[0]?.value ?? "");
  const domValue = useSyncExternalStore(
    subscribe,
    () => selectRef.current?.value ?? fallback,
    () => fallback,
  );
  const current = value !== undefined ? String(value) : domValue;
  const selected = options.find((option) => option.value === current) ?? options[0];
  // A disabled first option is a placeholder ("Select country"): shown in grey.
  const isPlaceholder = !selected || selected.disabled;

  const enabledIndexes = options.flatMap((option, index) => (option.disabled ? [] : [index]));

  const openList = (start?: number) => {
    if (disabled || enabledIndexes.length === 0) return;
    // Room below the button? Otherwise open upwards (a field near the bottom of the screen).
    const rect = buttonRef.current?.getBoundingClientRect();
    setPlacement(rect && window.innerHeight - rect.bottom < 300 && rect.top > window.innerHeight - rect.bottom ? "up" : "down");
    const selectedIndex = options.indexOf(selected!);
    setActive(start ?? (enabledIndexes.includes(selectedIndex) ? selectedIndex : enabledIndexes[0]!));
    setOpen(true);
  };

  const close = () => setOpen(false);

  const choose = (index: number) => {
    const option = options[index];
    const element = selectRef.current;
    close();
    if (!option || option.disabled || !element || element.value === option.value) return;
    setNativeValue?.call(element, option.value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
  };

  // While open: a press outside closes it (pointerdown: before anything else reacts).
  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, [open]);

  // Keep the highlighted option visible while moving through a long list (200 countries).
  useEffect(() => {
    if (open) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  /** Next enabled option from `from` in direction `step` (1 / -1), `count` steps, clamped. */
  const moveFrom = (from: number, step: number, count = 1) => {
    const position = enabledIndexes.indexOf(from);
    const target = Math.min(Math.max((position === -1 ? 0 : position) + step * count, 0), enabledIndexes.length - 1);
    return enabledIndexes[target]!;
  };

  /** Typing letters: jump to the first option starting with what was typed in the last 0.6 s. */
  const findByTyping = (key: string) => {
    window.clearTimeout(typeahead.current.timer);
    typeahead.current.text += key.toLowerCase();
    typeahead.current.timer = window.setTimeout(() => (typeahead.current.text = ""), TYPEAHEAD_RESET_MS);
    const text = typeahead.current.text;
    return enabledIndexes.find((index) => options[index]!.label.toLowerCase().startsWith(text));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
    const typing = typeahead.current.text !== "";

    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openList();
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        openList(e.key === "Home" ? enabledIndexes[0] : enabledIndexes.at(-1));
      } else if (printable) {
        const match = findByTyping(e.key);
        if (match !== undefined) openList(match);
      }
      return;
    }

    const moves: Record<string, number> = {
      ArrowDown: moveFrom(active, 1),
      ArrowUp: moveFrom(active, -1),
      PageDown: moveFrom(active, 1, 10),
      PageUp: moveFrom(active, -1, 10),
      Home: enabledIndexes[0]!,
      End: enabledIndexes.at(-1)!,
    };
    if (e.key in moves) {
      e.preventDefault();
      setActive(moves[e.key]!);
    } else if (e.key === "Enter" || (e.key === " " && !typing)) {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      close();
    } else if (printable) {
      e.preventDefault();
      const match = findByTyping(e.key);
      if (match !== undefined) setActive(match);
    }
  };

  // Mouse/touch only: a click made by the keyboard (Enter/Space) has detail 0 and is already
  // handled in onKeyDown.
  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) return;
    if (open) close();
    else openList();
  };

  return (
    <div ref={rootRef} className="relative">
      {/* The real select: holds the value for the form, invisible and out of the Tab order.
          If something focuses it (react-hook-form on a validation error), focus moves on to
          the button the user sees. */}
      <select
        {...select}
        ref={setSelect}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden
        onFocus={() => buttonRef.current?.focus()}
        className="sr-only"
      >
        {children}
      </select>

      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        disabled={disabled}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onBlur={close}
        className={cx("flex items-center gap-3 outline-none", className)}
      >
        <span className={cx("min-w-0 truncate", isPlaceholder && "font-normal text-gray-500")}>{selected?.label}</span>
        {chevron && (
          <FiChevronDown
            aria-hidden
            className={cx("ml-auto h-4 w-4 shrink-0 text-gray-500 transition-transform duration-300 ease-out dark:text-gray-400", open && "rotate-180")}
          />
        )}
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-labelledby={ariaLabel ? undefined : buttonId}
          aria-label={ariaLabel}
          // Keep focus on the button while clicking in the list.
          onPointerDown={(e) => e.preventDefault()}
          className={cx(
            // Frosted glass, like the navbar's language menu; fades and slides in (starting:).
            "absolute z-50 max-h-72 w-max min-w-full max-w-[min(22rem,90vw)] overflow-y-auto overscroll-contain rounded-2xl p-1.5",
            "border border-black/5 bg-white/75 shadow-xl shadow-black/10 backdrop-blur-xl backdrop-saturate-150",
            "dark:border-white/10 dark:bg-raised-dark/75 dark:shadow-black/50",
            "transition-[opacity,translate] duration-200 ease-out starting:opacity-0 motion-reduce:transition-none",
            placement === "down" ? "top-full mt-2 starting:-translate-y-1" : "bottom-full mb-2 starting:translate-y-1",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {options.map((option, index) =>
            // Disabled options are placeholders ("Select country"): not offered in the list.
            option.disabled ? null : (
              <li
                key={`${option.value}-${index}`}
                id={`${listId}-${index}`}
                data-index={index}
                lang={option.lang}
                role="option"
                aria-selected={option === selected}
                onPointerMove={() => setActive(index)}
                onClick={() => choose(index)}
                className={cx(
                  "flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left text-sm font-semibold transition-colors duration-150",
                  index === active ? "bg-accent/10 dark:bg-white/10" : "",
                  option === selected ? "text-accent dark:text-ink-dark" : "text-ink dark:text-ink-dark",
                )}
              >
                <span className="truncate">{option.label}</span>
                {option === selected && <FiCheck aria-hidden className="h-4 w-4 shrink-0 text-accent" />}
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}
