# Ordinal 0.6.9 — interface refinement

The original Ordinal visual identity is deliberately retained: Geist font, existing logos, wallpaper illustrations, warm paper background, orange accent, private-window theme and companion art. Native toolbar and sidebar geometry remain unchanged.

- New-tab quick actions surface the currently selected search engine (click to search once with another engine), tab switcher, Spaces and current-window History where supported. No fake activity or external suggestions. Private windows exclude regular Spaces/history.
- Vertical tabs have a compact, optional inline filter. Type a title, URL or group name; Enter selects the first result, Escape clears. Filtering never moves or closes tabs and does not change saved groups. Active tab has a restrained accent and control spacing is stable on hover.
- Settings show the current search and protection state, grouped actions, and a quick keyboard shortcut guide.
- Dialogs isolate keyboard focus from background UI and restore it when closed. Hidden and disabled controls are skipped by keyboard traversal. Focus rings, touch targets, compact layout and reduced-motion behavior are refined.
- Existing 0.6.8 native navigation, ad protection, profile, migration and search engine routing stay intact.

The Windows native smoke captures home, compact-width home and Settings using an isolated CI profile. Android emulator exercises the real mobile quick actions and tab filter. No public release/website replacement is implied by these preview builds.
