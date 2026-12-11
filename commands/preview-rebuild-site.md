---
description: "A preview of a redesign from a site's address: the main pages built for you to review, the rest marked not built yet. The rebuild-site command with yes to its preview question, without asking it"
argument-hint: "[site address] [folder]"
---

# Preview a redesign

The site and folder: `$ARGUMENTS` (an address, then optionally a folder name). Read
`${CLAUDE_PLUGIN_ROOT}/commands/rebuild-site.md`, and do as it says for an address whose answer to the preview question is
yes, without asking it. With no address, start where it starts with neither. Its settings are the ones below.

## Settings

- Agents at once (`agents_at_once`): ${user_config.agents_at_once} (default 5).
- Model and effort per step (`step_models`, `step_efforts`): "${user_config.step_models}" and
  "${user_config.step_efforts}" (default blank).
- Preview page cap (`preview_pages`): ${user_config.preview_pages} (default 10).
- Google reviews (`google_reviews`): ${user_config.google_reviews} (default use).
- Legal pass (`legal_pass`): ${user_config.legal_pass} (default offer).
