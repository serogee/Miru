# VS Code save formatting

The available VS Code user settings select `esbenp.prettier-vscode`, with
format on save enabled, four spaces, and single quotes. HTML overrides the
indentation to two spaces. The installed extension contains Prettier 3.7.4.

The Miru workspace record points directly to this repository folder. No
workspace settings, language override beyond the user TypeScript formatter
and HTML indentation settings, ancestor EditorConfig, formatter override, or
configured save-time import/fix action was found during inspection.

The project pins Prettier 3.7.4 and records the effective options. Remaining
Prettier defaults include semicolons, trailing commas, an 80-column print width,
and LF line endings. Git attributes preserve LF for source and documentation.

Run `npm run format:changed` before verification. It formats only files changed
against HEAD and untracked source files, respecting the ignore list. It checks
that a further formatter pass does not change its output. `npm run format:check`
performs the same verification without writing. Set `FORMAT_BASE` to a base
revision to check all files changed across several commits.

The configured formatter was run directly and repeated for stability. An
interactive Save inside a running VS Code window was not exercised. Other
profiles or extensions with unrecorded save behavior are outside this check.
