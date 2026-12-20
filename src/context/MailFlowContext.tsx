import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

import { AppColorPalette, AppColors } from '@/constants/theme';
import {
  connectOAuthAccount,
  ConnectAccountOutcome,
  disconnectAndRemoveAccount,
} from '@/src/services/oauth';
import {
  clearComposeDraft,
  clearSendHistory,
  createTemplate,
  duplicateTemplate,
  deleteTemplate,
  getAppSettings,
  getComposeDraft,
  listAccounts,
  listSendHistory,
  listTemplates,
  saveComposeDraft,
  updateAccountMetadata,
  updateAppSettings,
  updateTemplate,
} from '@/src/storage/database';
import {
  AppSettings,
  ComposeDraft,
  EmailProvider,
  EmailTemplate,
  SendHistoryRecord,
  SenderAccount,
} from '@/src/types/mailflow';
import { sanitizeEmailHtml } from '@/src/utils/html';

const EMPTY_DRAFT: ComposeDraft = {
  selectedAccountIds: [],
  toAddresses: [],
  ccAddresses: [],
  bccAddresses: [],
  subject: '',
  htmlBody: '',
  sourceTemplateId: null,
  updatedAt: 0,
};

const DEFAULT_SETTINGS_STATE: AppSettings = {
  themePreference: 'system',
  confirmBeforeSend: true,
  googleClientId: '',
  googleAndroidClientId: '',
  googleIosClientId: '',
  microsoftClientId: '',
  microsoftTenantId: 'common',
};

interface MailFlowContextValue {
  isReady: boolean;
  colorScheme: 'light' | 'dark';
  colors: AppColorPalette;
  accounts: SenderAccount[];
  templates: EmailTemplate[];
  history: SendHistoryRecord[];
  settings: AppSettings;
  draft: ComposeDraft;
  editorResetVersion: number;
  refreshAll: () => Promise<void>;
  refreshHistory: () => Promise<void>;
  connectAccount: (
    provider: EmailProvider,
    options?: { loginHint?: string; label?: string }
  ) => Promise<ConnectAccountOutcome>;
  editAccount: (
    id: string,
    updates: Partial<{ displayName: string; label: string; isEnabled: boolean }>
  ) => Promise<void>;
  removeAccount: (account: SenderAccount) => Promise<void>;
  createNewTemplate: (name: string, htmlBody: string) => Promise<EmailTemplate>;
  updateExistingTemplate: (
    id: string,
    name: string,
    htmlBody: string
  ) => Promise<EmailTemplate | null>;
  duplicateExistingTemplate: (id: string) => Promise<EmailTemplate | null>;
  removeTemplate: (id: string) => Promise<void>;
  updateDraft: (patch: Partial<ComposeDraft>, bumpEditorVersion?: boolean) => void;
  loadTemplateIntoCompose: (template: EmailTemplate) => void;
  resetDraft: () => Promise<void>;
  clearHistory: () => Promise<void>;
  saveSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

const MailFlowContext = createContext<MailFlowContextValue | null>(null);

export function MailFlowProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useSystemColorScheme() ?? 'light';
  const [isReady, setIsReady] = useState(false);
  const [accounts, setAccounts] = useState<SenderAccount[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [history, setHistory] = useState<SendHistoryRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS_STATE);
  const [draft, setDraft] = useState<ComposeDraft>(EMPTY_DRAFT);
  const [editorResetVersion, setEditorResetVersion] = useState(0);

