import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Radii } from '@/constants/theme';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { EmailProvider } from '@/src/types/mailflow';

interface ProviderBadgeProps {
  provider: EmailProvider;
  compact?: boolean;
}

export function ProviderBadge({ provider, compact = false }: ProviderBadgeProps) {
  const { colors, colorScheme } = useMailFlow();

  const isGmail = provider === 'gmail';
  const iconName = isGmail ? 'gmail' : 'microsoft-outlook';
  const label = isGmail ? 'Gmail' : 'Outlook';
  const accent = isGmail ? colors.gmail : colors.outlook;
  const bg = isGmail
    ? colorScheme === 'dark'
      ? 'rgba(248, 113, 113, 0.16)'
      : 'rgba(234, 67, 53, 0.10)'
    : colorScheme === 'dark'
      ? 'rgba(56, 189, 248, 0.16)'
      : 'rgba(0, 120, 212, 0.10)';

  return (
    <View style={[styles.badge, { backgroundColor: bg }, compact && styles.compact]}>
      <MaterialCommunityIcons
        name={iconName}
        size={compact ? 13 : 15}
        color={accent}
      />
      <Text style={[styles.label, { color: accent }, compact && styles.compactLabel]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  compact: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  compactLabel: {
    fontSize: 11,
  },
});
