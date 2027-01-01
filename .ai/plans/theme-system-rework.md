# Theme system rework

## Goal

- One CSS file per theme, in the exact format https://tweakcn.com exports. Paste the export, add one registry line, done.
- Every theme has a light and a dark palette.
- One accessible fill-view layout that looks good with every theme, with no per-theme selectors.
- `dark` is replaced by a redesigned neutral theme, `graphite` (גרפיט).

**Out of scope:** replacing the hardcoded `gray-*` / `blue-*` classes in the management panel and homepage, adding dark mode there, and a keyboard alternative for drawing signatures.

## How it works today

1. `forms_table.theme` stores an ID. `app/types/themes.ts` maps it to a file in `public/assets/css/themes/`.
2. The fill and print pages link `form-fill-base.css` and `/api/forms/:id/theme.css`, which queries the DB and 302-redirects to the theme file.
3. The theme file overrides the `:root` variables of `app/assets/css/tailwind.css`, and the Tailwind classes in `app/components/form-fill/` pick them up.
4. `OptionMenu.vue` toggles `.dark` on `<html>` using VueUse `useColorMode`.

### Problems

**Structure**
- Theme files are served raw from `public/`, so they skip Tailwind and Vite. `@theme`, `@apply` and `@custom-variant` in them do nothing, and `@import "tailwindcss"` requests a file that doesn't exist.
- Styling is split over five places: `tailwind.css`, `form-fill-base.css`, the theme files, component classes, and hex swatches in `themes.ts`.
- `botulina-pink`, `lightning`, `cream-gold` and `unicorn` carry copied `.form-fill-*` selectors, so they have a different layout from the other four.
- There are three defaults: the DB uses `default` (not a real theme, renders as `ocean`), new forms use `lightning`, and the settings modal starts at `ocean`.

**Light / dark**
- `dark`, `unicorn` and `cream-gold` have no dark palette. Their unlayered `:root` also beats the app's layered `.dark`, so choosing dark mode leaves the theme colors unchanged.
- `.dark` is added only after hydration, so dark-mode visitors see a light flash.
- `.dark` is never removed when navigating from the fill page back to the management panel, which doesn't support it.
- `color-scheme` is never set, so native date pickers and dropdowns stay light. The dropdown arrow is a fixed dark gray.
- Signatures are drawn in the theme's text color on a transparent PNG. Signed in dark mode, they are near-white and **invisible in the PDF**.
- Hardcoded colors ignore dark mode: `TokenGate.vue` (amber), `Success.vue` (emerald), and the `#f9fafb` background saved on sections created from uploaded JSON.

**Fonts**
- `orange` (Alef) and `ocean` (Open Sans) never load their font. `orange` also quotes `"sans-serif"`, so it falls back to a serif font.
- The other Rubik themes load it from Google at runtime, including during PDF generation.

**Accessibility** (contrast measured from the current files; WCAG AA needs 4.5 for text, 3 for control borders)

| Theme | Problem |
|---|---|
| ocean | Text on sections is **1.00**: `--secondary` equals `--foreground`, so labels inside sections are invisible. Error text 2.75 |
| orange | Button text 3.06 light, 2.93 dark. Error text in dark 3.08 |
| botulina-pink | Button text 4.10 light, 3.05 dark |
| forest | Button text 4.42 light, 3.01 dark. Error text 3.51 light |
| lightning | Button text in dark 3.60 |
| dark | Button text 3.75 |
| unicorn | Button text 4.45. Error text 4.22 |
| all | Input borders 1.2–2.5 |

- Focus rings are at 10% opacity and placeholders at 50%.
- Errors aren't linked to their inputs, radio/checkbox groups have no group label, the section toggle is a clickable `div`, and the repeater delete button has no name.

**Print**
- `SubmissionTimeline.vue` and `SubmissionEntranceLog.vue` use `--fill-*` variables that no longer exist.
- `form-fill-base.css` is scoped to `.form-fill-container`, which the print page doesn't have, so it has no effect there.

**Builder options with no effect in the fill view**
- `bordered` on sections and repeaters, `backgroundColor` on repeaters (this plan removes both), and dashed/dotted dividers (`border-none` overrides them).

## Target design

```
app/assets/css/
├── tailwind.css            # Tailwind setup and the management panel's own colors
└── themes/
    ├── graphite.css        # unmodified tweakcn export; file name = theme ID
    ├── ocean.css
    └── ...
app/types/themes.ts         # one line per theme: id, Hebrew title
modules/themes/
├── index.ts                # Nuxt module: theme files → .nuxt/themes.css
└── theme-css.ts            # parsing and contrast correction
```

1. At build time, and on every save in dev, the module reads each theme file. It takes only the variables in `:root` and `.dark`, and ignores tweakcn's `@import`, `@theme`, `@custom-variant` and `@layer` blocks.
2. It writes them to one generated file, scoped as `[data-theme="<id>"]` and `[data-theme="<id>"].dark`.
3. The fill and print pages set `<html data-theme="ocean">` during SSR. All themes are in the app's CSS, so there is no extra request, redirect or flash.

### Adding or editing a theme

- **Add:** in tweakcn, export for **Tailwind v4** (any color format) and save it as `app/assets/css/themes/<id>.css`, then add `{ id: "<id>", title: "..." }` to `THEMES`.
- **Edit:** change the variables in the file. To edit visually, paste the file into tweakcn's import dialog, change it, and paste the export back.

