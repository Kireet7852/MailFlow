import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Radii } from '@/constants/theme';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { normalizeUrl } from '@/src/utils/html';

interface LinkEditorModalProps {
  visible: boolean;
  mode: 'insert' | 'edit';
  initialHref: string;
  initialText: string;
  onClose: () => void;
  onSave: (href: string, anchorText: string) => void;
  onRemoveLink?: () => void;
}

export function LinkEditorModal({
  visible,
  mode,
  initialHref,
  initialText,
  onClose,
  onSave,
  onRemoveLink,
}: LinkEditorModalProps) {
  const { colors } = useMailFlow();
  const [url, setUrl] = useState(initialHref);
  const [anchorText, setAnchorText] = useState(initialText);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setUrl(initialHref);
      setAnchorText(initialText);
      setError(null);
    }
  }, [visible, initialHref, initialText]);

  const handleSave = () => {
    const normalized = normalizeUrl(url);
    if (!normalized) {
      setError('Enter a valid URL (e.g. https://example.com or mailto:user@example.com).');
      return;
    }
    const cleanText = anchorText.trim() || normalized;
    onSave(normalized, cleanText);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="link" size={20} color={colors.primary} />
              <Text style={[styles.title, { color: colors.text }]}>
                {mode === 'edit' ? 'Edit Hyperlink' : 'Insert Hyperlink'}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
            Anchor Text
          </Text>
          <TextInput
            value={anchorText}
            onChangeText={(text) => {
              setAnchorText(text);
              if (error) setError(null);
            }}
            placeholder="Open Document"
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
            Destination URL
          </Text>
          <TextInput
            value={url}
            onChangeText={(text) => {
              setUrl(text);
              if (error) setError(null);
            }}
            placeholder="https://example.com"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={[
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceVariant,
                borderColor: error ? colors.error : colors.border,
              },
            ]}
          />

          {error ? (
            <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
          ) : null}

          <View style={styles.actions}>
            {mode === 'edit' && onRemoveLink ? (
              <Pressable
                onPress={onRemoveLink}
                style={[
                  styles.removeBtn,
                  { backgroundColor: colors.errorContainer },
                ]}>
                <Ionicons
                  name="unlink-outline"
                  size={16}
                  color={colors.onErrorContainer}
                />
                <Text style={[styles.removeBtnText, { color: colors.onErrorContainer }]}>
                  Unlink
                </Text>
              </Pressable>
            ) : (
              <View />
            )}

            <View style={styles.rightActions}>
              <Pressable
                onPress={onClose}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.surfaceVariant },
                ]}>
                <Text style={[styles.secondaryBtnText, { color: colors.textSecondary }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSave}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
                  {mode === 'edit' ? 'Update' : 'Insert'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radii.pill,
  },
  removeBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  primaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: Radii.pill,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
