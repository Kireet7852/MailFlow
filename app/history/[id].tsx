import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Radii } from '@/constants/theme';
import { ProviderBadge } from '@/src/components/ProviderBadge';
import { RichHtmlPreview } from '@/src/components/RichHtmlPreview';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { formatDateTime } from '@/src/utils/email';

export default function HistoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, history, updateDraft } = useMailFlow();

  const record = useMemo(
    () => history.find((item) => item.id === id) ?? null,
    [history, id]
  );

  if (!record) {
    return (
      <View style={[styles.missing, { backgroundColor: colors.background }]}>
        <Text style={[styles.missingText, { color: colors.textSecondary }]}>
          History record not found.
        </Text>
      </View>
    );
  }

  const isSent = record.status === 'sent';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}>
        <View
          style={[
            styles.statusCard,
            {
              backgroundColor: isSent
                ? colors.successContainer
                : colors.errorContainer,
              borderColor: isSent ? colors.success : colors.error,
            },
          ]}>
          <Ionicons
            name={isSent ? 'checkmark-circle' : 'alert-circle'}
            size={24}
            color={isSent ? colors.onSuccessContainer : colors.onErrorContainer}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.statusTitle,
                {
                  color: isSent
                    ? colors.onSuccessContainer
                    : colors.onErrorContainer,
                },
              ]}>
              {isSent ? 'Email Delivered' : 'Delivery Failed'}
            </Text>
            <Text
              style={[
                styles.statusSub,
                {
                  color: isSent
                    ? colors.onSuccessContainer
                    : colors.onErrorContainer,
                },
              ]}
              selectable>
              {formatDateTime(record.sentAt)}
              {record.providerMessageId
                ? ` • ID: ${record.providerMessageId}`
                : ''}
            </Text>
            {record.errorMessage ? (
              <Text
                style={[styles.errorDetail, { color: colors.onErrorContainer }]}
                selectable>
                {record.errorMessage}
              </Text>
            ) : null}
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.row}>
            <Text style={[styles.key, { color: colors.textMuted }]}>From</Text>
            <View style={styles.senderVal}>
              <ProviderBadge provider={record.provider} compact />
              <Text style={[styles.val, { color: colors.text }]} selectable>
                {record.accountEmail}
              </Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={[styles.key, { color: colors.textMuted }]}>To</Text>
            <Text style={[styles.val, { color: colors.text }]} selectable>
              {record.toAddresses.join(', ')}
            </Text>
          </View>

          {record.ccAddresses.length > 0 ? (
            <View style={styles.row}>
              <Text style={[styles.key, { color: colors.textMuted }]}>CC</Text>
              <Text style={[styles.val, { color: colors.text }]} selectable>
                {record.ccAddresses.join(', ')}
              </Text>
            </View>
          ) : null}

          {record.bccAddresses.length > 0 ? (
            <View style={styles.row}>
              <Text style={[styles.key, { color: colors.textMuted }]}>BCC</Text>
              <Text style={[styles.val, { color: colors.text }]} selectable>
                {record.bccAddresses.join(', ')}
              </Text>
            </View>
          ) : null}

          <View style={styles.row}>
            <Text style={[styles.key, { color: colors.textMuted }]}>Subj</Text>
            <Text style={[styles.subjectVal, { color: colors.text }]} selectable>
              {record.subject}
            </Text>
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Sent HTML Body
        </Text>
        <RichHtmlPreview htmlBody={record.htmlBody} minHeight={200} />
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        <Pressable
          onPress={() => {
            // Load only HTML body into compose; subject stays independent/manual
            updateDraft({ htmlBody: record.htmlBody }, true);
            router.replace('/(tabs)/compose');
          }}
          style={[styles.reuseBtn, { backgroundColor: colors.primaryContainer }]}>
          <Ionicons name="copy-outline" size={17} color={colors.onPrimaryContainer} />
          <Text style={[styles.reuseBtnText, { color: colors.onPrimaryContainer }]}>
            Load Body into Compose
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingText: {
    fontSize: 15,
    fontWeight: '600',
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  statusSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  errorDetail: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
    fontWeight: '500',
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  key: {
    width: 38,
    fontSize: 13,
    fontWeight: '600',
    paddingTop: 2,
  },
  senderVal: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  val: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  subjectVal: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  reuseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: Radii.pill,
  },
  reuseBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
});
