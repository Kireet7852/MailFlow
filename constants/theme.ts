import { Platform } from 'react-native';

export interface AppColorPalette {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  background: string;
  surface: string;
  surfaceVariant: string;
  surfaceElevated: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderSubtle: string;
  success: string;
  successContainer: string;
  onSuccessContainer: string;
  error: string;
  errorContainer: string;
  onErrorContainer: string;
  warning: string;
  warningContainer: string;
  onWarningContainer: string;
  gmail: string;
  outlook: string;
  tint: string;
  icon: string;
  tabIconDefault: string;
  tabIconSelected: string;
  tabBarBackground: string;
}

export const AppColors: Record<'light' | 'dark', AppColorPalette> = {
  light: {
    primary: '#1A73E8',
    onPrimary: '#FFFFFF',
    primaryContainer: '#E8F0FE',
    onPrimaryContainer: '#0B469B',
    secondary: '#475569',
    secondaryContainer: '#EFF3F8',
    onSecondaryContainer: '#1E293B',
    background: '#F6F8FC',
    surface: '#FFFFFF',
    surfaceVariant: '#F1F5F9',
    surfaceElevated: '#FFFFFF',
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    border: '#DCE3EE',
    borderSubtle: '#EBF0F7',
    success: '#16A34A',
    successContainer: '#DCFCE7',
    onSuccessContainer: '#166534',
    error: '#DC2626',
    errorContainer: '#FEE2E2',
    onErrorContainer: '#991B1B',
    warning: '#D97706',
    warningContainer: '#FEF3C7',
    onWarningContainer: '#92400E',
    gmail: '#EA4335',
    outlook: '#0078D4',
    tint: '#1A73E8',
    icon: '#64748B',
    tabIconDefault: '#64748B',
    tabIconSelected: '#1A73E8',
    tabBarBackground: '#FFFFFF',
  },
  dark: {
    primary: '#60A5FA',
    onPrimary: '#062044',
    primaryContainer: '#172E54',
    onPrimaryContainer: '#BFDBFE',
    secondary: '#94A3B8',
    secondaryContainer: '#1E293B',
    onSecondaryContainer: '#E2E8F0',
    background: '#0B111B',
    surface: '#131C2B',
    surfaceVariant: '#1B273A',
    surfaceElevated: '#182336',
    text: '#F1F5F9',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    border: '#27354D',
    borderSubtle: '#1D293D',
    success: '#4ADE80',
    successContainer: '#123524',
    onSuccessContainer: '#BBF7D0',
    error: '#F87171',
    errorContainer: '#3F161D',
    onErrorContainer: '#FECACA',
    warning: '#FBBF24',
    warningContainer: '#3D2A0F',
    onWarningContainer: '#FDE68A',
    gmail: '#F87171',
    outlook: '#38BDF8',
    tint: '#60A5FA',
    icon: '#94A3B8',
    tabIconDefault: '#94A3B8',
    tabIconSelected: '#60A5FA',
    tabBarBackground: '#101826',
  },
};

// Backwards-compatible export for template helpers
export const Colors = {
  light: {
    text: AppColors.light.text,
    background: AppColors.light.background,
    tint: AppColors.light.tint,
    icon: AppColors.light.icon,
    tabIconDefault: AppColors.light.tabIconDefault,
    tabIconSelected: AppColors.light.tabIconSelected,
  },
  dark: {
    text: AppColors.dark.text,
    background: AppColors.dark.background,
    tint: AppColors.dark.tint,
    icon: AppColors.dark.icon,
    tabIconDefault: AppColors.dark.tabIconDefault,
    tabIconSelected: AppColors.dark.tabIconSelected,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;
