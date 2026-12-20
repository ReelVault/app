# Design tokens

One token module per surface, owned by that surface:

- `src/platforms/phone/ui/tokens.ts` — phone spacing, typography, icon sizes, layout and radius (values unchanged from the former `common/design/phone` set).
- `src/platforms/tv/ui/tokens.ts` — TV colors, metrics, bleed and font sizes, i.e. the values the TV kit has always rendered with (`tvColors`, `tvMetrics`, `tvBleed`, `tvFont`).
- `src/common/lib/theme.ts` — only the shared color contracts (`ThemeColors`, dark/light palettes, `overlay`) and theme types. It no longer selects per-surface scales.

Phone primitives that resolve gaps and type from the phone scale (`AppText`, `Row`, `Stack`, `rowStyle`, `flexStyle`) live in `src/platforms/phone/ui/`. `src/common/ui/` keeps only what both surfaces use: `AppRoot`/`AppStack`, `BrandLogo`, the press animation and the offline-notice lifecycle hooks (`offline-banner.ts`); each surface renders its own banner (`platforms/phone/ui/offline-banner.tsx`, `platforms/tv/ui/tv-offline-banner.tsx`).

Colors: the phone build mounts `ThemeProvider` and reads `ThemeColors`. The TV build mounts no `ThemeProvider` — it is always dark and reads `tvColors` (built on `darkColors`) directly. Shared components that also render on TV (`BrandLogo`, `AppStack`) fall back to `darkColors` when no provider is present (`useThemeOptional`).

## Deleted: the former `common/design/tv` set

The TV values that lived in `common/design/tv/tokens.ts` were never rendered by the TV kit, which used the smaller `tv-theme` values above. They are deleted, not carried over:

| Deleted (unused)           | Value   | Live TV value (`platforms/tv/ui/tokens.ts`) |
| -------------------------- | ------- | ------------------------------------------- |
| body / label text          | 24 / 21 | `tvFont.body` 15 / `tvFont.label` 14        |
| hero / title               | 52 / 40 | `tvFont.hero` 40 / `tvFont.title` 28        |
| rail width                 | 176     | `tvMetrics.railWidth` 64                    |
| spacing scale (xs..xxl)    | 6..48   | `tvMetrics.gap` 12 / `rowGap` 18            |
| layout row / input heights | 72..84  | TV kit metrics and row styles               |

One rendered consequence: the TV offline banner previously inherited the deleted scale (21px label). It now uses the TV kit label (14px) via `tv-offline-banner.tsx`, and TV toasts stack below it with `tvOfflineBannerStackTop`.

## TV scaling and 10-foot text

TV tokens are tuned for the 960×540dp reference canvas (1080p at density 320) and computed at
runtime from `Dimensions.get("window")` through `platforms/tv/ui/tv-scale.ts`:

- scale = clamp(shortest side / 540, 0.75, 1.5), applied to metrics, font sizes and named per-screen layout dimensions via `tvSize` (inline spacing and small chrome stay fixed);
- safe margins never drop below 5% of the corresponding window dimension for overscan;
- the content inset keeps its 32dp gap after the collapsed rail at the reference scale.

TV text stays on fixed 10-foot sizing (`allowFontScaling={false}` in `tv-text.tsx`, and the TV
text field/search): the kitchen-table distance and D-pad focus grid are designed around fixed
type sizes, so system font scaling is intentionally not honoured on TV. Phone text still follows
the system scale.

## Target canvas

The TV device reports 1920×1080 physical pixels at density 320, so the usable canvas is 960×540dp. TV tokens are tuned for that size and scale from its shortest side for 720p/4K panels and overscan.

## Research basis

- Amazon Fire TV design guidelines: 1080p = 960×540dp. Keep UI out of the outer 5% of each edge. Body text at least 14sp. Use cool, less saturated colors. Keep screens simple with few elements per screen. The launcher pattern is a left global nav with content tiles on the right. https://developer.amazon.com/docs/fire-tv/design-and-user-experience-guidelines.html
- Smashing Magazine, "Designing For TV" (2025): shelves are horizontal rows with the last item peeking from the edge. An odd column count gives the last visible item more room. Start type at 24 for body on TV and increase proportionally. Focus is created by contrast: colour inversion, border, or both. Sidebars suit TV better than top bars because the back-to-menu distance is shorter. Google suggests about 5% margins, Apple suggests 60pt top and bottom and 80pt sides. https://smashingmagazine.com/2025/09/designing-tv-principles-patterns-practical-guidance/
- Android TV layout and focus guidance (secondary sources, not verified against Google's own pages): 48dp horizontal and 27dp vertical margins, a thick focus ring combined with scale and colour shift, explicit focus paths.

## Live values (phone vs TV kit)

| Area              | Phone       | TV kit                                               | Why                                                                                      |
| ----------------- | ----------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Side margin       | 20          | 48 (`safeX`)                                         | ~5% overscan safe zone                                                                   |
| Top/bottom margin | 8           | 27 (`safeTop`/`safeBottom`, 5% of 540dp)             | 5% overscan floor                                                                        |
| Navigation        | bottom tabs | left rail, 64 wide (`railWidth`)                     | sidebar keeps back-to-menu short                                                         |
| Body text         | 16          | 15 (`tvFont.body`)                                   | TV kit as rendered today                                                                 |
| Hero title        | 32          | 40 (`tvFont.hero`)                                   | 10-foot scale                                                                            |
| Shelf item        | 116 wide    | 120×180 poster (`tvMetrics`)                         | as rendered today                                                                        |
| Focus             | 2dp ring    | 3dp border + 1.08 scale (`focusBorder`/`focusScale`) | outlines sit outside the item and get clipped at scroll edges; inset borders stay inside |
| Section gap       | 24          | 18 (`rowGap`)                                        | as rendered today                                                                        |