Tailwind v3 exports are not supported. They, and files with missing or invalid variables, stop the build with a message listing the problems.

Two optional variables can be added to a theme's `:root` (and `.dark`): `--heading` (heading color, defaults to `--foreground`) and `--border-width` (defaults to `1px`).

### Automatic contrast correction

tweakcn themes are not accessible by default. Measured on all 36 of its presets (72 palettes), none pass everything: button text fails in 29, error text in 48, input borders in 69. Rejecting those themes would defeat the purpose, so the module corrects the generated CSS and leaves the theme file untouched:

| Variable | Correction |
|---|---|
| `muted-foreground`, `heading`, `foreground` | Lightness shifted until 4.5:1 on `background` and `card` |
| `input`, `ring` | Lightness shifted until 3:1 on `background` and `card` |
| `primary`, `secondary`, `accent`, `destructive`, `popover` with their `-foreground` | Fill shifted by up to 0.1 lightness until 4.5:1. If that isn't enough, the text becomes black or white |
| `primary-text`, `destructive-text` (generated) | `primary` / `destructive` made readable as text on `background` and `card` |

A prototype of this code corrected all 72 preset palettes with no remaining failures. The operator's example export (Appendix C) also converts unmodified; it only needed its input borders, error color and dark `primary` adjusted.

Translucent colors are rejected, because their contrast can't be known. If `background` and `card` are so different that no color works on both, the build stops and names the variable.

**Rule for components:** place text only on `background`, `card`, or a fill using its matching `-foreground`. Use `text-primary-text` and `text-destructive-text` for colored text, never `text-primary` or `text-destructive`. Don't change a fill's opacity on hover or focus: the correction only covers solid colors.

### Fonts

tweakcn usually picks Latin-only fonts such as Inter. The module inserts `Heebo` after the theme's first font, so Hebrew always renders in a proper webfont. `@nuxt/fonts` self-hosts any Google font named first in a `--font-*` variable. Names it can't find, such as Georgia, only log a warning.

## Backward compatibility

Existing forms, links, submissions and API clients must keep working, with no database changes.

- **Stored theme IDs:** `dark`, `default` and any unknown value are mapped when a form is shown. Nothing rewrites them, and the API keeps accepting and returning `theme` as it does today.
- **Saved element settings:** `backgroundColor`, divider `color` and `bordered` may still exist in saved forms and API payloads. They are ignored, never rejected. Ignoring `bordered` changes nothing visible, because it has never had an effect.
- **Form data:** field names, submitted values, prefill, conditions, validation rules and webhook payloads don't change. Don't touch them.
- **Visitor preference:** the light/dark choice keeps its current `localStorage` key.
- **Removed URLs:** `/api/forms/:id/theme.css` and `/assets/css/themes/*` are used only by our own fill and print pages.

## Steps

Run in order. Each step leaves the app working. Use tabs, Tailwind classes and Hebrew UI text. Run `pnpm run typecheck` after each step. Don't run the dev server, a build, or database commands.

### Step 1: Theme module ⬜

Files: new `modules/themes/index.ts`, new `modules/themes/theme-css.ts`, `app/assets/css/tailwind.css`, `nuxt.config.ts`, `package.json`

1. Add dev dependencies: `pnpm add -D culori @types/culori`.
2. Create `modules/themes/theme-css.ts` from Appendix A.
3. Create `modules/themes/index.ts`, a Nuxt module (auto-registered from `modules/`). Import helpers from `nuxt/kit`; `@nuxt/kit` doesn't resolve in this repo. It:
	- lists `*.css` in `app/assets/css/themes/`, taking the theme ID from the file name, and treats a missing folder as empty;
	- converts every file once during setup, so a bad theme fails the build. Nuxt only logs errors thrown inside templates, which could leave an old `themes.css` in place;
	- registers a `themes.css` template with `addTemplate({ write: true })`, whose `getContents` lists and reads the files again and joins `themeToCss(id, source)`;
	- pushes the template path to `nuxt.options.css` after `tailwind.css`.

	Nuxt already regenerates templates when a file under `app/` changes, so no watcher is needed.
4. In `tailwind.css`, `@theme inline`:
	- Add `--color-heading: var(--heading, var(--foreground))`, `--color-primary-text: var(--primary-text, var(--primary))`, `--color-destructive-text: var(--destructive-text, var(--destructive))`, `--default-border-width: var(--border-width, 1px)`.
	- The font, radius, shadow and tracking variables already work and need no changes.
5. In `nuxt.config.ts`:
	```ts
	fonts: {
		defaults: { subsets: ["hebrew", "latin"], weights: ["400 700"] },
		families: [{ name: "Heebo", global: true }],
	},
	```
	Hebrew is not in the module's default subsets.

Done when: with no theme files yet, the app builds its CSS as before and the management panel looks the same.

### Step 2: Theme files ⬜

Files: new `app/assets/css/themes/<id>.css` ×8, new `tests/themes.test.ts`, new `tests/fixtures/tweakcn-export.css`

Nothing uses these files until step 3, so the old themes keep working.

