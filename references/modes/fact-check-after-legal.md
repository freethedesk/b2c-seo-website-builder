# Fact check: after the legal pass

Told the run checks again after the legal pass, `.built/` holds only the pages whose words changed since the last
check (`built-text -- --changed`). Check those, and `.built/shared.txt` where the change was to a shared part. A fact
the person gave for a change is in `capture/answers.txt`: cite it as `answers`. Keep `claims.json`'s entries and add
yours, but take out a flag whose claim the person had changed; `fact-check.json` holds this check's findings only.
