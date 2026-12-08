/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#173B67',
    background: '#FCFDFF',
    backgroundElement: '#EEF4FA',
    backgroundSelected: '#DCEBFA',
    textSecondary: '#62758A',
    primary: '#173B67',
    accent: '#438AC5',
    blueTint: '#E9F3FC',
    sky: '#72B7F0',
    lime: '#B9DCFF',
    surface: '#F2F6FB',
    border: '#DFE8F1',
  },
  dark: {
    text: '#EFF6FC',
    background: '#102B4D',
    backgroundElement: '#173B67',
    backgroundSelected: '#244B76',
    textSecondary: '#C4D5E6',
    primary: '#173B67',
    accent: '#72B7F0',
    blueTint: '#244B76',
    sky: '#72B7F0',
    lime: '#B9DCFF',
    surface: '#173B67',
    border: '#355B81',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = {
  regular: 'IBMPlexSansArabic_400Regular',
  medium: 'IBMPlexSansArabic_500Medium',
  semiBold: 'IBMPlexSansArabic_600SemiBold',
  bold: 'IBMPlexSansArabic_700Bold',
  mono: 'monospace',
} as const;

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
