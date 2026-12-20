import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { sendEmailBatch } from '@/src/services/emailSender';
import { SenderAccount, SendResultItem } from '@/src/types/mailflow';
import { extractLinksFromHtml, sanitizeEmailHtml } from '@/src/utils/html';

export default function PreviewScreen() {
  const router = useRouter();
  const {
    colors,
    accounts,
    draft,
    settings,
    refreshHistory,
    resetDraft,
  } = useMailFlow();

  const [isSending, setIsSending] = useState(false);
  const [resultsByAccount, setResultsByAccount] = useState<
    Record<string, SendResultItem>
  >({});
  const sendLockRef = useRef(false);

  const selectedAccounts = useMemo(
    () =>
      accounts.filter(
        (a) => a.isEnabled && draft.selectedAccountIds.includes(a.id)
      ),
    [accounts, draft.selectedAccountIds]
  );

  const cleanHtml = useMemo(
    () => sanitizeEmailHtml(draft.htmlBody),
    [draft.htmlBody]
  );

  const links = useMemo(() => extractLinksFromHtml(cleanHtml), [cleanHtml]);

  const resultList = Object.values(resultsByAccount);
  const hasAnyResults = resultList.length > 0;
  const failedAccounts = selectedAccounts.filter(
    (acc) => resultsByAccount[acc.id]?.status === 'failed'
  );
  const allSucceeded =
    selectedAccounts.length > 0 &&
    selectedAccounts.every((acc) => resultsByAccount[acc.id]?.status === 'sent');

  const executeSend = async (targetAccounts: SenderAccount[]) => {
    if (sendLockRef.current || targetAccounts.length === 0) return;
    sendLockRef.current = true;
    setIsSending(true);

    try {
      const results = await sendEmailBatch({
        accounts: targetAccounts,
        toAddresses: draft.toAddresses,
        ccAddresses: draft.ccAddresses,
        bccAddresses: draft.bccAddresses,
        subject: draft.subject.trim(),
        htmlBody: cleanHtml,
        settings,
      });

      setResultsByAccount((prev) => {
        const next = { ...prev };
        for (const item of results) {
          next[item.accountId] = item;
        }
        return next;
      });

      await refreshHistory();
    } catch (error) {
      Alert.alert(
        'Send Error',
        error instanceof Error ? error.message : 'Failed to execute send batch.'
      );
    } finally {
      setIsSending(false);
      sendLockRef.current = false;
    }
  };

  const handleSendPress = () => {
    if (isSending || allSucceeded) return;
    const targets = hasAnyResults ? failedAccounts : selectedAccounts;
    if (targets.length === 0) return;

    if (settings.confirmBeforeSend) {
      const senderNames = targets.map((a) => a.email).join('\n• ');
      Alert.alert(
        targets.length > 1
          ? `Send from ${targets.length} accounts?`
          : 'Send Email?',
        `Subject: ${draft.subject.trim()}\nRecipients: ${draft.toAddresses.join(', ')}\n\nFrom:\n• ${senderNames}`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: targets.length > 1 ? 'Send All' : 'Send',
            onPress: () => executeSend(targets),
          },
        ]
      );
    } else {
      executeSend(targets);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}>
        {/* Envelope Details Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            SENDER ACCOUNTS ({selectedAccounts.length})
          </Text>

          <View style={styles.senderList}>
            {selectedAccounts.map((acc) => {
              const res = resultsByAccount[acc.id];
              return (
                <View
                  key={acc.id}
                  style={[
                    styles.senderRow,
                    {
                      backgroundColor: colors.surfaceVariant,
                      borderColor: colors.borderSubtle,
                    },
                  ]}>
                  <View style={styles.senderRowTop}>
                    <ProviderBadge provider={acc.provider} compact />
                    <Text
                      style={[styles.senderEmail, { color: colors.text }]}
                      numberOfLines={1}>
                      {acc.email}
                    </Text>

                    {isSending && !res ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : res ? (
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor:
                              res.status === 'sent'
                                ? colors.successContainer
                                : colors.errorContainer,
                          },
                        ]}>
                        <Ionicons
                          name={
                            res.status === 'sent'
                              ? 'checkmark-circle'
                              : 'alert-circle'
                          }
                          size={13}
                          color={
                            res.status === 'sent'
                              ? colors.onSuccessContainer
                              : colors.onErrorContainer
                          }
                        />
                        <Text
                          style={[
                            styles.statusBadgeText,
                            {
                              color:
                                res.status === 'sent'
                                  ? colors.onSuccessContainer
                                  : colors.onErrorContainer,
                            },
                          ]}>
                          {res.status === 'sent' ? 'Sent' : 'Failed'}
                        </Text>
                      </View>
                    ) : (
                      <Text style={[styles.readyText, { color: colors.textMuted }]}>
                        Ready
                      </Text>
                    )}
                  </View>

                  {res?.status === 'sent' && res.providerMessageId ? (
                    <Text
                      style={[styles.resultMeta, { color: colors.success }]}
                      selectable>
                      Delivered • ID: {res.providerMessageId}
                    </Text>
                  ) : null}

                  {res?.status === 'failed' && res.errorMessage ? (
                    <Text
                      style={[styles.resultMeta, { color: colors.error }]}
                      selectable>
                      {res.errorMessage}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.metaRow}>
            <Text style={[styles.metaKey, { color: colors.textMuted }]}>To</Text>
            <Text style={[styles.metaVal, { color: colors.text }]} selectable>
              {draft.toAddresses.join(', ')}
            </Text>
          </View>

          {draft.ccAddresses.length > 0 ? (
            <View style={styles.metaRow}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>CC</Text>
              <Text style={[styles.metaVal, { color: colors.text }]} selectable>
                {draft.ccAddresses.join(', ')}
              </Text>
            </View>
          ) : null}

          {draft.bccAddresses.length > 0 ? (
            <View style={styles.metaRow}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>BCC</Text>
              <Text style={[styles.metaVal, { color: colors.text }]} selectable>
                {draft.bccAddresses.join(', ')}
              </Text>
            </View>
          ) : null}

          <View style={styles.metaRow}>
            <Text style={[styles.metaKey, { color: colors.textMuted }]}>Subj</Text>
            <Text
              style={[styles.metaSubject, { color: colors.text }]}
              selectable>
              {draft.subject.trim()}
            </Text>
          </View>
        </View>

        {/* Rendered HTML Preview */}
        <View style={styles.previewHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Formatted HTML Body
          </Text>
          <Text style={[styles.hintText, { color: colors.textMuted }]}>
            Tap links to test
          </Text>
        </View>

        <RichHtmlPreview htmlBody={cleanHtml} minHeight={200} />

        {/* Hyperlink Verification Card */}
        {links.length > 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.linksTitleRow}>
              <Ionicons name="link" size={16} color={colors.primary} />
              <Text style={[styles.linksTitle, { color: colors.text }]}>
                Included Hyperlinks ({links.length})
              </Text>
            </View>
            {links.map((link, idx) => (
              <Pressable
                key={`${link.href}-${idx}`}
                onPress={() => {
                  WebBrowser.openBrowserAsync(link.href).catch(() => undefined);
                }}
                style={[
                  styles.linkItem,
                  {
                    backgroundColor: colors.surfaceVariant,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.linkAnchor, { color: colors.text }]}>
                    {link.text}
                  </Text>
                  <Text
                    style={[styles.linkUrl, { color: colors.primary }]}
                    numberOfLines={1}
                    selectable>
                    {link.href}
                  </Text>
                </View>
                <Ionicons name="open-outline" size={16} color={colors.primary} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {allSucceeded ? (
          <View
            style={[
              styles.doneBanner,
              {
                backgroundColor: colors.successContainer,
                borderColor: colors.success,
              },
            ]}>
            <Ionicons
              name="checkmark-done-circle"
              size={22}
              color={colors.onSuccessContainer}
            />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.doneBannerTitle,
                  { color: colors.onSuccessContainer },
                ]}>
                Sent Successfully
              </Text>
              <Text
                style={[
                  styles.doneBannerSub,
                  { color: colors.onSuccessContainer },
                ]}>
                All selected sender accounts completed delivery and were logged in History.
              </Text>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Action Bar */}
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        {allSucceeded ? (
          <>
            <Pressable
              onPress={() => router.replace('/(tabs)/history')}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surfaceVariant },
              ]}>
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                View History
              </Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                await resetDraft();
                router.replace('/(tabs)/compose');
              }}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
              <Ionicons name="checkmark" size={18} color={colors.onPrimary} />
              <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
                New Email
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              disabled={isSending}
              onPress={() => router.back()}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surfaceVariant,
                  opacity: isSending ? 0.5 : 1,
                },
              ]}>
              <Ionicons name="create-outline" size={17} color={colors.text} />
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                Edit
              </Text>
            </Pressable>

            <Pressable
              disabled={isSending || selectedAccounts.length === 0}
              onPress={handleSendPress}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: isSending ? 0.7 : pressed ? 0.9 : 1,
                },
              ]}>
              {isSending ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Ionicons name="send" size={16} color={colors.onPrimary} />
              )}
              <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
                {isSending
                  ? 'Sending…'
                  : failedAccounts.length > 0
                    ? `Retry Failed (${failedAccounts.length})`
                    : selectedAccounts.length > 1
                      ? `Send (${selectedAccounts.length} Accounts)`
                      : 'Send Email'}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  senderList: {
    gap: 8,
  },
  senderRow: {
    borderRadius: Radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 4,
  },
  senderRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  senderEmail: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
  },
  readyText: {
    fontSize: 12,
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
  statusBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  resultMeta: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  divider: {
    height: 1,
    marginVertical: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  metaKey: {
    width: 36,
    fontSize: 13,
    fontWeight: '600',
  },
  metaVal: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
  },
  metaSubject: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  previewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  hintText: {
    fontSize: 12.5,
  },
  linksTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  linksTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  linkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: Radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
  },
  linkAnchor: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  linkUrl: {
    fontSize: 12,
    marginTop: 2,
  },
  doneBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
  },
  doneBannerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  doneBannerSub: {
    fontSize: 13,
    marginTop: 2,
    lineHeight: 18,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: Radii.pill,
  },
  secondaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: Radii.pill,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