1. Create `graphite.css` from Appendix B.
2. Convert the other seven from `public/assets/css/themes/<id>.css` to tweakcn format: keep only complete `:root` and `.dark` blocks and drop everything else. Questions are displayed on `--card`, so choose it with care:

	| ID | Direction | Font | Radius |
	|---|---|---|---|
	| `lightning` | Crisp neutral with strong blue. `--card` = current `--secondary` in both modes | Rubik | 0.625rem |
	| `ocean` | Calm blue on cool light surfaces. Replace the navy `--secondary`; same radius in both modes; simple soft shadows | Open Sans | 0.5rem |
	| `forest` | Warm off-white with green | Rubik | 0.5rem |
	| `unicorn` | Playful pink with tinted shadows. Design a dark palette | Rubik | 1.5rem |
	| `orange` | Flat and square, orange on neutral gray | Alef | 0rem |
	| `botulina-pink` | White with hot pink. `--card` = current `--secondary` in both modes | Rubik | 0.625rem |
	| `cream-gold` | White with cream cards, brown `primary`, gold `--heading`. Design a dark palette | Rubik | 0.625rem |

	Aim for palettes that need little automatic correction, so the file matches what visitors see.
3. Add `tests/themes.test.ts` (approved), a static test that needs no server. It checks that:
	- every theme file converts and meets the contrast targets above in both modes;
	- a complete tweakcn export (save Appendix C as the fixture) converts, with no `@` rules in the output;
	- a Tailwind v3 export and a missing `.dark` color are rejected.

### Step 3: Switch to the new themes ⬜

Files: `app/pages/fill/[form_id].vue`, `app/pages/print/[token].vue`, `app/components/form-fill/FormFill.vue`, `app/layouts/fill.vue`, `server/api/forms/[id].get.ts`, `server/api/forms/index.post.ts`, `app/composables/useFormBuilder.ts`, `app/types/themes.ts`, `app/components/form-builder/FormSettingsModal.vue`, `tests/themes.test.ts`, `tailwind.css`

1. Make `app/types/themes.ts` the only theme registry:
	- `THEMES` holds just `{ id, title }` per theme. Replace `dark` with `graphite` (גרפיט).
	- Add `DEFAULT_THEME = "lightning"` and `resolveThemeId(id?: string | null): FormTheme`, which maps `dark` to `graphite` and any other unknown value, including `default`, to `DEFAULT_THEME`.
	- Replace the `"lightning"` literals in `index.post.ts` and `useFormBuilder.ts` with `DEFAULT_THEME`.
	- In the theme test, check that registry IDs match the theme file names, and that the legacy IDs resolve correctly.
2. Update the picker in `FormSettingsModal.vue`:
	- Replace the hex swatches with live ones: a wrapper with `:data-theme="t.id"` containing small squares with `bg-background`, `bg-card`, `bg-primary`, `bg-accent`, `bg-foreground`. Drop the description line.
	- Start with `DEFAULT_THEME` and load with `resolveThemeId(data.theme)`, so legacy forms no longer show an empty picker.
3. In `[id].get.ts`, add `theme: form.theme` to the three early public responses (not published, requires token, requires password). Update the `FormResponse` type in `FormFill.vue`.
4. In `FormFill.vue`, after `useFetch`, set `data-theme` on `<html>` with `useHead({ htmlAttrs })` and `resolveThemeId(form.value?.theme)`. Do the same in the print page with `form.theme`.
5. Remove the stylesheet links from both pages.
6. In the fill page, add an inline head script that sets `.dark` before first paint. It reads `localStorage["vueuse-color-scheme"]` (the key `useColorMode` already uses) and falls back to `prefers-color-scheme` when the value is missing or `auto`. Wrap it in try/catch.
7. In `layouts/fill.vue`, remove `.dark` from `<html>` in `onUnmounted`, because the management panel doesn't support it. Print never sets `.dark`, so PDFs always use the light palette.
8. Move the hidden number spinners and reduced-motion rules from `form-fill-base.css` to `@layer base` in `tailwind.css`, scoped to `[data-theme]`.
9. Delete `public/assets/css/themes/`, `server/api/forms/[id]/theme.css.get.ts` and `app/composables/useThemes.ts`. Grep for leftovers.

### Step 4: Shared field wrapper and controls ⬜

Files: new `app/components/form-fill/FieldShell.vue`, new `app/components/ui/textarea/`, all field components in `app/components/form-fill/elements/`, `FormField.vue`, `FormFill.vue`

1. Create `FieldShell.vue`. It renders the label, required mark, help text, control slot and error.
	- Props: `label`, `helpText`, `error`, `required`, `inputId`, `group` (`"group" | "radiogroup"`, optional).
	- Classes: `bg-card text-card-foreground border border-border rounded-lg shadow-sm p-4`. Inside a section or repeater, remove the box with `in-data-nested:bg-transparent in-data-nested:border-0 in-data-nested:shadow-none in-data-nested:p-0`.
	- Show help text even when there is an error. Put an icon next to the error so it doesn't rely on color.
	- With `group`, set that role and `aria-labelledby` on the wrapper. Otherwise render `<label for>`.
	- Expose `describedBy` and `invalid` as slot props. Controls bind `aria-describedby`, `aria-invalid` and `aria-required`.
