import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Radii } from '@/constants/theme';
import { RichHtmlEditor } from '@/src/components/RichHtmlEditor';
import { RichHtmlPreview } from '@/src/components/RichHtmlPreview';
import { useMailFlow } from '@/src/context/MailFlowContext';
import {
  extractLinksFromHtml,
  hasMeaningfulContent,
  sanitizeEmailHtml,
} from '@/src/utils/html';

export default function TemplateDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const {
    colors,
    templates,
    createNewTemplate,
    updateExistingTemplate,
    duplicateExistingTemplate,
    removeTemplate,
    loadTemplateIntoCompose,
  } = useMailFlow();

  const isNew = id === 'new';
  const existing = useMemo(
    () => (isNew ? null : templates.find((t) => t.id === id) ?? null),
    [id, isNew, templates]
  );

  const [mode, setMode] = useState<'edit' | 'preview'>(isNew ? 'edit' : 'preview');
  const [name, setName] = useState(existing?.name ?? '');
  const [htmlBody, setHtmlBody] = useState(existing?.htmlBody ?? '');
  const [resetVersion, setResetVersion] = useState(0);

  useEffect(() => {
    if (!isNew && existing) {
      setName(existing.name);
      setHtmlBody(existing.htmlBody);
      setResetVersion((v) => v + 1);
    }
  }, [existing, isNew]);

  useEffect(() => {
    navigation.setOptions({
      title: isNew ? 'New Template' : existing?.name || 'Template',
    });
  }, [existing?.name, isNew, navigation]);

  const cleanHtml = useMemo(() => sanitizeEmailHtml(htmlBody), [htmlBody]);
  const links = useMemo(() => extractLinksFromHtml(cleanHtml), [cleanHtml]);

  if (!isNew && !existing) {
    return (
      <View style={[styles.missingContainer, { backgroundColor: colors.background }]}>
        <Text style={[styles.missingText, { color: colors.textSecondary }]}>
          Template not found.
        </Text>
      </View>
    );
  }

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      Alert.alert('Name Required', 'Enter a custom name for this template.');
      return;
    }
    if (!hasMeaningfulContent(cleanHtml)) {
      Alert.alert('Empty Body', 'Add content to your template before saving.');
      return;
    }

    try {
      if (isNew) {
        const created = await createNewTemplate(cleanName, cleanHtml);
        router.replace(`/templates/${created.id}`);
      } else if (existing) {
        await updateExistingTemplate(existing.id, cleanName, cleanHtml);
        setMode('preview');
      }
    } catch (error) {
      Alert.alert(
        'Save Failed',
        error instanceof Error ? error.message : 'Unable to save template.'
      );
    }
  };

  const handleUseInCompose = () => {
    if (!hasMeaningfulContent(cleanHtml)) {
      Alert.alert('Empty Body', 'Template has no content to load.');
      return;
    }
    if (existing) {
      loadTemplateIntoCompose({
        ...existing,
        name: name.trim() || existing.name,
        htmlBody: cleanHtml,
      });
    } else {
      loadTemplateIntoCompose({
        id: 'unsaved',
        name: name.trim() || 'Draft Template',
        htmlBody: cleanHtml,
        plainPreview: '',
        linkCount: links.length,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }
    router.replace('/(tabs)/compose');
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      {/* Mode Switcher */}
      <View
        style={[
          styles.modeBar,
          { backgroundColor: colors.surface, borderBottomColor: colors.borderSubtle },
        ]}>
        <View style={[styles.segmented, { backgroundColor: colors.surfaceVariant }]}>
          <Pressable
            onPress={() => setMode('preview')}
            style={[
              styles.segmentBtn,
              mode === 'preview' && { backgroundColor: colors.surface },
            ]}>
            <Text
              style={[
                styles.segmentText,
                {
                  color: mode === 'preview' ? colors.primary : colors.textSecondary,
                },
              ]}>
              Preview
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('edit')}
            style={[
              styles.segmentBtn,
              mode === 'edit' && { backgroundColor: colors.surface },
            ]}>
            <Text
              style={[
                styles.segmentText,
                { color: mode === 'edit' ? colors.primary : colors.textSecondary },
              ]}>
              Edit HTML
            </Text>
          </Pressable>
        </View>

        {!isNew && existing ? (
          <View style={styles.headerIcons}>
            <Pressable
              onPress={async () => {
                const dup = await duplicateExistingTemplate(existing.id);
                if (dup) {
                  router.replace(`/templates/${dup.id}`);
                }
              }}
              style={styles.iconBtn}>
              <Ionicons name="copy-outline" size={20} color={colors.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => {
                Alert.alert('Delete Template', `Delete "${existing.name}"?`, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                      await removeTemplate(existing.id);
                      router.back();
                    },
                  },
                ]);
              }}
              style={styles.iconBtn}>
              <Ionicons name="trash-outline" size={20} color={colors.error} />
            </Pressable>
          </View>
        ) : null}
      </View>

      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        {mode === 'edit' ? (
          <>
            <View
              style={[
                styles.nameCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.label, { color: colors.textMuted }]}>
                Template Name
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g., Document Review Request"
                placeholderTextColor={colors.textMuted}
                style={[styles.nameInput, { color: colors.text }]}
              />
            </View>

            <RichHtmlEditor
              value={htmlBody}
              onChangeHtml={setHtmlBody}
              resetVersion={resetVersion}
              minHeight={280}
            />
          </>
        ) : (
          <>
            <View
              style={[
                styles.previewMetaCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.previewTitle, { color: colors.text }]}>
                {name || 'Untitled Template'}
              </Text>
              <Text style={[styles.previewSub, { color: colors.textMuted }]}>
                {links.length} {links.length === 1 ? 'hyperlink' : 'hyperlinks'} • Subject stays manual in Compose
              </Text>
            </View>

            <RichHtmlPreview htmlBody={cleanHtml} minHeight={220} />
          </>
        )}
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        <Pressable
          onPress={handleUseInCompose}
          style={[
            styles.secondaryBtn,
            { backgroundColor: colors.primaryContainer },
          ]}>
          <Ionicons name="send-outline" size={16} color={colors.onPrimaryContainer} />
          <Text style={[styles.secondaryBtnText, { color: colors.onPrimaryContainer }]}>
            Load in Compose
          </Text>
        </Pressable>

        {mode === 'edit' ? (
          <Pressable
            onPress={handleSave}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
            <Ionicons name="checkmark" size={18} color={colors.onPrimary} />
            <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
              Save Template
            </Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setMode('edit')}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
            <Ionicons name="create-outline" size={17} color={colors.onPrimary} />
            <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
              Edit
            </Text>
          </Pressable>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  missingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingText: {
    fontSize: 15,
    fontWeight: '600',
  },
  modeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: Radii.pill,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    padding: 6,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  nameCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  nameInput: {
    fontSize: 16,
    fontWeight: '600',
    paddingVertical: 4,
  },
  previewMetaCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  previewTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  previewSub: {
    fontSize: 13,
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
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Radii.pill,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: Radii.pill,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
});
