---
trigger: always_on
---

# UrConnections UI style guide: "Aspirational Minimalism" with an adaptive theme

UrConnections helps people find study and interest groups by topic, place and platform.
The UI is calm, Apple-like and content-first: the groups are the content, the UI only frames them.
Build pages from the UI kit in `web/src/components/ui`; colors are the `@theme` tokens in `web/src/index.css`.

## 1. Design philosophy
- **Minimalism as quality**: whitespace is an active design element. Every element needs a clear purpose.
- **Glass, not grey bands**: surfaces (cards, panels, the group header, fields, filters, the footer) are
  translucent "frosted glass" (`glass` / `glassPanel` in `components/ui/glass.ts`) over a soft, fixed blue/violet
  page glow (`PageGlow`). Sections are separated by hairlines and space, not by solid grey blocks.
- **One clear action per screen**: the blue accent marks it; everything else is outline or black.

## 2. Typography
- **Font**: Inter (self-hosted via `@fontsource-variable/inter`) everywhere.
- **Display headlines**: large (`text-5xl` to `text-8xl`), black weight, tight tracking (`PageHero`). Pages where
  you came to fill in a form use the smaller one-line `PageHero size="task"`. On the home page the first row of
  groups must still show on a laptop's first screen.
- **Subheadings**: smaller, medium weight, directly under the headline.
- **Body copy**: short, with generous line height.
- **Contrast, easy on the eyes**: text is near-black `#1d1d1f` / near-white `#f5f5f7` (`text-ink` /
  `dark:text-ink-dark`), never pure black or white. Muted text is gray-500 (dark: gray-400), about 4.8:1;
  placeholders gray-500 in a lighter weight. Labels are sentence case; tiny spaced capitals only for small tags.
- **Weights**: bold for headings and buttons; typed text in fields is medium weight.

## 3. Components
- **Navigation**: sticky at the top with a backdrop blur, semi-transparent white (light) or deep gray (dark).
  Logo, account links (Sign In / Profile / Sign Out) and the "Create Group" button.
- **Home hero**: search-centric and compact: headline, a short plain-language intro, and the search bar
  ("Search groups…") whose round icon button widens to show "Search" on hover, focus or while typing.
- **Filter bar**: under the hero, scrolls away with the page (not sticky): Country, City, Platform dropdowns
  (glass pills of equal width, no arrows) and topic pills (one swipeable row on phones).
- **Dropdowns**: always `GlassSelect`: a frosted-glass list in every browser, with full keyboard support.
- **Group grid**: responsive 1–4 columns of group cards (full width on phones); 20 per page, "Load more".
- **Group card**: glass; topic tag, platform badge, title (the link to the details; the whole card is
  clickable), short description, one blue "Connect now" with the platform icon, location. Owners also see
  Edit / Delete (44px tap targets).
- **Footer**: compact (about 110px on a laptop): logo, links, language picker in one row, copyright below;
  frosted glass.

## 4. Color and motion
- **One accent color**, `#0071e3` (`bg-accent`), used sparingly for primary actions and highlights.
  It must stay readable in both themes.
- **Motion**: subtle and eased, never sharp: hovers and selections 300 ms `ease-out`; cards lift a few pixels
  (no scaling: it blurs text); page changes cross-fade (View Transitions); same-page links glide to the top;
  cards fade up as they scroll into view. Animate only opacity and translate, use `transition` (not
  `transition-all`), keep blur light, and respect `prefers-reduced-motion`.
- **Spacing**: page and section spacing on the steps 16 / 24 / 40 / 64 px.
- **Cursor**: everything clickable shows the pointer; disabled controls "not allowed".

## 5. Dark mode
- Follows the system setting (`prefers-color-scheme`, Tailwind `dark:`). No manual light/dark toggle (owner decision 2026-12-06, audit R7).
- A color-space shift, not an inversion: the page background is a very dark grey `#0b0b0c` (`canvas-dark`,
  not pure black: white text on #000 seems to glow); glass surfaces are a faint white tint with a thin light
  border. Elevated surfaces get slightly lighter, never black on black.
- Text flips to near-white `#f5f5f7` (`ink-dark`).
- Shadows are rare. In dark mode, show elevation with lighter borders or a subtle glow, not black shadows.

## 6. User experience
- **Zero friction, with consent**: the home page asks before detecting the visitor's country/city
  (IP location via ipapi.co), in a small floating card that stays until answered; each person (a guest or an
  account) is asked for themselves, and again after 6 hours. With a yes, local groups show at once. Filters live in the URL, so results can be
  shared and bookmarked.
- **Plain, honest words**: "Newest groups", "20+ groups found", "All countries", "Create group"; no jargon
  ("premium", "network", "discovery parameters").
- **Action-oriented**: every card has one clear primary action, keeping discovery-to-joining short.
- **Accessible by default**: labels linked to inputs, `aria-pressed` on toggles, text at least 11–12px,
  focus visible, native `<dialog>` for confirmations.
- *Planned (audit R8):* social proof such as member counts or "X groups in your city" (needs a members
  concept in the data model).