2. Use it in `FillInput`, `FillTextarea`, `FillDropdown`, `FillRadio`, `FillCheckbox`, `FillCheckboxes` and `FillSignature`, and delete their duplicated label/help/error markup.
3. Controls:
	- Text: `UiInput` and a new shadcn `UiTextarea`. Minimum height 44px, `text-base` at all sizes (prevents iOS zoom), `bg-background border-input rounded-md`.
	- Checkbox and radio: `UiCheckbox` and `UiRadioGroup` with `dir="rtl"`, size 5. The whole option row is a clickable bordered label at least 44px high. Hover and selected rows use `bg-accent text-accent-foreground`; selected rows also get `border-primary-text`.
	- Dropdown: keep the native `<select>` for mobile, styled like the inputs, with a `lucide` chevron overlay in `text-muted-foreground`.
	- Focus: a solid 2px ring (`ring-2 ring-ring`), not the shadcn 50% one. Placeholder: full `text-muted-foreground`. Error: `border-destructive-text`.
	- The shadcn components set variants that a plain class doesn't override. Pass the matching ones: `md:text-base`, `dark:bg-background`, `focus-visible:ring-2 focus-visible:ring-ring`, `aria-invalid:border-destructive-text`. Do this from the fill components; don't edit `components/ui/`, which the management panel shares.
	- Nested fields are validated on submit only, as today; keep it that way. Keep the `.form-fill-field` class, which the `FillGrid.vue` layout depends on.
	- Keep the "אחר" option, `blur` validation, phone sanitizing and readonly print output working exactly as now.
4. In `FormFill.vue`: give the error summary `role="alert"`, and make `scrollToError` go to the exact field. Today it stops at the repeater, and field IDs repeat in every row:
	- In `FormField.vue`, add `data-error-key` with `errorKeyPrefix` + `clientId`, and look fields up by the full error key.
	- In `FillSection.vue`, expand the section when a field inside it has an error.
	- After `nextTick`, scroll to the field and focus its first control.
5. Replace the English `Select...` default with `בחר...`.

### Step 5: Layout, containers and status screens ⬜

Files: `FormFill.vue`, `layouts/fill.vue`, `OptionMenu.vue`, `PasswordGate.vue`, `TokenGate.vue`, `Success.vue`, and `FillSection`, `FillRepeater`, `FillHeading`, `FillDivider`, `FillMedia`, `FillParagraph`, `FillRichText`

1. Page: `bg-background font-sans tracking-normal`, one `max-w-2xl` column, `gap-4` between elements, 16px side padding on mobile. The submit button is at least 48px high and full width; on hover it gets `shadow-md` instead of a translucent fill.
2. Headings use `text-heading`. Paragraphs and rich text use `text-foreground`; keep `text-muted-foreground` for help text and captions.
3. Replace the options button with an icon button (`aria-label="אפשרויות תצוגה"`) in the top corner, and add `aria-pressed` to the mode buttons.
4. Section: the same card classes as `FieldShell`, with `data-nested` on the content wrapper. Make the collapse toggle a `<button>` with `aria-expanded` and a Hebrew label. When `readonly`, always show the content and hide the toggle: sections collapsed by default are currently missing from PDFs.
5. Repeater: each item is a card with `data-nested`, or `bg-background border` when inside a section. Add `aria-label="הסר פריט"` to the delete button and make it 44px.
6. Element colors come only from the theme. Stop reading `backgroundColor`, `bordered` and the divider `color` in `FillSection`, `FillRepeater` and `FillDivider`. Values already saved in forms are ignored.
7. Divider: use `border-border`, and remove `border-none`, which hides the dashed and dotted styles.
8. `TokenGate`, `Success` and the error screens: replace amber, emerald and hex colors with theme tokens, and use `primary`-based confetti. Extract the card repeated across these screens into `form-fill/StatusCard.vue`.
9. Replace remaining `text-primary` / `text-destructive` in `form-fill/` with the `-text` versions. Remove `form-fill-*` classes that nothing references anymore; check `form-print/index.vue` and the scoped styles first.

### Step 6: Signature ink and print view ⬜

Files: `elements/FillSignature.vue`, `app/components/form-print/*.vue`, `app/pages/print/[token].vue`

1. Signature: always draw dark ink (`#111827`) on `bg-white`, in both modes, and show the readonly image on `bg-white`. Remove the `getComputedStyle` lookups. Give the canvas an `aria-label`.
2. Print: replace every `rgb(var(--fill-*))` with the matching token class: `text-foreground`, `text-muted-foreground`, `border-border`, `bg-card`. Replace the hardcoded grays in the same files the same way. Keep the colored status badges.
3. Move the container's scoped styles to Tailwind where possible. Keep the `@page` and page-break rules.

### Step 7: Remove element appearance settings from the builder ⬜

Files: `LayoutProperties.vue` and `RepeaterProperties.vue` in `app/components/form-builder/properties/`, `ElementWrapper.vue`, `DividerElement.vue`, `SectionElement.vue` and `RepeaterElement.vue` in `app/components/form-builder/elements/`, `app/composables/useElementDefaults.ts`, `server/utils/formUploadJson.ts`, `server/db/schema.ts` (types only), `app/types/FormListItem.ts`

