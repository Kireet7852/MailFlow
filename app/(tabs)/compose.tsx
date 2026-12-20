import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Radii } from '@/constants/theme';
import { ProviderBadge } from '@/src/components/ProviderBadge';
import { RecipientInput } from '@/src/components/RecipientInput';
import { RichHtmlEditor } from '@/src/components/RichHtmlEditor';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { validateRecipientGroups } from '@/src/utils/email';
import {
  extractLinksFromHtml,
  hasMeaningfulContent,
} from '@/src/utils/html';

export default function ComposeScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const {
    colors,
    accounts,
    templates,
    draft,
    editorResetVersion,
    updateDraft,
    loadTemplateIntoCompose,
    resetDraft,
    createNewTemplate,
  } = useMailFlow();

  const [showCcBcc, setShowCcBcc] = useState(
    draft.ccAddresses.length > 0 || draft.bccAddresses.length > 0
  );
  const [templatePickerVisible, setTemplatePickerVisible] = useState(false);
  const [templateSearch, setTemplateSearch] = useState('');
  const [saveTemplateVisible, setSaveTemplateVisible] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');

  const enabledAccounts = useMemo(
    () => accounts.filter((a) => a.isEnabled),
    [accounts]
  );

  const selectedAccounts = useMemo(
    () =>
      enabledAccounts.filter((a) => draft.selectedAccountIds.includes(a.id)),
    [draft.selectedAccountIds, enabledAccounts]
  );

  const detectedLinks = useMemo(
    () => extractLinksFromHtml(draft.htmlBody),
    [draft.htmlBody]
  );

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) => t.name.toLowerCase().includes(q));
  }, [templateSearch, templates]);

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={styles.headerRight}>
          <Pressable
            onPress={() => {
              Alert.alert(
                'Clear Draft',
                'Clear recipients, subject, and email body?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Clear',
                    style: 'destructive',
                    onPress: () => {
                      resetDraft();
                    },
                  },
                ]
              );
            }}
            style={styles.headerActionBtn}>
            <Text style={[styles.headerActionText, { color: colors.textSecondary }]}>
              Clear
            </Text>
          </Pressable>
        </View>
      ),
    });
  }, [colors.textSecondary, navigation, resetDraft]);

  const toggleAccountSelection = (accountId: string) => {
    const exists = draft.selectedAccountIds.includes(accountId);
    const next = exists
      ? draft.selectedAccountIds.filter((id) => id !== accountId)
      : [...draft.selectedAccountIds, accountId];
    updateDraft({ selectedAccountIds: next });
  };

  const handleOpenPreview = () => {
    if (selectedAccounts.length === 0) {
      Alert.alert(
        'Select Sender Account',
        enabledAccounts.length === 0
          ? 'Connect at least one Gmail or Outlook sender account first.'
          : 'Select one or more sender accounts before previewing.',
        enabledAccounts.length === 0
          ? [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Manage Accounts',
                onPress: () => router.push('/accounts'),
              },
            ]
          : undefined
      );
      return;
    }

    const recipientCheck = validateRecipientGroups(
      draft.toAddresses,
      draft.ccAddresses,
      draft.bccAddresses
    );
    if (!recipientCheck.valid) {
      Alert.alert('Recipient Required', recipientCheck.error);
      return;
    }

    if (!draft.subject.trim()) {
      Alert.alert(
        'Subject Required',
        'Enter an email subject manually before continuing.'
      );
      return;
    }

    if (!hasMeaningfulContent(draft.htmlBody)) {
      Alert.alert(
        'Email Body Empty',
        'Write your email message in the rich text editor before previewing.'
      );
      return;
    }

    router.push('/preview');
  };

  const handleSaveAsTemplate = async () => {
    if (!hasMeaningfulContent(draft.htmlBody)) {
      Alert.alert('Empty Body', 'Write an email body before saving it as a template.');
      return;
    }
    const cleanName = newTemplateName.trim();
    if (!cleanName) {
      Alert.alert('Template Name Required', 'Give this email body template a custom name.');
      return;
    }
    try {
      await createNewTemplate(cleanName, draft.htmlBody);
      setNewTemplateName('');
      setSaveTemplateVisible(false);
      Alert.alert('Template Saved', `"${cleanName}" is now saved locally.`);
    } catch (error) {
      Alert.alert(
        'Save Failed',
        error instanceof Error ? error.message : 'Unable to save template.'
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        {/* Sender Account Multi-Select Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              From ({selectedAccounts.length} selected)
            </Text>
            <Pressable
              onPress={() => router.push('/accounts')}
              style={styles.inlineLinkBtn}>
              <Ionicons name="add-circle-outline" size={16} color={colors.primary} />
              <Text style={[styles.inlineLinkText, { color: colors.primary }]}>
                Accounts
              </Text>
            </Pressable>
          </View>

          {enabledAccounts.length === 0 ? (
            <Pressable
              onPress={() => router.push('/accounts')}
              style={[
                styles.noAccountBanner,
                {
                  backgroundColor: colors.primaryContainer,
                  borderColor: colors.border,
                },
              ]}>
              <Ionicons name="person-add-outline" size={18} color={colors.onPrimaryContainer} />
              <Text style={[styles.noAccountText, { color: colors.onPrimaryContainer }]}>
                No active sender accounts. Tap to connect Gmail or Outlook.
              </Text>
            </Pressable>
          ) : (
            <View style={styles.senderChipsWrap}>
              {enabledAccounts.map((acc) => {
                const selected = draft.selectedAccountIds.includes(acc.id);
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => toggleAccountSelection(acc.id)}
                    style={[
                      styles.senderChip,
                      {
                        backgroundColor: selected
                          ? colors.primaryContainer
                          : colors.surfaceVariant,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}>
                    <Ionicons
                      name={selected ? 'checkbox' : 'square-outline'}
                      size={17}
                      color={selected ? colors.primary : colors.textMuted}
                    />
                    <ProviderBadge provider={acc.provider} compact />
                    <Text
                      style={[
                        styles.senderChipEmail,
                        {
                          color: selected
                            ? colors.onPrimaryContainer
                            : colors.text,
                        },
                      ]}
                      numberOfLines={1}>
                      {acc.email}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Recipients & Manual Subject Card */}
        <View
          style={[
            styles.cardNoPad,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <RecipientInput
            label="To"
            emails={draft.toAddresses}
            onChange={(next) => updateDraft({ toAddresses: next })}
            placeholder="alice@company.com, bob@company.com"
          />

          {showCcBcc ? (
            <>
              <RecipientInput
                label="CC"
                emails={draft.ccAddresses}
                onChange={(next) => updateDraft({ ccAddresses: next })}
                placeholder="cc@company.com"
              />
              <RecipientInput
                label="BCC"
                emails={draft.bccAddresses}
                onChange={(next) => updateDraft({ bccAddresses: next })}
                placeholder="bcc@company.com"
              />
            </>
          ) : null}

          <View
            style={[
              styles.subjectRow,
              { borderBottomColor: colors.borderSubtle },
            ]}>
            <Text style={[styles.subjectLabel, { color: colors.textMuted }]}>
              Subj
            </Text>
            <TextInput
              value={draft.subject}
              onChangeText={(text) => updateDraft({ subject: text })}
              placeholder="Enter email subject (manual)"
              placeholderTextColor={colors.textMuted}
              style={[styles.subjectInput, { color: colors.text }]}
            />
            <Pressable
              onPress={() => setShowCcBcc((prev) => !prev)}
              style={[
                styles.ccToggleBtn,
                { backgroundColor: colors.surfaceVariant },
              ]}>
              <Text style={[styles.ccToggleText, { color: colors.textSecondary }]}>
                {showCcBcc ? 'Hide CC/BCC' : 'CC / BCC'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Template Quick Actions */}
        <View style={styles.templateActionsRow}>
          <Pressable
            onPress={() => setTemplatePickerVisible(true)}
            style={[
              styles.templateActionBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="folder-open-outline" size={17} color={colors.primary} />
            <Text style={[styles.templateActionText, { color: colors.text }]}>
              Load Template
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setNewTemplateName('');
              setSaveTemplateVisible(true);
            }}
            style={[
              styles.templateActionBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="bookmark-outline" size={17} color={colors.primary} />
            <Text style={[styles.templateActionText, { color: colors.text }]}>
              Save as Template
            </Text>
          </Pressable>
        </View>

        {/* Rich Text HTML Editor */}
        <RichHtmlEditor
          value={draft.htmlBody}
          onChangeHtml={(html) => updateDraft({ htmlBody: html })}
          resetVersion={editorResetVersion}
        />
      </ScrollView>

      {/* Bottom Sticky Preview / Send Bar */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
          },
        ]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.bottomMetaTitle, { color: colors.text }]}>
            {selectedAccounts.length}{' '}
            {selectedAccounts.length === 1 ? 'sender' : 'senders'} selected
          </Text>
          <Text style={[styles.bottomMetaSub, { color: colors.textMuted }]}>
            HTML mode • {detectedLinks.length}{' '}
            {detectedLinks.length === 1 ? 'hyperlink' : 'hyperlinks'}
          </Text>
        </View>
        <Pressable
          onPress={handleOpenPreview}
          style={({ pressed }) => [
            styles.previewBtn,
            { backgroundColor: colors.primary },
            pressed && { opacity: 0.9 },
          ]}>
          <Ionicons name="eye-outline" size={18} color={colors.onPrimary} />
          <Text style={[styles.previewBtnText, { color: colors.onPrimary }]}>
            Preview & Send
          </Text>
        </Pressable>
      </View>

      {/* Load Template Modal */}
      <Modal
        visible={templatePickerVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setTemplatePickerVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Load Body Template
              </Text>
              <Pressable onPress={() => setTemplatePickerVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <Text style={[styles.modalHint, { color: colors.textMuted }]}>
              Replaces the email body while preserving HTML & links. Your subject stays unchanged.
            </Text>

            <TextInput
              value={templateSearch}
              onChangeText={setTemplateSearch}
              placeholder="Search templates by name..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.modalSearch,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            />

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
              {filteredTemplates.length === 0 ? (
                <Text style={[styles.emptyModalText, { color: colors.textMuted }]}>
                  No matching templates found.
                </Text>
              ) : (
                filteredTemplates.map((tpl) => (
                  <Pressable
                    key={tpl.id}
                    onPress={() => {
                      loadTemplateIntoCompose(tpl);
                      setTemplatePickerVisible(false);
                    }}
                    style={[
                      styles.pickerRow,
                      {
                        backgroundColor: colors.surfaceVariant,
                        borderColor: colors.border,
                      },
                    ]}>
                    <View style={styles.pickerTop}>
                      <Text style={[styles.pickerName, { color: colors.text }]}>
                        {tpl.name}
                      </Text>
                      {tpl.linkCount > 0 ? (
                        <Text style={[styles.pickerLinks, { color: colors.primary }]}>
                          {tpl.linkCount} {tpl.linkCount === 1 ? 'link' : 'links'}
                        </Text>
                      ) : null}
                    </View>
                    <Text
                      style={[styles.pickerSnippet, { color: colors.textSecondary }]}
                      numberOfLines={2}>
                      {tpl.plainPreview || 'Empty body'}
                    </Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Save As Template Modal */}
      <Modal
        visible={saveTemplateVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setSaveTemplateVisible(false)}>
        <KeyboardAvoidingView
          style={styles.centerBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSaveTemplateVisible(false)}
          />
          <View
            style={[
              styles.dialogCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Save Email Body Template
            </Text>
            <Text style={[styles.modalHint, { color: colors.textSecondary }]}>
              Saves the HTML body and hyperlinks locally without storing recipients or subject.
            </Text>
            <TextInput
              value={newTemplateName}
              onChangeText={setNewTemplateName}
              placeholder="e.g., Client Onboarding Follow-Up"
              placeholderTextColor={colors.textMuted}
              autoFocus
              style={[
                styles.modalSearch,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            />
            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setSaveTemplateVisible(false)}
                style={[
                  styles.dialogCancel,
                  { backgroundColor: colors.surfaceVariant },
                ]}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveAsTemplate}
                style={[styles.dialogSave, { backgroundColor: colors.primary }]}>
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>
                  Save Template
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 24,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 10,
  },
  headerActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  headerActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  cardNoPad: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  inlineLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inlineLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  noAccountBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  noAccountText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
  },
  senderChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  senderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    maxWidth: '100%',
  },
  senderChipEmail: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 10,
  },
  subjectLabel: {
    width: 34,
    fontSize: 13,
    fontWeight: '600',
  },
  subjectInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    paddingVertical: 4,
  },
  ccToggleBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  ccToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  templateActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  templateActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    borderRadius: Radii.lg,
    borderWidth: 1,
  },
  templateActionText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  bottomMetaTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  bottomMetaSub: {
    fontSize: 12,
  },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: Radii.pill,
  },
  previewBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  modalHint: {
    fontSize: 13,
    lineHeight: 18,
  },
  modalSearch: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
  },
  emptyModalText: {
    textAlign: 'center',
    paddingVertical: 24,
    fontSize: 14,
  },
  pickerRow: {
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  pickerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pickerName: {
    fontSize: 14.5,
    fontWeight: '700',
    flex: 1,
  },
  pickerLinks: {
    fontSize: 12,
    fontWeight: '600',
  },
  pickerSnippet: {
    fontSize: 13,
    lineHeight: 18,
  },
  centerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  dialogCard: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  dialogCancel: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.pill,
  },
  dialogSave: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radii.pill,
  },
});
