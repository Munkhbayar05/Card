/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0B1220',
    background: '#F5F6F8',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E6E8EC',
    textSecondary: '#5E6573',
    border: '#E3E5EA',
    primary: '#0A5BD8',
    success: '#13854E',
    danger: '#C9302C',
    warning: '#B26A00',
    frozen: '#2F8BD0',
  },
  dark: {
    text: '#F2F4F7',
    background: '#0A0C10',
    backgroundElement: '#171A20',
    backgroundSelected: '#262A32',
    textSecondary: '#9AA1AD',
    border: '#272B33',
    primary: '#4C8DF6',
    success: '#3CC27F',
    danger: '#F0625D',
    warning: '#F2A93B',
    frozen: '#6BB8F0',
  },
} as const;

/** Card face palettes. Kept apart from UI colors: a card looks the same in light and dark mode. */
export const CardDesigns = {
  midnight: { base: '#121A2E', accent: '#2A3B66', text: '#FFFFFF' },
  ocean: { base: '#0B4F7C', accent: '#1886B8', text: '#FFFFFF' },
  gold: { base: '#6E5320', accent: '#B8913F', text: '#FFFDF6' },
  graphite: { base: '#2B2D31', accent: '#55595F', text: '#FFFFFF' },
} as const;

export const Radius = { sm: 8, md: 12, lg: 16, xl: 20 } as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