1. Delete these settings: divider color, section "Show border" and "Custom background color", and the repeater's whole "עיצוב" group. Keep the collapse and divider style options.
2. Stop writing `backgroundColor`, `bordered` and the divider `color` in `useElementDefaults.ts` and `formUploadJson.ts`.
3. In `ElementWrapper.vue`, replace `containerBackgroundColor` with a fixed `bg-gray-50` for sections and repeaters. In `DividerElement.vue`, use a fixed gray.
4. Remove the three fields from the config types in `server/db/schema.ts` and the builder components. They live in a JSON column, so no migration is needed. Grep for `backgroundColor` and `bordered` to confirm nothing is left except the confetti in `Success.vue`.
5. In `FormListItem.ts`, replace the outdated `theme` union with `string`.

### Step 8: Docs ⬜

1. Rewrite `README/how-to-add-new-fill-theme.md` as a short guide: the add and edit flows, the two optional variables, and what automatic correction changes.
2. Rewrite `.ai/commands/create-theme.md` to produce a tweakcn-format file, add the registry line and run the test.
3. Leave `docs/theme-rollback.md` as history.

### Step 9: Verify ⬜

1. Run `pnpm run typecheck` and `pnpm run test:failures`.
2. Operator checks in the running app, for each theme in light and dark:
	- [ ] A form with every element type, including a section, a repeater and validation errors
	- [ ] Keyboard-only completion with a visible focus ring
	- [ ] Mobile width
	- [ ] Reload in dark mode shows no light flash
	- [ ] Correct Hebrew font, with no requests to `fonts.googleapis.com`
	- [ ] Password, token, error and success screens
	- [ ] Clicking an error opens the right repeater row, including inside a collapsed section
	- [ ] A section collapsed by default appears in the PDF
	- [ ] A form that already has custom section, repeater or divider colors shows the theme's colors instead
	- [ ] The builder no longer offers element colors or borders
	- [ ] An old form with a `dark` or `default` theme opens, can be edited and saved, and submits
	- [ ] A form signed in dark mode produces a PDF with a visible signature
	- [ ] Saving a theme file in dev updates an open fill page
	- [ ] Management panel unchanged

## Operator notes

- No migration is needed. Forms stored as `dark` or `default` are mapped when read.
- To see how many forms use each theme: `SELECT theme, COUNT(*) FROM forms_table GROUP BY theme;`
- PDFs cached for locked submissions keep the old look until the cache is cleared.
- Custom section and divider colors in existing forms stop showing. The saved values stay in the database but are ignored.
- Signatures already saved in dark mode stay near-white. This plan fixes new ones only.
- The server needs internet access during builds to download fonts.

## Decisions

1. ✅ `dark` becomes `graphite` (גרפיט), redesigned, with both modes. Its forms follow the visitor's light/dark preference.
2. ✅ Legacy `default` forms move from `ocean` to `lightning`, the single default.
3. ✅ One static theme test.
4. ✅ Theme files use the tweakcn export format.
5. ✅ Forms can't set their own element colors or borders. Appearance is controlled by the theme only.

## Appendix A: `modules/themes/theme-css.ts`

Tested in a prototype against all 36 tweakcn presets, the export in Appendix C, and hex, rgb, hsl and oklch colors.

```ts
import { converter, formatCss, interpolate, parse, wcagContrast } from "culori";

export type Palette = Record<string, string>;

const PAIRS = ["card", "popover", "primary", "secondary", "muted", "accent", "destructive"];
const COLORS = [
	"background", "foreground", "border", "input", "ring",
	...PAIRS.flatMap((name) => [name, `${name}-foreground`]),
];
const SHARED = ["radius", "font-sans", "shadow-sm"];
const HEBREW_FONT = "Heebo";
const toOklch = converter("oklch");

function readBlock(css: string, selector: string): Palette {
	const body = css.match(new RegExp(`(?:^|[};])\\s*${selector}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
	return Object.fromEntries(
		[...body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.replace(/\s+/g, " ").trim()]),
	);
}

// Translucent colors are rejected because their contrast depends on what is behind them
function isSolidColor(value: string) {
	const color = parse(value);
	return !!color && (color.alpha ?? 1) === 1;
}

// Reads only the :root and .dark variables, so a full tweakcn export can be used as is
export function parseTheme(id: string, source: string) {
	const css = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@(import|custom-variant)[^;]*;/g, "");
	const light = readBlock(css, ":root");
	const dark = readBlock(css, "\\.dark");
	const problems = [
		...[...COLORS, ...SHARED].filter((name) => !light[name]).map((name) => `:root --${name} is missing`),
		...COLORS.filter((name) => !dark[name]).map((name) => `.dark --${name} is missing`),
		...[light, dark].flatMap((palette) =>
			[...COLORS, "heading"]
				.filter((name) => palette[name] && !isSolidColor(palette[name]))
				.map((name) => `--${name}: ${palette[name]} is not a solid color`),
		),
	];
	if (problems.length) {
		throw new Error(`Theme "${id}" is not a Tailwind v4 export from tweakcn:\n${problems.join("\n")}`);
	}
	return { light, dark: { ...light, ...dark } };
}

// Smallest lightness shift that makes `color` readable on every surface
function readableOn(name: string, color: string, surfaces: string[], min: number): string {
	const passes = (c: string) => surfaces.every((s) => wcagContrast(c, s) >= min);
	if (passes(color)) return color;
	for (let percent = 2; percent <= 100; percent += 2) {
		for (const pole of ["white", "black"]) {
			const candidate = formatCss(interpolate([color, pole], "oklab")(percent / 100));
			if (passes(candidate)) return candidate;
		}
	}
	throw new Error(`--${name} can't be readable on both --background and --card. Make them more similar`);
}

