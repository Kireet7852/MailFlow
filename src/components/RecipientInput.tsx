import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Radii } from '@/constants/theme';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { isValidEmail, mergeEmails, parseEmailInput } from '@/src/utils/email';

interface RecipientInputProps {
  label: string;
  emails: string[];
  onChange: (nextEmails: string[]) => void;
  placeholder?: string;
}

export function RecipientInput({
  label,
  emails,
  onChange,
  placeholder = 'recipient@example.com',
}: RecipientInputProps) {
  const { colors } = useMailFlow();
  const [draftText, setDraftText] = useState('');

  const commitText = (raw: string) => {
    const parsed = parseEmailInput(raw);
    if (parsed.length > 0) {
      onChange(mergeEmails(emails, parsed));
    }
    setDraftText('');
  };

  const handleChangeText = (text: string) => {
    // Auto-commit when user types comma, semicolon, newline, or pastes multiple emails
    if (/[,;\n\r]/.test(text)) {
      commitText(text);
      return;
    }
    setDraftText(text);
  };

  const handleRemove = (target: string) => {
    onChange(emails.filter((item) => item !== target));
  };

  return (
    <View style={[styles.container, { borderBottomColor: colors.borderSubtle }]}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <View style={styles.chipsWrap}>
        {emails.map((email) => {
          const valid = isValidEmail(email);
          return (
            <View
              key={email}
              style={[
                styles.chip,
                {
                  backgroundColor: valid
                    ? colors.primaryContainer
                    : colors.errorContainer,
                  borderColor: valid ? colors.border : colors.error,
                },
              ]}>
              <Text
                style={[
                  styles.chipText,
                  { color: valid ? colors.onPrimaryContainer : colors.onErrorContainer },
                ]}
                numberOfLines={1}>
                {email}
              </Text>
              <Pressable
                onPress={() => handleRemove(email)}
                hitSlop={8}
                accessibilityLabel={`Remove ${email}`}>
                <Ionicons
                  name="close-circle"
                  size={16}
                  color={valid ? colors.onPrimaryContainer : colors.onErrorContainer}
                />
              </Pressable>
            </View>
          );
        })}

        <TextInput
          value={draftText}
          onChangeText={handleChangeText}
          onSubmitEditing={() => commitText(draftText)}
          onBlur={() => {
            if (draftText.trim()) commitText(draftText);
          }}
          placeholder={emails.length === 0 ? placeholder : 'Add another...'}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  label: {
    width: 34,
    fontSize: 13,
    fontWeight: '600',
    paddingTop: 7,
  },
  chipsWrap: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingLeft: 10,
    paddingRight: 7,
    borderRadius: Radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '100%',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
  input: {
    flexGrow: 1,
    minWidth: 140,
    fontSize: 15,
    paddingVertical: 5,
    paddingHorizontal: 2,
  },
});
