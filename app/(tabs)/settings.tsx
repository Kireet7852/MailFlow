import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Radii } from '@/constants/theme';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { getOAuthRedirectUri } from '@/src/services/oauth';
import { ThemePreference } from '@/src/types/mailflow';

export default function SettingsScreen() {
  const router = useRouter();
  const {
    colors,
    accounts,
    templates,
    history,
    settings,
    saveSettings,
    clearHistory,
  } = useMailFlow();

  const [googleClientId, setGoogleClientId] = useState(settings.googleClientId);
  const [googleAndroidClientId, setGoogleAndroidClientId] = useState(
    settings.googleAndroidClientId
  );
  const [googleIosClientId, setGoogleIosClientId] = useState(
    settings.googleIosClientId
  );
  const [microsoftClientId, setMicrosoftClientId] = useState(
    settings.microsoftClientId
  );
  const [microsoftTenantId, setMicrosoftTenantId] = useState(
    settings.microsoftTenantId
  );
  const [oauthExpanded, setOauthExpanded] = useState(false);

  useEffect(() => {
    setGoogleClientId(settings.googleClientId);
    setGoogleAndroidClientId(settings.googleAndroidClientId);
    setGoogleIosClientId(settings.googleIosClientId);
    setMicrosoftClientId(settings.microsoftClientId);
    setMicrosoftTenantId(settings.microsoftTenantId);
  }, [settings]);

  const gmailRedirectUri = getOAuthRedirectUri('gmail', {
    ...settings,
    googleClientId,
    googleAndroidClientId,
    googleIosClientId,
  });
  const outlookRedirectUri = getOAuthRedirectUri('outlook', settings);

  const copyUri = async (label: string, uri: string) => {
    await Clipboard.setStringAsync(uri);
    Alert.alert('Copied', `${label} redirect URI copied to clipboard.`);
  };

  const handleSaveOAuthConfig = async () => {
    await saveSettings({
      googleClientId: googleClientId.trim(),
      googleAndroidClientId: googleAndroidClientId.trim(),
      googleIosClientId: googleIosClientId.trim(),
      microsoftClientId: microsoftClientId.trim(),
      microsoftTenantId: microsoftTenantId.trim() || 'common',
    });
    Alert.alert('Saved', 'OAuth client configuration updated locally.');
  };

  const handleClearHistory = () => {
    if (history.length === 0) return;
    Alert.alert(
      'Clear Send History',
      `Delete all ${history.length} sending history records? Templates and accounts will not be affected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear History',
          style: 'destructive',
          onPress: () => {
            clearHistory();
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}>
      {/* Sender Accounts Card */}
      <Pressable
        onPress={() => router.push('/accounts')}
        style={[
          styles.card,
          styles.navCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={[styles.iconBox, { backgroundColor: colors.primaryContainer }]}>
          <Ionicons name="people" size={20} color={colors.onPrimaryContainer} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Sender Accounts
          </Text>
          <Text style={[styles.cardSub, { color: colors.textSecondary }]}>
            {accounts.length} connected • Add, edit, re-authenticate or remove Gmail & Outlook accounts
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </Pressable>

      {/* Appearance */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Appearance
        </Text>
        <View style={styles.themeRow}>
          {(['system', 'light', 'dark'] as ThemePreference[]).map((pref) => {
            const active = settings.themePreference === pref;
            return (
              <Pressable
                key={pref}
                onPress={() => saveSettings({ themePreference: pref })}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: active
                      ? colors.primaryContainer
                      : colors.surfaceVariant,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.themeChipText,
                    {
                      color: active
                        ? colors.onPrimaryContainer
                        : colors.textSecondary,
                    },
                  ]}>
                  {pref === 'system'
                    ? 'System'
                    : pref === 'light'
                      ? 'Light'
                      : 'Dark'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Sending Safeguards */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Sending Safeguards
        </Text>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>
              Confirm before sending
            </Text>
            <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
              Show a confirmation prompt before dispatching emails from selected accounts.
            </Text>
          </View>
          <Switch
            value={settings.confirmBeforeSend}
            onValueChange={(val) => saveSettings({ confirmBeforeSend: val })}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>
      </View>

      {/* OAuth Provider Configuration */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Pressable
          onPress={() => setOauthExpanded((prev) => !prev)}
          style={styles.expandHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              OAuth Provider Configuration
            </Text>
            <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
              Configure Google Cloud & Microsoft Entra Client IDs and copy Redirect URIs
            </Text>
          </View>
          <Ionicons
            name={oauthExpanded ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={colors.textMuted}
          />
        </Pressable>

        {oauthExpanded ? (
          <View style={styles.oauthBody}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Google Android Client ID (Recommended for Android)
            </Text>
            <TextInput
              value={googleAndroidClientId}
              onChangeText={setGoogleAndroidClientId}
              placeholder="xxxx.apps.googleusercontent.com"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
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
              Google iOS Client ID (Optional)
            </Text>
            <TextInput
              value={googleIosClientId}
              onChangeText={setGoogleIosClientId}
              placeholder="xxxx.apps.googleusercontent.com"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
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
              Google Fallback / Web Client ID
            </Text>
            <TextInput
              value={googleClientId}
              onChangeText={setGoogleClientId}
              placeholder="xxxx.apps.googleusercontent.com"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            />

            <Pressable
              onPress={() => copyUri('Google', gmailRedirectUri)}
              style={[styles.uriBox, { backgroundColor: colors.surfaceVariant }]}>
              <Text style={[styles.uriLabel, { color: colors.textMuted }]}>
                Gmail Redirect URI (tap to copy)
              </Text>
              <Text style={[styles.uriValue, { color: colors.primary }]} selectable>
                {gmailRedirectUri}
              </Text>
            </Pressable>

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Microsoft Entra (Azure AD) Client ID
            </Text>
            <TextInput
              value={microsoftClientId}
              onChangeText={setMicrosoftClientId}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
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
              Microsoft Tenant ID
            </Text>
            <TextInput
              value={microsoftTenantId}
              onChangeText={setMicrosoftTenantId}
              placeholder="common"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            />

            <Pressable
              onPress={() => copyUri('Microsoft', outlookRedirectUri)}
              style={[styles.uriBox, { backgroundColor: colors.surfaceVariant }]}>
              <Text style={[styles.uriLabel, { color: colors.textMuted }]}>
                Outlook Redirect URI (tap to copy)
              </Text>
              <Text style={[styles.uriValue, { color: colors.primary }]} selectable>
                {outlookRedirectUri}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleSaveOAuthConfig}
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
              <Text style={[styles.saveBtnText, { color: colors.onPrimary }]}>
                Save OAuth Configuration
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Security & Local Data */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Security & Local Storage
        </Text>
        <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
          • OAuth access & refresh tokens are encrypted in device SecureStore.{'\n'}
          • {templates.length} email body templates and {history.length} send logs are stored locally in SQLite.{'\n'}
          • Saved templates stay on your device and are never uploaded externally.
        </Text>

        <Pressable
          disabled={history.length === 0}
          onPress={handleClearHistory}
          style={[
            styles.dangerBtn,
            {
              backgroundColor: colors.errorContainer,
              opacity: history.length === 0 ? 0.45 : 1,
            },
          ]}>
          <Ionicons
            name="trash-outline"
            size={16}
            color={colors.onErrorContainer}
          />
          <Text style={[styles.dangerBtnText, { color: colors.onErrorContainer }]}>
            Clear Sending History ({history.length})
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  card: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardSub: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  themeChipText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  expandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  oauthBody: {
    gap: 10,
    marginTop: 4,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  uriBox: {
    borderRadius: Radii.md,
    padding: 10,
    gap: 2,
  },
  uriLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  uriValue: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  saveBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: Radii.pill,
    marginTop: 4,
  },
  saveBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: Radii.pill,
  },
  dangerBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