// Shifts a fill slightly to keep its text color, otherwise switches the text to black or white
function readablePair(fill: string, text: string): [string, string] {
	if (wcagContrast(fill, text) >= 4.5) return [fill, text];
	const color = toOklch(fill)!;
	const direction = wcagContrast(text, "black") > wcagContrast(text, "white") ? -1 : 1;
	for (let percent = 1; percent <= 10; percent++) {
		const shifted = formatCss({ ...color, l: color.l + (direction * percent) / 100 });
		if (wcagContrast(shifted, text) >= 4.5) return [shifted, text];
	}
	return [fill, wcagContrast(fill, "black") > wcagContrast(fill, "white") ? "black" : "white"];
}

export function makeAccessible(theme: Palette): Palette {
	const out = { ...theme };
	for (const name of PAIRS) {
		if (name === "muted" || name === "card") continue;
		const [fill, text] = readablePair(theme[name]!, theme[`${name}-foreground`]!);
		out[name] = fill;
		out[`${name}-foreground`] = text;
	}
	const surfaces = [theme.background!, theme.card!];
	out["foreground"] = readableOn("foreground", theme.foreground!, surfaces, 4.5);
	out["card-foreground"] = readableOn("card-foreground", theme["card-foreground"]!, surfaces, 4.5);
	out["muted-foreground"] = readableOn("muted-foreground", theme["muted-foreground"]!, surfaces, 4.5);
	out["heading"] = readableOn("heading", theme.heading ?? theme.foreground!, surfaces, 4.5);
	out["primary-text"] = readableOn("primary-text", out.primary!, surfaces, 4.5);
	out["destructive-text"] = readableOn("destructive-text", out.destructive!, surfaces, 4.5);
	out["input"] = readableOn("input", theme.input!, surfaces, 3);
	out["ring"] = readableOn("ring", theme.ring!, surfaces, 3);
	return out;
}

function withHebrewFont(stack: string) {
	if (stack.includes(HEBREW_FONT)) return stack;
	const [first, ...rest] = stack.split(",").map((font) => font.trim());
	return [first, HEBREW_FONT, ...rest].join(", ");
}

export function themeToCss(id: string, source: string): string {
	const theme = parseTheme(id, source);
	return (["light", "dark"] as const)
		.map((mode) => {
			const palette = makeAccessible(theme[mode]);
			palette["font-sans"] = withHebrewFont(palette["font-sans"]!);
			const lines = Object.entries(palette).map(([name, value]) => `\t--${name}: ${value};`);
			const selector = `[data-theme="${id}"]${mode === "dark" ? ".dark" : ""}`;
			return `${selector} {\n\tcolor-scheme: ${mode};\n${lines.join("\n")}\n}`;
		})
		.join("\n\n");
}
```

## Appendix B: `app/assets/css/themes/graphite.css`

Needs no automatic correction in either mode.

```css
:root {
  --background: oklch(0.967 0.003 264);
  --foreground: oklch(0.21 0.012 264);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.21 0.012 264);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.21 0.012 264);
  --primary: oklch(0.29 0.018 264);
  --primary-foreground: oklch(0.985 0.002 264);
  --secondary: oklch(0.945 0.005 264);
  --secondary-foreground: oklch(0.27 0.015 264);
  --muted: oklch(0.955 0.004 264);
  --muted-foreground: oklch(0.49 0.014 264);
  --accent: oklch(0.935 0.008 264);
  --accent-foreground: oklch(0.24 0.015 264);
  --destructive: oklch(0.54 0.2 25);
  --destructive-foreground: oklch(1 0 0);
  --border: oklch(0.905 0.006 264);
  --input: oklch(0.63 0.014 264);
  --ring: oklch(0.56 0.15 256);
  --font-sans: Heebo, sans-serif;
  --font-serif: Georgia, serif;
  --font-mono: ui-monospace, monospace;
  --radius: 0.75rem;
  --shadow-2xs: 0 1px 2px 0 oklch(0.21 0.012 264 / 0.04);
  --shadow-xs: 0 1px 2px 0 oklch(0.21 0.012 264 / 0.05);
  --shadow-sm: 0 1px 2px 0 oklch(0.21 0.012 264 / 0.05), 0 4px 12px -4px oklch(0.21 0.012 264 / 0.08);
  --shadow: 0 1px 2px 0 oklch(0.21 0.012 264 / 0.05), 0 4px 12px -4px oklch(0.21 0.012 264 / 0.08);
  --shadow-md: 0 2px 4px -1px oklch(0.21 0.012 264 / 0.06), 0 8px 20px -6px oklch(0.21 0.012 264 / 0.12);
  --shadow-lg: 0 4px 8px -2px oklch(0.21 0.012 264 / 0.06), 0 16px 32px -8px oklch(0.21 0.012 264 / 0.14);
  --shadow-xl: 0 8px 16px -4px oklch(0.21 0.012 264 / 0.08), 0 24px 48px -12px oklch(0.21 0.012 264 / 0.18);
  --shadow-2xl: 0 32px 64px -16px oklch(0.21 0.012 264 / 0.25);
  --tracking-normal: 0em;
  --spacing: 0.25rem;
}

