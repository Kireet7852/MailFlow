import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radii } from '@/constants/theme';
import { ProviderBadge } from '@/src/components/ProviderBadge';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { formatShortTime } from '@/src/utils/email';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    colors,
    accounts,
    templates,
    history,
    loadTemplateIntoCompose,
  } = useMailFlow();

  const enabledAccounts = accounts.filter((a) => a.isEnabled);
  const sentCount = history.filter((h) => h.status === 'sent').length;
  const failedCount = history.filter((h) => h.status === 'failed').length;
  const recentTemplates = templates.slice(0, 3);
  const recentHistory = history.slice(0, 4);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 14, paddingBottom: 28 },
      ]}>
      {/* Top Greeting Header */}
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.brandName, { color: colors.primary }]}>
            MailFlow
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Multi-sender HTML email workspace
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/accounts')}
          style={[
            styles.accountsPill,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}>
          <Ionicons name="people-outline" size={16} color={colors.primary} />
          <Text style={[styles.accountsPillText, { color: colors.text }]}>
            {accounts.length} {accounts.length === 1 ? 'Account' : 'Accounts'}
          </Text>
        </Pressable>
      </View>

      {/* Primary Compose Hero Card */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: colors.primary },
        ]}>
        <View style={styles.heroTop}>
          <View style={styles.heroIconWrap}>
            <Ionicons name="mail-outline" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Compose Rich HTML Email</Text>
            <Text style={styles.heroDesc}>
              Preserve paragraphs, formatting, and clickable hyperlinks across one or multiple senders.
            </Text>
          </View>
        </View>

        <View style={styles.heroActions}>
          <Pressable
            onPress={() => router.push('/(tabs)/compose')}
            style={({ pressed }) => [
              styles.heroPrimaryBtn,
              pressed && { opacity: 0.9 },
            ]}>
            <Ionicons name="create-outline" size={18} color="#1A73E8" />
            <Text style={styles.heroPrimaryBtnText}>New Email</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/(tabs)/templates')}
            style={({ pressed }) => [
              styles.heroSecondaryBtn,
              pressed && { opacity: 0.85 },
            ]}>
            <Ionicons name="documents-outline" size={17} color="#FFFFFF" />
            <Text style={styles.heroSecondaryBtnText}>Templates</Text>
          </Pressable>
        </View>
      </View>

      {/* Delivery Summary Stats */}
      <View style={styles.statsRow}>
        <Pressable
          onPress={() => router.push('/accounts')}
          style={[
            styles.statCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.statValue, { color: colors.primary }]}>
            {enabledAccounts.length}
          </Text>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
            Active Senders
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/(tabs)/history')}
          style={[
            styles.statCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.statValue, { color: colors.success }]}>
            {sentCount}
          </Text>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
            Sent
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/(tabs)/history')}
          style={[
            styles.statCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text
            style={[
              styles.statValue,
              { color: failedCount > 0 ? colors.error : colors.textMuted },
            ]}>
            {failedCount}
          </Text>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
            Failed
          </Text>
        </Pressable>
      </View>

      {/* Connected Sender Accounts Section */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Sender Accounts
        </Text>
        <Pressable onPress={() => router.push('/accounts')}>
          <Text style={[styles.sectionLink, { color: colors.primary }]}>
            Manage
          </Text>
        </Pressable>
      </View>

      {accounts.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Ionicons name="shield-checkmark-outline" size={28} color={colors.primary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Connect Gmail or Outlook
          </Text>
          <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
            Sign in securely with OAuth 2.0 to send formatted HTML emails from one or multiple accounts.
          </Text>
          <Pressable
            onPress={() => router.push('/accounts')}
            style={[styles.pillButton, { backgroundColor: colors.primaryContainer }]}>
            <Text style={[styles.pillButtonText, { color: colors.onPrimaryContainer }]}>
              Add Sender Account
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.listStack}>
          {accounts.map((acc) => {
            const isHealthy = acc.authStatus === 'connected';
            return (
              <Pressable
                key={acc.id}
                onPress={() => router.push('/accounts')}
                style={[
                  styles.accountCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <ProviderBadge provider={acc.provider} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.accountEmail, { color: colors.text }]} numberOfLines={1}>
                    {acc.email}
                  </Text>
                  <Text style={[styles.accountMeta, { color: colors.textMuted }]} numberOfLines={1}>
                    {acc.label ? `${acc.label} • ` : ''}
                    {acc.isEnabled ? 'Enabled' : 'Paused'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor: isHealthy ? colors.success : colors.warning,
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Saved Email Body Templates */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Saved Body Templates
        </Text>
        <Pressable onPress={() => router.push('/(tabs)/templates')}>
          <Text style={[styles.sectionLink, { color: colors.primary }]}>
            View all
          </Text>
        </Pressable>
      </View>

      {recentTemplates.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
            No saved body templates yet. Create one in Templates or save directly from Compose.
          </Text>
        </View>
      ) : (
        <View style={styles.listStack}>
          {recentTemplates.map((tpl) => (
            <View
              key={tpl.id}
              style={[
                styles.templateCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Pressable
                style={{ flex: 1, gap: 4 }}
                onPress={() => router.push(`/templates/${tpl.id}`)}>
                <View style={styles.templateTitleRow}>
                  <Text style={[styles.templateName, { color: colors.text }]} numberOfLines={1}>
                    {tpl.name}
                  </Text>
                  {tpl.linkCount > 0 ? (
                    <View
                      style={[
                        styles.linkCountBadge,
                        { backgroundColor: colors.primaryContainer },
                      ]}>
                      <Ionicons name="link" size={12} color={colors.onPrimaryContainer} />
                      <Text
                        style={[
                          styles.linkCountText,
                          { color: colors.onPrimaryContainer },
                        ]}>
                        {tpl.linkCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  style={[styles.templateSnippet, { color: colors.textSecondary }]}
                  numberOfLines={2}>
                  {tpl.plainPreview || 'Empty body'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  loadTemplateIntoCompose(tpl);
                  router.push('/(tabs)/compose');
                }}
                style={[styles.useBtn, { backgroundColor: colors.primaryContainer }]}>
                <Text style={[styles.useBtnText, { color: colors.onPrimaryContainer }]}>
                  Use
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {/* Recent Sending Activity */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Recent Sends
        </Text>
        <Pressable onPress={() => router.push('/(tabs)/history')}>
          <Text style={[styles.sectionLink, { color: colors.primary }]}>
            History
          </Text>
        </Pressable>
      </View>

      {recentHistory.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
            No emails sent yet. Every real send attempt will be logged here with per-account status.
          </Text>
        </View>
      ) : (
        <View style={styles.listStack}>
          {recentHistory.map((item) => {
            const isSent = item.status === 'sent';
            return (
              <Pressable
                key={item.id}
                onPress={() => router.push(`/history/${item.id}`)}
                style={[
                  styles.historyCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <View style={styles.historyTop}>
                  <Text style={[styles.historySubject, { color: colors.text }]} numberOfLines={1}>
                    {item.subject}
                  </Text>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: isSent
                          ? colors.successContainer
                          : colors.errorContainer,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.statusBadgeText,
                        {
                          color: isSent
                            ? colors.onSuccessContainer
                            : colors.onErrorContainer,
                        },
                      ]}>
                      {isSent ? 'Sent' : 'Failed'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.historyMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                  From {item.accountEmail} → {item.toAddresses.join(', ')}
                </Text>
                <Text style={[styles.historyTime, { color: colors.textMuted }]}>
                  {formatShortTime(item.sentAt)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 16 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandName: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
  },
  accountsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  accountsPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  heroCard: {
    borderRadius: Radii.xl,
    padding: 18,
    gap: 16,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  heroIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  heroDesc: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 4,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
  },
  heroPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    borderRadius: Radii.pill,
  },
  heroPrimaryBtnText: {
    color: '#1A73E8',
    fontSize: 14.5,
    fontWeight: '700',
  },
  heroSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radii.pill,
  },
  heroSecondaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    borderRadius: Radii.lg,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  sectionLink: {
    fontSize: 14,
    fontWeight: '600',
  },
  emptyCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  pillButton: {
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: Radii.pill,
  },
  pillButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  listStack: {
    gap: 10,
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: Radii.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  accountEmail: {
    fontSize: 14,
    fontWeight: '600',
  },
  accountMeta: {
    fontSize: 12,
    marginTop: 1,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  templateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
  },
  templateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  templateName: {
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  linkCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  linkCountText: {
    fontSize: 11,
    fontWeight: '700',
  },
  templateSnippet: {
    fontSize: 13,
    lineHeight: 18,
  },
  useBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  useBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  historyCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  historySubject: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  statusBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  historyMeta: {
    fontSize: 13,
  },
  historyTime: {
    fontSize: 12,
  },
});
