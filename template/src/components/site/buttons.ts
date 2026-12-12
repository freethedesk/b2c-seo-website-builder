import { buttonVariants, type ButtonVariant } from '@/components/common/button';

/**
 * Each button variant's classes by name, from `buttonVariants` (components/common/button.tsx), for a component that
 * builds its own class list. New code takes `Button`, or `buttonVariants({ variant })` on a link.
 */
export const BUTTON: Record<ButtonVariant, string> = {
  primary: buttonVariants({ variant: 'primary' }),
  secondary: buttonVariants({ variant: 'secondary' }),
  onDarkPrimary: buttonVariants({ variant: 'onDarkPrimary' }),
  onDark: buttonVariants({ variant: 'onDark' }),
};

export type ButtonKind = ButtonVariant;
