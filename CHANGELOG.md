# Changelog

## [1.0.4] - 2026-12-19

### Changed

- Widen the trash-can body and lid, soften the taper, and increase the handle stroke so the icon’s main subject feels sturdier and better balanced at plugin-card sizes.

## [1.0.3] - 2026-12-19

### Changed

- Redesigned the plugin-page icon as a bold blue-gradient trash can with a transparent speech-bubble cutout and teal message dots, matching the flat gradient style of the other DSH plugin icons.

## [1.0.2] - 2026-12-19

### Fixed

- Remove the class-name mismatch that let the screen-reader count sentence render inside the blue sidebar pill. The badge now shows only the number and exposes the full “回收站中有 N 个会话” sentence through `aria-label`, so it remains available to assistive technology without appearing as visible text.

## [1.0.1] - 2026-12-19

### Fixed

- Flatten locale dictionaries before registration so dotted keys for the session menu, dialogs, notices, toasts, and errors resolve to the active language instead of a fallback key.
- Use the host product-icon geometry and 14px menu icon box for the “Move to trash” action so it matches the other session menu icons.

## [1.0.0] - 2026-12-19

### Added

- Left-sidebar Trash entry with a count badge.
- Session menu action to move a session to the trash, with an Undo notice.
- Trash page with search, restore, permanent delete, and empty trash.
- Confirmation before stopping active turns, background jobs, or scheduled tasks.
- Persistent trash and tombstone records through the DSH storage domain.
- Session query filtering and event handling so trashed sessions stay out of the sidebar and search.
- Hardened loopback route handling with same-origin and plugin-header checks.
- Chinese and English UI copy, original icon, and plugin-management metadata.