.dark {
  --background: oklch(0.17 0.006 264);
  --foreground: oklch(0.945 0.004 264);
  --card: oklch(0.215 0.008 264);
  --card-foreground: oklch(0.945 0.004 264);
  --popover: oklch(0.245 0.009 264);
  --popover-foreground: oklch(0.945 0.004 264);
  --primary: oklch(0.93 0.006 264);
  --primary-foreground: oklch(0.2 0.012 264);
  --secondary: oklch(0.285 0.01 264);
  --secondary-foreground: oklch(0.945 0.004 264);
  --muted: oklch(0.26 0.009 264);
  --muted-foreground: oklch(0.73 0.012 264);
  --accent: oklch(0.305 0.013 264);
  --accent-foreground: oklch(0.97 0.003 264);
  --destructive: oklch(0.72 0.16 22);
  --destructive-foreground: oklch(0.18 0.03 22);
  --border: oklch(0.31 0.01 264);
  --input: oklch(0.55 0.014 264);
  --ring: oklch(0.7 0.13 256);
  --shadow-2xs: 0 1px 2px 0 oklch(0 0 0 / 0.2);
  --shadow-xs: 0 1px 2px 0 oklch(0 0 0 / 0.25);
  --shadow-sm: 0 1px 2px 0 oklch(0 0 0 / 0.3), 0 4px 12px -4px oklch(0 0 0 / 0.3);
  --shadow: 0 1px 2px 0 oklch(0 0 0 / 0.3), 0 4px 12px -4px oklch(0 0 0 / 0.3);
  --shadow-md: 0 2px 4px -1px oklch(0 0 0 / 0.3), 0 8px 20px -6px oklch(0 0 0 / 0.4);
  --shadow-lg: 0 4px 8px -2px oklch(0 0 0 / 0.3), 0 16px 32px -8px oklch(0 0 0 / 0.5);
  --shadow-xl: 0 8px 16px -4px oklch(0 0 0 / 0.35), 0 24px 48px -12px oklch(0 0 0 / 0.55);
  --shadow-2xl: 0 32px 64px -16px oklch(0 0 0 / 0.7);
}
```

## Appendix C: tweakcn example export

The operator's example, unmodified. Used as the test fixture in step 2.

```css
@import "tailwindcss";

@custom-variant dark (&:is(.dark *));

:root {
  --background: oklch(1.0000 0 0);
  --foreground: oklch(0.1448 0 0);
  --card: oklch(0.9940 0 0);
  --card-foreground: oklch(0.1448 0 0);
  --popover: oklch(1.0000 0 0);
  --popover-foreground: oklch(0.1448 0 0);
  --primary: oklch(0.5413 0.2466 293.0090);
  --primary-foreground: oklch(1.0000 0 0);
  --secondary: oklch(0.9674 0.0013 286.3752);
  --secondary-foreground: oklch(0.2103 0.0059 285.8852);
  --muted: oklch(0.9674 0.0013 286.3752);
  --muted-foreground: oklch(0.5517 0.0138 285.9385);
  --accent: oklch(0.9464 0.0327 307.1745);
  --accent-foreground: oklch(0.4907 0.2412 292.5809);
  --destructive: oklch(0.6368 0.2078 25.3313);
  --destructive-foreground: oklch(1.0000 0 0);
  --border: oklch(0.9197 0.0040 286.3202);
  --input: oklch(0.9197 0.0040 286.3202);
  --ring: oklch(0.5413 0.2466 293.0090);
  --chart-1: oklch(0.5413 0.2466 293.0090);
  --chart-2: oklch(0.6268 0.2325 303.9004);
  --chart-3: oklch(0.7217 0.1767 305.5038);
  --chart-4: oklch(0.8268 0.1082 306.3827);
  --chart-5: oklch(0.9024 0.0604 306.7030);
  --sidebar: oklch(0.9851 0 0);
  --sidebar-foreground: oklch(0.2103 0.0059 285.8852);
  --sidebar-primary: oklch(0.5413 0.2466 293.0090);
  --sidebar-primary-foreground: oklch(1.0000 0 0);
  --sidebar-accent: oklch(0.9464 0.0327 307.1745);
  --sidebar-accent-foreground: oklch(0.4907 0.2412 292.5809);
  --sidebar-border: oklch(0.9581 0 0);
  --sidebar-ring: oklch(0.5413 0.2466 293.0090);
  --font-sans: Inter, sans-serif;
  --font-serif: Georgia, serif;
  --font-mono: JetBrains Mono, monospace;
  --radius: 0.75rem;
  --shadow-x: 0px;
  --shadow-y: 4px;
  --shadow-blur: 15px;
  --shadow-spread: 0px;
  --shadow-opacity: 0.05;
  --shadow-color: #000000;
  --shadow-2xs: 0px 4px 15px 0px hsl(0 0% 0% / 0.03);
  --shadow-xs: 0px 4px 15px 0px hsl(0 0% 0% / 0.03);
  --shadow-sm: 0px 4px 15px 0px hsl(0 0% 0% / 0.05), 0px 1px 2px -1px hsl(0 0% 0% / 0.05);
  --shadow: 0px 4px 15px 0px hsl(0 0% 0% / 0.05), 0px 1px 2px -1px hsl(0 0% 0% / 0.05);
  --shadow-md: 0px 4px 15px 0px hsl(0 0% 0% / 0.05), 0px 2px 4px -1px hsl(0 0% 0% / 0.05);
  --shadow-lg: 0px 4px 15px 0px hsl(0 0% 0% / 0.05), 0px 4px 6px -1px hsl(0 0% 0% / 0.05);
  --shadow-xl: 0px 4px 15px 0px hsl(0 0% 0% / 0.05), 0px 8px 10px -1px hsl(0 0% 0% / 0.05);
  --shadow-2xl: 0px 4px 15px 0px hsl(0 0% 0% / 0.13);
  --tracking-normal: -0.01em;
  --spacing: 0.25rem;
}

