/**
 * What the business said outside its site, saved as `capture/<name>.txt` (gbp, answers, facebook) and cited by name
 * or `<name>:<field>` (`gbp:hours`). `shared.txt` is not a source.
 */
import { existsSync, readdirSync } from 'node:fs';

/** A citation's source name (`answers`, `gbp:hours` -> `gbp`), or null for a web address. */
export function sourceName(source) {
  const match = /^([a-z][a-z0-9-]*)(?::(?!\/\/).*)?$/i.exec(String(source ?? '').trim());
  return match ? match[1].toLowerCase() : null;
}

export function namedSources(capture) {
  if (!existsSync(capture)) return new Map();
  return new Map(
    readdirSync(capture)
      .filter((name) => /^[a-z][a-z0-9-]*\.txt$/i.test(name) && name !== 'shared.txt')
      .map((name) => [name.replace(/\.txt$/, '').toLowerCase(), name]),
  );
}
