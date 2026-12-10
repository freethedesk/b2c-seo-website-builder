# Fact check: in parts

A site of more than 25 pages is checked in parts, each by its own fact check, at once. Told your part (k), read the
pairs, copies and figures `.built/pairs/part-<k>.txt` lists, and nothing of another part's. Part 1 also reads what
every page shares, the jobs, the photo sheets and the reviews. Write `claims-<k>.json` and `fact-check-<k>.json`, in
the shapes your instructions give; your checks are `npm run check:claims -- --part <k>` and
`npm run apply-findings -- --part <k>`. After the build, check only your part's changed pages, and fix only your own
findings. The run merges the parts.
