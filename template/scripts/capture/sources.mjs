/**
 * What the business has said outside its site's pages, saved by the run as text: its Google profile (`gbp.txt`), the
 * owner's answers (`answers.txt`), a social page (`facebook.txt`). Each is `capture/<name>.txt` and is cited by its
 * name, or as `<name>:<field>` (`gbp:hours`). `shared.txt` is the site's own shared lines, not a source.
 */
import { existsSync, readdirSync } from 'node:fs';

/** A citation's source name (`answers`, `gbp:hours` -> `gbp`), or null for a web address. */
export function sourceName(source) {
  const match = /^([a-z][a-z0-9-]*)(?::(?!\/\/).*)?$/i.exec(String(source ?? '').trim());
  return match ? match[1].toLowerCase() : null;
}

/** The named sources a capture folder holds: name -> its file, relative to the folder. */
export function namedSources(capture) {
  if (!existsSync(capture)) return new Map();
  return new Map(
    readdirSync(capture)
      .filter((name) => /^[a-z][a-z0-9-]*\.txt$/i.test(name) && name !== 'shared.txt')
      .map((name) => [name.replace(/\.txt$/, '').toLowerCase(), name]),
  );
}