.dark {
  --background: oklch(0.1408 0.0044 285.8229);
  --foreground: oklch(0.9851 0 0);
  --card: oklch(0.1408 0.0044 285.8229);
  --card-foreground: oklch(0.9851 0 0);
  --popover: oklch(0.1408 0.0044 285.8229);
  --popover-foreground: oklch(0.9851 0 0);
  --primary: oklch(0.6056 0.2189 292.7172);
  --primary-foreground: oklch(1.0000 0 0);
  --secondary: oklch(0.2739 0.0055 286.0326);
  --secondary-foreground: oklch(0.9851 0 0);
  --muted: oklch(0.2739 0.0055 286.0326);
  --muted-foreground: oklch(0.7118 0.0129 286.0665);
  --accent: oklch(0.2573 0.0861 281.2883);
  --accent-foreground: oklch(0.8112 0.1013 293.5712);
  --destructive: oklch(0.3958 0.1331 25.7230);
  --destructive-foreground: oklch(0.9851 0 0);
  --border: oklch(0.2739 0.0055 286.0326);
  --input: oklch(0.2739 0.0055 286.0326);
  --ring: oklch(0.6056 0.2189 292.7172);
  --chart-1: oklch(0.6056 0.2189 292.7172);
  --chart-2: oklch(0.7090 0.1592 293.5412);
  --chart-3: oklch(0.8112 0.1013 293.5712);
  --chart-4: oklch(0.8943 0.0549 293.2829);
  --chart-5: oklch(0.9433 0.0284 294.5878);
  --sidebar: oklch(0.1553 0.0042 285.8987);
  --sidebar-foreground: oklch(0.9674 0.0013 286.3752);
  --sidebar-primary: oklch(0.6056 0.2189 292.7172);
  --sidebar-primary-foreground: oklch(1.0000 0 0);
  --sidebar-accent: oklch(0.2573 0.0861 281.2883);
  --sidebar-accent-foreground: oklch(0.8112 0.1013 293.5712);
  --sidebar-border: oklch(0.2320 0.0057 285.9459);
  --sidebar-ring: oklch(0.6056 0.2189 292.7172);
  --font-sans: Inter, sans-serif;
  --font-serif: Georgia, serif;
  --font-mono: JetBrains Mono, monospace;
  --radius: 0.75rem;
  --shadow-x: 0px;
  --shadow-y: 10px;
  --shadow-blur: 20px;
  --shadow-spread: 0px;
  --shadow-opacity: 0.4;
  --shadow-color: #000000;
  --shadow-2xs: 0px 10px 20px 0px hsl(0 0% 0% / 0.20);
  --shadow-xs: 0px 10px 20px 0px hsl(0 0% 0% / 0.20);
  --shadow-sm: 0px 10px 20px 0px hsl(0 0% 0% / 0.40), 0px 1px 2px -1px hsl(0 0% 0% / 0.40);
  --shadow: 0px 10px 20px 0px hsl(0 0% 0% / 0.40), 0px 1px 2px -1px hsl(0 0% 0% / 0.40);
  --shadow-md: 0px 10px 20px 0px hsl(0 0% 0% / 0.40), 0px 2px 4px -1px hsl(0 0% 0% / 0.40);
  --shadow-lg: 0px 10px 20px 0px hsl(0 0% 0% / 0.40), 0px 4px 6px -1px hsl(0 0% 0% / 0.40);
  --shadow-xl: 0px 10px 20px 0px hsl(0 0% 0% / 0.40), 0px 8px 10px -1px hsl(0 0% 0% / 0.40);
  --shadow-2xl: 0px 10px 20px 0px hsl(0 0% 0% / 1.00);
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);

  --font-sans: var(--font-sans);
  --font-mono: var(--font-mono);
  --font-serif: var(--font-serif);

  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);

  --shadow-2xs: var(--shadow-2xs);
  --shadow-xs: var(--shadow-xs);
  --shadow-sm: var(--shadow-sm);
  --shadow: var(--shadow);
  --shadow-md: var(--shadow-md);
  --shadow-lg: var(--shadow-lg);
  --shadow-xl: var(--shadow-xl);
  --shadow-2xl: var(--shadow-2xl);

  --tracking-tighter: calc(var(--tracking-normal) - 0.05em);
  --tracking-tight: calc(var(--tracking-normal) - 0.025em);
  --tracking-normal: var(--tracking-normal);
  --tracking-wide: calc(var(--tracking-normal) + 0.025em);
  --tracking-wider: calc(var(--tracking-normal) + 0.05em);
  --tracking-widest: calc(var(--tracking-normal) + 0.1em);
}

@layer base {
  * {

    @apply border-border outline-ring/50;
  }
  body {
    @apply bg-background text-foreground;
    letter-spacing: var(--tracking-normal);
  }
}
```
