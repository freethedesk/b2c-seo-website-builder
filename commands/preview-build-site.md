---
description: "The no-questions preview: builds a website redesign's main pages from its address, marks the rest not built yet, and stops for review with an estimate for the full build. The build-site command with yes to its preview question, without asking it. With no address, a new site's questions, up to its preview"
argument-hint: "[address] [folder]"
---

# Preview a build

**Before spending anything**, unless the person typed this command with an address: confirm the address (or that it's
a new site), and say a preview takes about 20 minutes and around 12M tokens, mostly cache reads.

The site and folder: `$ARGUMENTS` (an address, then optionally a folder name). Read
`${CLAUDE_PLUGIN_ROOT}/commands/build-site.md`, and do as it says for an address whose answer to the preview question is
yes, without asking it. With no address, follow its new-site path (`${CLAUDE_PLUGIN_ROOT}/references/modes/new-site.md`,
`<plugin>` there being `${CLAUDE_PLUGIN_ROOT}`) with yes to the preview question, without asking it, up to its review,
then stop as a preview does. Its settings are the ones below.

## Settings

- Agents at once (`agents_at_once`): ${user_config.agents_at_once} (default 5).
- Model and effort per step (`step_models`, `step_efforts`): "${user_config.step_models}" and
  "${user_config.step_efforts}" (default blank).
- Preview page cap (`preview_pages`): ${user_config.preview_pages} (default 10).
- Legal pass (`legal_pass`): ${user_config.legal_pass} (default offer).
