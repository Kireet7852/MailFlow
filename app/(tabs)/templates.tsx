import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Radii } from '@/constants/theme';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { formatShortTime } from '@/src/utils/email';

export default function TemplatesScreen() {
  const router = useRouter();
  const {
    colors,
    templates,
    loadTemplateIntoCompose,
    duplicateExistingTemplate,
    removeTemplate,
  } = useMailFlow();

  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) => t.name.toLowerCase().includes(q));
  }, [query, templates]);

  const handleDelete = (id: string, name: string) => {
    Alert.alert(
      'Delete Template',
      `Delete "${name}" permanently?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            removeTemplate(id);
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.topActions}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search templates by name..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={17} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => router.push('/templates/new')}
          style={[styles.newBtn, { backgroundColor: colors.primary }]}>
          <Ionicons name="add" size={20} color={colors.onPrimary} />
          <Text style={[styles.newBtnText, { color: colors.onPrimary }]}>New</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.listContent}>
        {filtered.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="documents-outline" size={32} color={colors.primary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {query ? 'No matching templates' : 'No saved email bodies yet'}
            </Text>
            <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
              Save formatted HTML email bodies with clickable hyperlinks for quick reuse across any subject or sender.
            </Text>
            {!query ? (
              <Pressable
                onPress={() => router.push('/templates/new')}
                style={[styles.emptyCta, { backgroundColor: colors.primary }]}>
                <Text style={[styles.emptyCtaText, { color: colors.onPrimary }]}>
                  Create Template
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          filtered.map((tpl) => (
            <View
              key={tpl.id}
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Pressable
                onPress={() => router.push(`/templates/${tpl.id}`)}
                style={{ gap: 6 }}>
                <View style={styles.cardHeader}>
                  <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                    {tpl.name}
                  </Text>
                  <Text style={[styles.timeText, { color: colors.textMuted }]}>
                    {formatShortTime(tpl.updatedAt)}
                  </Text>
                </View>

                <Text
                  style={[styles.snippet, { color: colors.textSecondary }]}
                  numberOfLines={3}>
                  {tpl.plainPreview || 'Empty template body'}
                </Text>

                <View style={styles.metaRow}>
                  <View
                    style={[
                      styles.metaBadge,
                      { backgroundColor: colors.surfaceVariant },
                    ]}>
                    <Ionicons name="code-slash" size={12} color={colors.textSecondary} />
                    <Text style={[styles.metaBadgeText, { color: colors.textSecondary }]}>
                      HTML
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.metaBadge,
                      {
                        backgroundColor:
                          tpl.linkCount > 0
                            ? colors.primaryContainer
                            : colors.surfaceVariant,
                      },
                    ]}>
                    <Ionicons
                      name="link"
                      size={12}
                      color={
                        tpl.linkCount > 0
                          ? colors.onPrimaryContainer
                          : colors.textMuted
                      }
                    />
                    <Text
                      style={[
                        styles.metaBadgeText,
                        {
                          color:
                            tpl.linkCount > 0
                              ? colors.onPrimaryContainer
                              : colors.textMuted,
                        },
                      ]}>
                      {tpl.linkCount} {tpl.linkCount === 1 ? 'link' : 'links'}
                    </Text>
                  </View>
                </View>
              </Pressable>

              <View
                style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
              />

              <View style={styles.cardActions}>
                <Pressable
                  onPress={() => {
                    loadTemplateIntoCompose(tpl);
                    router.push('/(tabs)/compose');
                  }}
                  style={[
                    styles.actionPrimary,
                    { backgroundColor: colors.primaryContainer },
                  ]}>
                  <Ionicons name="send-outline" size={14} color={colors.onPrimaryContainer} />
                  <Text
                    style={[
                      styles.actionPrimaryText,
                      { color: colors.onPrimaryContainer },
                    ]}>
                    Load in Compose
                  </Text>
                </Pressable>

                <View style={styles.iconActions}>
                  <Pressable
                    onPress={() => router.push(`/templates/${tpl.id}`)}
                    accessibilityLabel="Preview or Edit"
                    style={styles.iconBtn}>
                    <Ionicons name="create-outline" size={19} color={colors.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => duplicateExistingTemplate(tpl.id)}
                    accessibilityLabel="Duplicate template"
                    style={styles.iconBtn}>
                    <Ionicons name="copy-outline" size={18} color={colors.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => handleDelete(tpl.id, tpl.name)}
                    accessibilityLabel="Delete template"
                    style={styles.iconBtn}>
                    <Ionicons name="trash-outline" size={18} color={colors.error} />
                  </Pressable>
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  searchBox: {
    flex: 1,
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
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: Radii.pill,
  },
  newBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  listContent: {
    padding: 16,
    paddingTop: 6,
    gap: 12,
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
  emptyCta: {
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radii.pill,
  },
  emptyCtaText: {
    fontSize: 14,
    fontWeight: '700',
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
  },
  timeText: {
    fontSize: 12,
  },
  snippet: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  metaBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  divider: {
    height: 1,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  actionPrimaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    padding: 8,
  },
});
