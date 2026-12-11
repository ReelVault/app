# Design tokens

Two design sets, one per form factor:

- `phone/` — vertical phone layout (bottom tabs, 360dp-class screens). Values are unchanged from the phone design.
- `tv/` — landscape 10-foot layout for Android TV (left rail, shelves, large focus states).

`src/common/lib/theme.ts` selects the set from the build variant (`isTvBuild`, set by `EXPO_TV=1`). The TV build is a separate APK, so the switch happens at build time. A width breakpoint would only matter for phone tablets, which this app does not target.

## Target canvas

The TV device reports 1920×1080 physical pixels at density 320, so the usable canvas is 960×540dp. TV tokens are tuned for that size, not for 1920dp.

## Research basis

- Amazon Fire TV design guidelines: 1080p = 960×540dp. Keep UI out of the outer 5% of each edge. Body text at least 14sp. Use cool, less saturated colors. Keep screens simple with few elements per screen. The launcher pattern is a left global nav with content tiles on the right. https://developer.amazon.com/docs/fire-tv/design-and-user-experience-guidelines.html
- Smashing Magazine, "Designing For TV" (2025): shelves are horizontal rows with the last item peeking from the edge. An odd column count gives the last visible item more room. Start type at 24 for body on TV and increase proportionally. Focus is created by contrast: colour inversion, border, or both. Sidebars suit TV better than top bars because the back-to-menu distance is shorter. Google suggests about 5% margins, Apple suggests 60pt top and bottom and 80pt sides. https://smashingmagazine.com/2025/09/designing-tv-principles-patterns-practical-guidance/
- Android TV layout and focus guidance (secondary sources, not verified against Google's own pages): 48dp horizontal and 27dp vertical margins, a thick focus ring combined with scale and colour shift, explicit focus paths.

## Decisions taken from the research

| Area              | Phone       | TV                            | Why                                                                                      |
| ----------------- | ----------- | ----------------------------- | ---------------------------------------------------------------------------------------- |
| Side margin       | 20          | 48                            | ~5% overscan safe zone                                                                   |
| Top/bottom margin | 8           | 27 (header)                   | 5% of 540dp                                                                              |
| Navigation        | bottom tabs | left rail, 176 wide           | sidebar keeps back-to-menu short                                                         |
| Body text         | 16          | 24                            | viewing distance                                                                         |
| Hero title        | 32          | 52                            | 10-foot scale                                                                            |
| Shelf item        | 116 wide    | 152 wide poster               | 4 posters visible, last one peeks                                                        |
| Focus             | 2dp ring    | 4dp inset border + 1.06 scale | outlines sit outside the item and get clipped at scroll edges; inset borders stay inside |
| Section gap       | 24          | 32                            | fewer elements per screen                                                                |
