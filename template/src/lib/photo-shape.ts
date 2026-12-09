import { z } from 'zod';

/**
 * How a block frames a photo: its `shape` (the frame's width to height, or `own`, the photo's own) and its `focus`
 * (the part of the photo the frame keeps when it cuts). Content names them; the blocks turn them into whole class
 * names (Tailwind finds only those) and an `object-position`. A theme never writes `object-position` for a photo.
 */

export const SHAPES = ['own', '1/1', '4/5', '3/4', '4/3', '3/2', '16/9'] as const;
export type Shape = (typeof SHAPES)[number];
export type CutShape = Exclude<Shape, 'own'>;

/** Named focus points, as `object-position`. `upper` and `lower` are a little either side of the middle. */
const POINTS = {
  center: '50% 50%',
  top: '50% 0%',
  upper: '50% 40%',
  lower: '50% 60%',
  bottom: '50% 100%',
  left: '0% 50%',
  right: '100% 50%',
} as const;
export type FocusPoint = keyof typeof POINTS;
/** A named point, or where to keep as `x% y%` from the top left (`30% 20%`: a face left of centre, near the top). */
export type Focus = FocusPoint | `${number}% ${number}%`;

export const shapeSchema = z.enum(SHAPES);
export const focusSchema = z
  .string()
  .regex(/^(center|top|upper|lower|bottom|left|right|(100|\d{1,2})% (100|\d{1,2})%)$/, 'a focus: center, top, upper, lower, bottom, left, right, or "x% y%"')
  .transform((v) => v as Focus);

/** The `object-position` for a focus; none for the middle, which is the default. */
export function focusStyle(focus?: Focus): { objectPosition: string } | undefined {
  if (!focus || focus === 'center') return undefined;
  return { objectPosition: focus in POINTS ? POINTS[focus as FocusPoint] : focus };
}

/** Width over height. */
export function ratioOf(shape: CutShape): number {
  const [w, h] = shape.split('/').map(Number);
  return w / h;
}

/** Wider than tall. */
export const isLandscape = (image: { width: number; height: number }) => image.width > image.height;

/* Whole class names per breakpoint, so Tailwind sees each one. `own` undoes a smaller screen's frame. */
export const ASPECT: Record<'base' | 'sm' | 'md' | 'lg', Record<Shape, string>> = {
  base: { own: 'aspect-auto h-auto', '1/1': 'aspect-square', '4/5': 'aspect-[4/5]', '3/4': 'aspect-[3/4]', '4/3': 'aspect-[4/3]', '3/2': 'aspect-[3/2]', '16/9': 'aspect-[16/9]' },
  sm: { own: 'sm:aspect-auto sm:h-auto', '1/1': 'sm:aspect-square', '4/5': 'sm:aspect-[4/5]', '3/4': 'sm:aspect-[3/4]', '4/3': 'sm:aspect-[4/3]', '3/2': 'sm:aspect-[3/2]', '16/9': 'sm:aspect-[16/9]' },
  md: { own: 'md:aspect-auto md:h-auto', '1/1': 'md:aspect-square', '4/5': 'md:aspect-[4/5]', '3/4': 'md:aspect-[3/4]', '4/3': 'md:aspect-[4/3]', '3/2': 'md:aspect-[3/2]', '16/9': 'md:aspect-[16/9]' },
  lg: { own: 'lg:aspect-auto lg:h-auto', '1/1': 'lg:aspect-square', '4/5': 'lg:aspect-[4/5]', '3/4': 'lg:aspect-[3/4]', '4/3': 'lg:aspect-[4/3]', '3/2': 'lg:aspect-[3/2]', '16/9': 'lg:aspect-[16/9]' },
};

/**
 * The frame on a phone, where a photo runs across the screen: the shape itself where it is wider than tall, else
 * `strip` (a portrait frame across a phone would fill the screen).
 */
export function phoneShape(shape: Shape, strip: CutShape): Shape {
  return shape === 'own' || ratioOf(shape) > 1 ? shape : strip;
}
