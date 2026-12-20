import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Radii } from '@/constants/theme';
import { ProviderBadge } from '@/src/components/ProviderBadge';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { OAuthConfigurationError } from '@/src/services/oauth';
import { EmailProvider, SenderAccount } from '@/src/types/mailflow';
import { formatShortTime } from '@/src/utils/email';

export default function AccountsScreen() {
  const router = useRouter();
  const {
    colors,
    accounts,
    connectAccount,
    editAccount,
    removeAccount,
  } = useMailFlow();

  const [connectingProvider, setConnectingProvider] =
    useState<EmailProvider | null>(null);
  const [editingAccount, setEditingAccount] = useState<SenderAccount | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editEnabled, setEditEnabled] = useState(true);

  const handleConnect = async (
    provider: EmailProvider,
    loginHint?: string
  ) => {
    if (connectingProvider) return;
    setConnectingProvider(provider);
    try {
      const result = await connectAccount(provider, { loginHint });
      if (result.status === 'connected') {
        Alert.alert(
          'Account Connected',
          `${result.account.email} is ready to send emails.`
        );
      }
    } catch (error) {
      if (error instanceof OAuthConfigurationError) {
        Alert.alert('OAuth Client ID Required', error.message, [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Open Settings',
            onPress: () => router.push('/(tabs)/settings'),
          },
        ]);
      } else {
        Alert.alert(
          'Connection Failed',
          error instanceof Error ? error.message : 'Unable to connect account.'
        );
      }
    } finally {
      setConnectingProvider(null);
    }
  };

  const openEditModal = (account: SenderAccount) => {
    setEditingAccount(account);
    setEditDisplayName(account.displayName);
    setEditLabel(account.label);
    setEditEnabled(account.isEnabled);
  };

  const handleSaveEdit = async () => {
    if (!editingAccount) return;
    await editAccount(editingAccount.id, {
      displayName: editDisplayName,
      label: editLabel,
      isEnabled: editEnabled,
    });
    setEditingAccount(null);
  };

  const handleRemove = (account: SenderAccount) => {
    Alert.alert(
      'Remove Sender Account',
      `Disconnect and remove ${account.email}? Stored OAuth tokens will be erased from SecureStore.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            removeAccount(account);
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}>
        {/* Connect Buttons Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Add Sender Account
          </Text>
          <Text style={[styles.cardSub, { color: colors.textSecondary }]}>
            Sign in with OAuth 2.0 PKCE. Credentials are never stored in plain text or exposed in the UI.
          </Text>

          <View style={styles.providerBtns}>
            <Pressable
              disabled={connectingProvider !== null}
              onPress={() => handleConnect('gmail')}
              style={[
                styles.connectBtn,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                  opacity: connectingProvider ? 0.65 : 1,
                },
              ]}>
              {connectingProvider === 'gmail' ? (
                <ActivityIndicator size="small" color={colors.gmail} />
              ) : (
                <MaterialCommunityIcons
                  name="gmail"
                  size={20}
                  color={colors.gmail}
                />
              )}
              <Text style={[styles.connectBtnText, { color: colors.text }]}>
                Connect Gmail
              </Text>
            </Pressable>

            <Pressable
              disabled={connectingProvider !== null}
              onPress={() => handleConnect('outlook')}
              style={[
                styles.connectBtn,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                  opacity: connectingProvider ? 0.65 : 1,
                },
              ]}>
              {connectingProvider === 'outlook' ? (
                <ActivityIndicator size="small" color={colors.outlook} />
              ) : (
                <MaterialCommunityIcons
                  name="microsoft-outlook"
                  size={20}
                  color={colors.outlook}
                />
              )}
              <Text style={[styles.connectBtnText, { color: colors.text }]}>
                Connect Outlook
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Connected Accounts List */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Connected Accounts ({accounts.length})
        </Text>

        {accounts.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="mail-unread-outline" size={30} color={colors.primary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No accounts connected
            </Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
              Connect one or multiple Gmail and Microsoft Outlook accounts above to send independently from each sender.
            </Text>
          </View>
        ) : (
          accounts.map((acc) => {
            const healthy = acc.authStatus === 'connected';
            return (
              <View
                key={acc.id}
                style={[
                  styles.accountCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <View style={styles.accountTop}>
                  <ProviderBadge provider={acc.provider} />
                  <View
                    style={[
                      styles.authBadge,
                      {
                        backgroundColor: healthy
                          ? colors.successContainer
                          : colors.warningContainer,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.authBadgeText,
                        {
                          color: healthy
                            ? colors.onSuccessContainer
                            : colors.onWarningContainer,
                        },
                      ]}>
                      {healthy
                        ? acc.isEnabled
                          ? 'Connected'
                          : 'Paused'
                        : 'Reconnect Needed'}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.accountEmail, { color: colors.text }]} selectable>
                  {acc.email}
                </Text>
                <Text style={[styles.accountName, { color: colors.textSecondary }]}>
                  {acc.displayName}
                  {acc.label ? ` • ${acc.label}` : ''}
                </Text>

                {acc.lastUsedAt ? (
                  <Text style={[styles.accountMeta, { color: colors.textMuted }]}>
                    Last sent {formatShortTime(acc.lastUsedAt)}
                  </Text>
                ) : null}

                {acc.lastError ? (
                  <View
                    style={[
                      styles.errorBox,
                      { backgroundColor: colors.errorContainer },
                    ]}>
                    <Text
                      style={[
                        styles.errorText,
                        { color: colors.onErrorContainer },
                      ]}>
                      {acc.lastError}
                    </Text>
                  </View>
                ) : null}

                <View
                  style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
                />

                <View style={styles.accountActions}>
                  <Pressable
                    onPress={() => openEditModal(acc)}
                    style={[
                      styles.actionPill,
                      { backgroundColor: colors.surfaceVariant },
                    ]}>
                    <Ionicons name="create-outline" size={15} color={colors.text} />
                    <Text style={[styles.actionPillText, { color: colors.text }]}>
                      Edit
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => handleConnect(acc.provider, acc.email)}
                    style={[
                      styles.actionPill,
                      { backgroundColor: colors.primaryContainer },
                    ]}>
                    <Ionicons
                      name="refresh-outline"
                      size={15}
                      color={colors.onPrimaryContainer}
                    />
                    <Text
                      style={[
                        styles.actionPillText,
                        { color: colors.onPrimaryContainer },
                      ]}>
                      Re-auth
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => handleRemove(acc)}
                    style={[
                      styles.actionPill,
                      { backgroundColor: colors.errorContainer },
                    ]}>
                    <Ionicons
                      name="trash-outline"
                      size={15}
                      color={colors.onErrorContainer}
                    />
                    <Text
                      style={[
                        styles.actionPillText,
                        { color: colors.onErrorContainer },
                      ]}>
                      Remove
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Edit Account Modal */}
      <Modal
        visible={editingAccount !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingAccount(null)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditingAccount(null)}
          />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Edit Sender Account
            </Text>
            <Text style={[styles.modalEmail, { color: colors.textMuted }]}>
              {editingAccount?.email}
            </Text>

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Sender Display Name
            </Text>
            <TextInput
              value={editDisplayName}
              onChangeText={setEditDisplayName}
              placeholder="Your Name"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Account Label (Optional)
            </Text>
            <TextInput
              value={editLabel}
              onChangeText={setEditLabel}
              placeholder="Work, Personal, Support..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            />

            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: colors.text }]}>
                Enabled for composing
              </Text>
              <Switch
                value={editEnabled}
                onValueChange={setEditEnabled}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setEditingAccount(null)}
                style={[
                  styles.modalCancel,
                  { backgroundColor: colors.surfaceVariant },
                ]}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveEdit}
                style={[styles.modalSave, { backgroundColor: colors.primary }]}>
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>
                  Save
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 30,
  },
  card: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  cardSub: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  providerBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  connectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: Radii.lg,
    borderWidth: 1,
  },
  connectBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  emptyCard: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  accountCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  accountTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  authBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  authBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  accountEmail: {
    fontSize: 15.5,
    fontWeight: '700',
    marginTop: 2,
  },
  accountName: {
    fontSize: 13.5,
  },
  accountMeta: {
    fontSize: 12,
  },
  errorBox: {
    borderRadius: Radii.sm,
    padding: 8,
    marginTop: 4,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
  accountActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  actionPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  modalEmail: {
    fontSize: 13,
    marginBottom: 2,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  switchLabel: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 8,
  },
  modalCancel: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.pill,
  },
  modalSave: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radii.pill,
  },
});
