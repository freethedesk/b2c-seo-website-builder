#!/usr/bin/env node
/**
 * Cuts a tall screenshot into screen-sized pieces, so a whole page can be looked at piece by piece: a full-page shot
 * of a phone can be 30,000 pixels tall, too tall to read as one image.
 *
 *   node scripts/tiles.mjs <shot.png> [<shot.png> ...] [--height 1600] [--width 900]
 *
 * Writes <shot>-1.jpg, <shot>-2.jpg, ... beside each shot, each `--width` pixels wide and at most `--height` tall.
 */
import { resolve } from 'node:path';

import sharp from 'sharp';

const flag = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : Number(process.argv[at + 1]);
};
const USAGE = 'usage: node scripts/tiles.mjs <shot.png> [<shot.png> ...] [--height 1600] [--width 900]   writes <shot>-1.jpg, -2.jpg ... beside each shot';
if (process.argv.includes('--help')) {
  console.log(USAGE);
  process.exit(0);
}
const shots = process.argv.slice(2).filter((arg, at, all) => !arg.startsWith('--') && !all[at - 1]?.startsWith('--'));
if (!shots.length) {
  console.error(USAGE);
  process.exit(2);
}
const width = flag('width', 900);
const height = flag('height', 1600);
for (const shot of shots) {
  const file = resolve(shot);
  const size = await sharp(file).metadata();
  const out = Math.min(width, size.width);
  const step = Math.round((height * size.width) / out);
  let count = 0;
  for (let top = 0; top < size.height; top += step) {
    count += 1;
    await sharp(file)
      .extract({ left: 0, top, width: size.width, height: Math.min(step, size.height - top) })
      .resize({ width: out })
      .jpeg({ quality: 72 })
      .toFile(file.replace(/\.[a-z]+$/i, `-${count}.jpg`));
  }
  console.log(`tiles: ${shot} -> ${count} piece${count === 1 ? '' : 's'}`);
}
