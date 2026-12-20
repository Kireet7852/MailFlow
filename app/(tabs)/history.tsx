import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Radii } from '@/constants/theme';
import { ProviderBadge } from '@/src/components/ProviderBadge';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { SendStatus } from '@/src/types/mailflow';
import { formatDateTime } from '@/src/utils/email';

type FilterType = 'all' | SendStatus;

export default function HistoryScreen() {
  const router = useRouter();
  const { colors, history, refreshHistory } = useMailFlow();

  const [filter, setFilter] = useState<FilterType>('all');
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (!q) return true;
      return (
        item.subject.toLowerCase().includes(q) ||
        item.accountEmail.toLowerCase().includes(q) ||
        item.toAddresses.some((e) => e.toLowerCase().includes(q)) ||
        (item.errorMessage?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [filter, history, query]);

  const counts = useMemo(
    () => ({
      all: history.length,
      sent: history.filter((h) => h.status === 'sent').length,
      failed: history.filter((h) => h.status === 'failed').length,
    }),
    [history]
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshHistory();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.controls}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search subject, sender, or recipient..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={17} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filterRow}>
          {(['all', 'sent', 'failed'] as FilterType[]).map((key) => {
            const active = filter === key;
            const label =
              key === 'all'
                ? `All (${counts.all})`
                : key === 'sent'
                  ? `Sent (${counts.sent})`
                  : `Failed (${counts.failed})`;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active
                      ? colors.primaryContainer
                      : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: active
                        ? colors.onPrimaryContainer
                        : colors.textSecondary,
                    },
                  ]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }>
        {filtered.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="time-outline" size={32} color={colors.primary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No sending records
            </Text>
            <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
              Every real send attempt—whether delivered or failed—is logged locally with sender, recipient, timestamp, and error details.
            </Text>
          </View>
        ) : (
          filtered.map((item) => {
            const isSent = item.status === 'sent';
            return (
              <Pressable
                key={item.id}
                onPress={() => router.push(`/history/${item.id}`)}
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <View style={styles.cardTop}>
                  <ProviderBadge provider={item.provider} compact />
                  <Text
                    style={[styles.senderEmail, { color: colors.textSecondary }]}
                    numberOfLines={1}>
                    {item.accountEmail}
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
                    <Ionicons
                      name={isSent ? 'checkmark-circle' : 'alert-circle'}
                      size={12}
                      color={
                        isSent
                          ? colors.onSuccessContainer
                          : colors.onErrorContainer
                      }
                    />
                    <Text
                      style={[
                        styles.statusText,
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

                <Text
                  style={[styles.subjectText, { color: colors.text }]}
                  numberOfLines={1}>
                  {item.subject}
                </Text>

                <Text
                  style={[styles.recipientsText, { color: colors.textSecondary }]}
                  numberOfLines={1}>
                  To: {item.toAddresses.join(', ')}
                </Text>

                {item.status === 'failed' && item.errorMessage ? (
                  <View
                    style={[
                      styles.errorBanner,
                      { backgroundColor: colors.errorContainer },
                    ]}>
                    <Text
                      style={[
                        styles.errorBannerText,
                        { color: colors.onErrorContainer },
                      ]}
                      numberOfLines={2}>
                      {item.errorMessage}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.cardFooter}>
                  <Text style={[styles.dateText, { color: colors.textMuted }]}>
                    {formatDateTime(item.sentAt)}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={colors.textMuted}
                  />
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  controls: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  listContent: {
    padding: 16,
    paddingTop: 8,
    gap: 10,
    paddingBottom: 28,
  },
  emptyCard: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  senderEmail: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  subjectText: {
    fontSize: 15.5,
    fontWeight: '700',
    marginTop: 2,
  },
  recipientsText: {
    fontSize: 13,
  },
  errorBanner: {
    borderRadius: Radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 2,
  },
  errorBannerText: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  dateText: {
    fontSize: 12,
  },
});