  const draftSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshAll = useCallback(async () => {
    const [loadedAccounts, loadedTemplates, loadedHistory, loadedSettings, loadedDraft] =
      await Promise.all([
        listAccounts(),
        listTemplates(),
        listSendHistory(),
        getAppSettings(),
        getComposeDraft(),
      ]);

    setAccounts(loadedAccounts);
    setTemplates(loadedTemplates);
    setHistory(loadedHistory);
    setSettings(loadedSettings);

    if (loadedDraft) {
      // Keep only account IDs that still exist and are enabled
      const validIds = new Set(
        loadedAccounts.filter((a) => a.isEnabled).map((a) => a.id)
      );
      setDraft({
        ...loadedDraft,
        selectedAccountIds: loadedDraft.selectedAccountIds.filter((id) =>
          validIds.has(id)
        ),
      });
    } else if (loadedAccounts.length > 0) {
      const firstEnabled = loadedAccounts.find((a) => a.isEnabled);
      setDraft({
        ...EMPTY_DRAFT,
        selectedAccountIds: firstEnabled ? [firstEnabled.id] : [],
      });
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    refreshAll()
      .catch((err) => {
        console.error('Failed to initialize MailFlow database:', err);
      })
      .finally(() => {
        if (mounted) setIsReady(true);
      });
    return () => {
      mounted = false;
      if (draftSaveTimerRef.current) {
        clearTimeout(draftSaveTimerRef.current);
      }
    };
  }, [refreshAll]);

  const refreshHistory = useCallback(async () => {
    const [loadedHistory, loadedAccounts] = await Promise.all([
      listSendHistory(),
      listAccounts(),
    ]);
    setHistory(loadedHistory);
    setAccounts(loadedAccounts);
  }, []);

  const persistDraftDebounced = useCallback((nextDraft: ComposeDraft) => {
    if (draftSaveTimerRef.current) {
      clearTimeout(draftSaveTimerRef.current);
    }
    draftSaveTimerRef.current = setTimeout(() => {
      saveComposeDraft(nextDraft).catch((err) => {
        console.error('Failed to persist compose draft:', err);
      });
    }, 300);
  }, []);

  const updateDraft = useCallback(
    (patch: Partial<ComposeDraft>, bumpEditorVersion = false) => {
      setDraft((prev) => {
        const next: ComposeDraft = {
          ...prev,
          ...patch,
          updatedAt: Date.now(),
        };
        persistDraftDebounced(next);
        return next;
      });
      if (bumpEditorVersion) {
        setEditorResetVersion((v) => v + 1);
      }
    },
    [persistDraftDebounced]
  );

  const loadTemplateIntoCompose = useCallback(
    (template: EmailTemplate) => {
      // Subject remains completely independent of templates (never auto-populated).
      const cleanHtml = sanitizeEmailHtml(template.htmlBody);
      updateDraft(
        {
          htmlBody: cleanHtml,
          sourceTemplateId: template.id,
        },
        true
      );
    },
    [updateDraft]
  );

  const resetDraft = useCallback(async () => {
    if (draftSaveTimerRef.current) {
      clearTimeout(draftSaveTimerRef.current);
    }
    await clearComposeDraft();
    setDraft((prev) => ({
      ...EMPTY_DRAFT,
      selectedAccountIds: prev.selectedAccountIds,
      updatedAt: Date.now(),
    }));
    setEditorResetVersion((v) => v + 1);
  }, []);

  const connectAccount = useCallback(
    async (
      provider: EmailProvider,
      options?: { loginHint?: string; label?: string }
    ): Promise<ConnectAccountOutcome> => {
      const outcome = await connectOAuthAccount(provider, settings, options);
      if (outcome.status === 'connected') {
        const updatedAccounts = await listAccounts();
        setAccounts(updatedAccounts);
        setDraft((prev) => {
          const exists = prev.selectedAccountIds.includes(outcome.account.id);
          if (exists) return prev;
          const next = {
            ...prev,
            selectedAccountIds: [...prev.selectedAccountIds, outcome.account.id],
            updatedAt: Date.now(),
          };
          persistDraftDebounced(next);
          return next;
        });
      }
      return outcome;
    },
    [persistDraftDebounced, settings]
  );

  const editAccount = useCallback(
    async (
      id: string,
      updates: Partial<{ displayName: string; label: string; isEnabled: boolean }>
    ) => {
      await updateAccountMetadata(id, updates);
      const updatedAccounts = await listAccounts();
      setAccounts(updatedAccounts);
      if (updates.isEnabled === false) {
        setDraft((prev) => {
          const filtered = prev.selectedAccountIds.filter((item) => item !== id);
          if (filtered.length === prev.selectedAccountIds.length) return prev;
          const next = { ...prev, selectedAccountIds: filtered, updatedAt: Date.now() };
          persistDraftDebounced(next);
          return next;
        });
      }
    },
    [persistDraftDebounced]
  );

  const removeAccount = useCallback(
    async (account: SenderAccount) => {
      await disconnectAndRemoveAccount(account, settings);
      const updatedAccounts = await listAccounts();
      setAccounts(updatedAccounts);
      setDraft((prev) => {
        const filtered = prev.selectedAccountIds.filter((id) => id !== account.id);
        const next = { ...prev, selectedAccountIds: filtered, updatedAt: Date.now() };
        persistDraftDebounced(next);
        return next;
      });
    },
    [persistDraftDebounced, settings]
  );

  const createNewTemplate = useCallback(
    async (name: string, htmlBody: string) => {
      const created = await createTemplate({ name, htmlBody });
      const updated = await listTemplates();
      setTemplates(updated);
      return created;
    },
    []
  );

  const updateExistingTemplate = useCallback(
    async (id: string, name: string, htmlBody: string) => {
      const edited = await updateTemplate(id, { name, htmlBody });
      const updated = await listTemplates();
      setTemplates(updated);
      return edited;
    },
    []
  );

  const duplicateExistingTemplate = useCallback(async (id: string) => {
    const dup = await duplicateTemplate(id);
    const updated = await listTemplates();
    setTemplates(updated);
    return dup;
  }, []);

  const removeTemplate = useCallback(async (id: string) => {
    await deleteTemplate(id);
    const updated = await listTemplates();
    setTemplates(updated);
  }, []);

  const clearHistory = useCallback(async () => {
    await clearSendHistory();
    setHistory([]);
  }, []);

  const saveSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const updated = await updateAppSettings(patch);
    setSettings(updated);
  }, []);

  const colorScheme: 'light' | 'dark' =
    settings.themePreference === 'system' ? systemScheme : settings.themePreference;

  const colors = AppColors[colorScheme];

  const value = useMemo<MailFlowContextValue>(
    () => ({
      isReady,
      colorScheme,
      colors,
      accounts,
      templates,
      history,
      settings,
      draft,
      editorResetVersion,
      refreshAll,
      refreshHistory,
      connectAccount,
      editAccount,
      removeAccount,
      createNewTemplate,
      updateExistingTemplate,
      duplicateExistingTemplate,
      removeTemplate,
      updateDraft,
      loadTemplateIntoCompose,
      resetDraft,
      clearHistory,
      saveSettings,
    }),
    [
      isReady,
      colorScheme,
      colors,
      accounts,
      templates,
      history,
      settings,
      draft,
      editorResetVersion,
      refreshAll,
      refreshHistory,
      connectAccount,
      editAccount,
      removeAccount,
      createNewTemplate,
      updateExistingTemplate,
      duplicateExistingTemplate,
      removeTemplate,
      updateDraft,
      loadTemplateIntoCompose,
      resetDraft,
      clearHistory,
      saveSettings,
    ]
  );

  return (
    <MailFlowContext.Provider value={value}>{children}</MailFlowContext.Provider>
  );
}

export function useMailFlow(): MailFlowContextValue {
  const ctx = useContext(MailFlowContext);
  if (!ctx) {
    throw new Error('useMailFlow must be used inside a MailFlowProvider');
  }
  return ctx;
}
