import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import WebView, { WebViewMessageEvent } from 'react-native-webview';

import { Fonts, Radii } from '@/constants/theme';
import { LinkEditorModal } from '@/src/components/LinkEditorModal';
import { useMailFlow } from '@/src/context/MailFlowContext';
import {
  plainTextToEmailHtml,
  sanitizeEmailHtml,
} from '@/src/utils/html';

interface ActiveLinkState {
  href: string;
  text: string;
}

interface EditorSelectionState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  ul: boolean;
  ol: boolean;
  selectedText: string;
  activeLink: ActiveLinkState | null;
}

const DEFAULT_SELECTION_STATE: EditorSelectionState = {
  bold: false,
  italic: false,
  underline: false,
  ul: false,
  ol: false,
  selectedText: '',
  activeLink: null,
};

function buildEditorHtmlDocument(params: {
  initialHtml: string;
  placeholder: string;
  isDark: boolean;
  minHeight: number;
}): string {
  const escapedPlaceholder = params.placeholder
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
  const initialJson = JSON.stringify(params.initialHtml || '');

  const bg = params.isDark ? '#131C2B' : '#FFFFFF';
  const text = params.isDark ? '#F1F5F9' : '#0F172A';
  const muted = params.isDark ? '#64748B' : '#94A3B8';
  const link = params.isDark ? '#60A5FA' : '#1A73E8';
  const quoteBorder = params.isDark ? '#334155' : '#CBD5E1';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style id="mailflow-theme">
    :root {
      --bg: ${bg};
      --text: ${text};
      --muted: ${muted};
      --link: ${link};
      --quote-border: ${quoteBorder};
    }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 15.5px;
      line-height: 1.62;
      min-height: ${params.minHeight}px;
    }
    #editor {
      min-height: ${params.minHeight}px;
      padding: 14px 16px 24px 16px;
      outline: none;
      word-wrap: break-word;
      overflow-wrap: anywhere;
    }
    #editor:empty::before {
      content: '${escapedPlaceholder}';
      color: var(--muted);
      pointer-events: none;
      display: block;
    }
    p { margin: 0 0 10px 0; }
    p:last-child { margin-bottom: 0; }
    ul, ol { margin: 0 0 10px 0; padding-left: 22px; }
    li { margin: 3px 0; }
    a {
      color: var(--link);
      text-decoration: underline;
      font-weight: 500;
    }
    blockquote {
      margin: 0 0 10px 0;
      padding-left: 12px;
      border-left: 3px solid var(--quote-border);
      opacity: 0.85;
    }
  </style>
</head>
<body>
  <div id="editor" contenteditable="true" spellcheck="true"></div>
  <script>
    (function () {
      var editor = document.getElementById('editor');
      var savedRange = null;
      var activeAnchor = null;
      var emitTimer = null;

      try {
        document.execCommand('defaultParagraphSeparator', false, 'p');
      } catch (e) {}

      function post(payload) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }

      function normalizeUrlJs(raw) {
        if (!raw) return null;
        var trimmed = raw.trim().replace(/[\\u0000-\\u001F\\u007F]/g, '');
        if (!trimmed) return null;
        var lower = trimmed.toLowerCase();
        if (
          lower.indexOf('javascript:') === 0 ||
          lower.indexOf('data:') === 0 ||
          lower.indexOf('vbscript:') === 0 ||
          lower.indexOf('file:') === 0
        ) {
          return null;
        }
        if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
          trimmed = (trimmed.indexOf('@') !== -1 && trimmed.indexOf('/') === -1)
            ? ('mailto:' + trimmed)
            : ('https://' + trimmed);
        }
        return trimmed;
      }

      function sanitizeDomNode(node) {
        if (node.nodeType === 3) {
          return document.createTextNode(node.nodeValue || '');
        }
        if (node.nodeType !== 1) {
          return document.createDocumentFragment();
        }
        var tag = node.tagName.toLowerCase();
        var dropWithContent = {
          script: 1, style: 1, head: 1, meta: 1, title: 1,
          iframe: 1, object: 1, embed: 1, svg: 1
        };
        if (dropWithContent[tag]) {
          return document.createDocumentFragment();
        }
        if (tag === 'br') {
          return document.createElement('br');
        }

        var frag = document.createDocumentFragment();
        for (var i = 0; i < node.childNodes.length; i++) {
          frag.appendChild(sanitizeDomNode(node.childNodes[i]));
        }

        if (tag === 'a') {
          var href = normalizeUrlJs(node.getAttribute('href') || '');
          if (!href) return frag;
          var a = document.createElement('a');
          a.setAttribute('href', href);
          a.appendChild(frag);
          return a;
        }

        if (tag === 'b' || tag === 'strong') {
          var s = document.createElement('strong');
          s.appendChild(frag);
          return s;
        }
        if (tag === 'i' || tag === 'em') {
          var em = document.createElement('em');
          em.appendChild(frag);
          return em;
        }
        if (tag === 'u') {
          var u = document.createElement('u');
          u.appendChild(frag);
          return u;
        }
        if (tag === 'ul' || tag === 'ol' || tag === 'li' || tag === 'blockquote') {
          var el = document.createElement(tag);
          el.appendChild(frag);
          return el;
        }
        if (tag === 'p' || tag === 'div') {
          var p = document.createElement('p');
          p.appendChild(frag);
          return p;
        }
        if (/^h[1-6]$/.test(tag)) {
          var hp = document.createElement('p');
          var hs = document.createElement('strong');
          hs.appendChild(frag);
          hp.appendChild(hs);
          return hp;
        }
        if (tag === 'span') {
          var st = (node.getAttribute('style') || '').toLowerCase();
          var wrapped = frag;
          if (/text-decoration(?:-line)?\\s*:[^;]*underline/.test(st)) {
            var su = document.createElement('u');
            su.appendChild(wrapped);
            wrapped = su;
          }
          if (/font-style\\s*:\\s*italic/.test(st)) {
            var si = document.createElement('em');
            si.appendChild(wrapped);
            wrapped = si;
          }
          if (/font-weight\\s*:\\s*(bold|bolder|[6-9]00)/.test(st)) {
            var sb = document.createElement('strong');
            sb.appendChild(wrapped);
            wrapped = sb;
          }
          return wrapped;
        }
        return frag;
      }

      function sanitizeHtmlStringInDom(rawHtml) {
        var container = document.createElement('div');
        container.innerHTML = rawHtml || '';
        var out = document.createElement('div');
        for (var i = 0; i < container.childNodes.length; i++) {
          out.appendChild(sanitizeDomNode(container.childNodes[i]));
        }
        return out.innerHTML;
      }

      function findAnchorAncestor(node) {
        var cur = node;
        while (cur && cur !== editor) {
          if (cur.nodeType === 1 && cur.tagName && cur.tagName.toLowerCase() === 'a') {
            return cur;
          }
          cur = cur.parentNode;
        }
        return null;
      }

      function saveCurrentSelection() {
        var sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          var r = sel.getRangeAt(0);
          if (editor.contains(r.commonAncestorContainer)) {
            savedRange = r.cloneRange();
            activeAnchor = findAnchorAncestor(r.commonAncestorContainer);
          }
        }
      }

      function restoreSelection() {
        editor.focus();
        var sel = window.getSelection();
        if (savedRange && sel) {
          sel.removeAllRanges();
          sel.addRange(savedRange);
        }
      }

      function queryStateSafe(cmd) {
        try { return !!document.queryCommandState(cmd); } catch (e) { return false; }
      }

      function emitSelectionState() {
        saveCurrentSelection();
        var sel = window.getSelection();
        var selectedText = sel ? sel.toString() : '';
        var linkInfo = null;
        if (activeAnchor) {
          linkInfo = {
            href: activeAnchor.getAttribute('href') || '',
            text: activeAnchor.textContent || ''
          };
        }
        post({
          type: 'selection',
          state: {
            bold: queryStateSafe('bold'),
            italic: queryStateSafe('italic'),
            underline: queryStateSafe('underline'),
            ul: queryStateSafe('insertUnorderedList'),
            ol: queryStateSafe('insertOrderedList'),
            selectedText: selectedText,
            activeLink: linkInfo
          }
        });
      }

      function reportHeight() {
        var h = Math.max(editor.scrollHeight, document.body.scrollHeight, ${params.minHeight});
        post({ type: 'height', height: h });
      }

      function emitHtmlNow() {
        var html = editor.innerHTML;
        post({ type: 'change', html: html });
        reportHeight();
      }

      function scheduleEmit() {
        if (emitTimer) clearTimeout(emitTimer);
        emitTimer = setTimeout(emitHtmlNow, 90);
      }

      editor.innerHTML = ${initialJson};
      setTimeout(reportHeight, 80);

      editor.addEventListener('click', function (e) {
        var anchor = findAnchorAncestor(e.target);
        if (anchor) {
          e.preventDefault();
          activeAnchor = anchor;
          var r = document.createRange();
          r.selectNodeContents(anchor);
          savedRange = r;
        }
        setTimeout(emitSelectionState, 10);
      });

      editor.addEventListener('input', function () {
        if (editor.innerHTML === '<br>' || editor.innerHTML === '<p><br></p>') {
          // Keep clean empty placeholder behavior when all text deleted
          var txt = (editor.textContent || '').trim();
          if (!txt && !editor.querySelector('ul, ol, li, a')) {
            editor.innerHTML = '';
          }
        }
        scheduleEmit();
        emitSelectionState();
      });

      editor.addEventListener('keyup', emitSelectionState);
      editor.addEventListener('mouseup', emitSelectionState);
      editor.addEventListener('touchend', function () {
        setTimeout(emitSelectionState, 30);
      });
      editor.addEventListener('focus', function () {
        setTimeout(emitSelectionState, 20);
      });

      document.addEventListener('selectionchange', function () {
        var sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
          emitSelectionState();
        }
      });

      editor.addEventListener('paste', function (e) {
        if (!e.clipboardData) return;
        var html = e.clipboardData.getData('text/html');
        var plain = e.clipboardData.getData('text/plain');
        if (html) {
          e.preventDefault();
          var clean = sanitizeHtmlStringInDom(html);
          document.execCommand('insertHTML', false, clean);
          scheduleEmit();
          setTimeout(emitSelectionState, 20);
        } else if (plain) {
          e.preventDefault();
          var escaped = plain
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          var linked = escaped.replace(
            /(https?:\\/\\/[^\\s<>"']+)/gi,
            function (u) { return '<a href="' + u + '">' + u + '</a>'; }
          );
          var parts = linked.replace(/\\r\\n?/g, '\\n').split(/\\n{2,}/);
          var htmlOut = parts.map(function (p) {
            return '<p>' + p.replace(/\\n/g, '<br>') + '</p>';
          }).join('');
          document.execCommand('insertHTML', false, htmlOut);
          scheduleEmit();
          setTimeout(emitSelectionState, 20);
        }
      });

      window.__mailflow = {
        setHtml: function (html) {
          editor.innerHTML = html || '';
          activeAnchor = null;
          savedRange = null;
          reportHeight();
          emitSelectionState();
        },
        setTheme: function (theme) {
          var root = document.documentElement;
          root.style.setProperty('--bg', theme.bg);
          root.style.setProperty('--text', theme.text);
          root.style.setProperty('--muted', theme.muted);
          root.style.setProperty('--link', theme.link);
          root.style.setProperty('--quote-border', theme.quoteBorder);
        },
        execFormat: function (cmd) {
          restoreSelection();
          if (cmd === 'lineBreak') {
            document.execCommand('insertHTML', false, '<br>');
          } else {
            document.execCommand(cmd, false, null);
          }
          emitHtmlNow();
          setTimeout(emitSelectionState, 20);
        },
        insertHtml: function (htmlFragment) {
          restoreSelection();
          document.execCommand('insertHTML', false, htmlFragment);
          emitHtmlNow();
          setTimeout(emitSelectionState, 20);
        },
        upsertLink: function (href, anchorText) {
          restoreSelection();
          if (activeAnchor && editor.contains(activeAnchor)) {
            activeAnchor.setAttribute('href', href);
            activeAnchor.textContent = anchorText;
          } else {
            var sel = window.getSelection();
            var a = document.createElement('a');
            a.setAttribute('href', href);
            a.textContent = anchorText;

            if (sel && sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
              var range = sel.getRangeAt(0);
              range.deleteContents();
              range.insertNode(a);
              var space = document.createTextNode(' ');
              if (a.nextSibling) {
                a.parentNode.insertBefore(space, a.nextSibling);
              } else {
                a.parentNode.appendChild(space);
              }
              var nextRange = document.createRange();
              nextRange.setStartAfter(space);
              nextRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(nextRange);
              savedRange = nextRange.cloneRange();
            } else {
              var p = document.createElement('p');
              p.appendChild(a);
              editor.appendChild(p);
            }
            activeAnchor = a;
          }
          emitHtmlNow();
          setTimeout(emitSelectionState, 20);
        },
        unlinkActive: function () {
          restoreSelection();
          var target = activeAnchor;
          if (!target) {
            var sel = window.getSelection();
            if (sel && sel.rangeCount > 0) {
              target = findAnchorAncestor(sel.getRangeAt(0).commonAncestorContainer);
            }
          }
          if (target && target.parentNode) {
            var textNode = document.createTextNode(target.textContent || '');
            target.parentNode.replaceChild(textNode, target);
            var sel2 = window.getSelection();
            if (sel2) {
              var r2 = document.createRange();
              r2.setStartAfter(textNode);
              r2.collapse(true);
              sel2.removeAllRanges();
              sel2.addRange(r2);
              savedRange = r2.cloneRange();
            }
            activeAnchor = null;
          } else {
            document.execCommand('unlink', false, null);
          }
          emitHtmlNow();
          setTimeout(emitSelectionState, 20);
        }
      };
    })();
  </script>
</body>
</html>`;
}

interface RichHtmlEditorProps {
  value: string;
  onChangeHtml: (html: string) => void;
  resetVersion: number;
  placeholder?: string;
  minHeight?: number;
}

export function RichHtmlEditor({
  value,
  onChangeHtml,
  resetVersion,
  placeholder = 'Write your email here… Use the toolbar below to format text or insert clickable links.',
  minHeight = 250,
}: RichHtmlEditorProps) {
  const { colors, colorScheme } = useMailFlow();
  const isDark = colorScheme === 'dark';

  const webViewRef = useRef<WebView>(null);
  const initialHtmlRef = useRef(value);
  const lastEmittedHtmlRef = useRef(value);

  const [editorHeight, setEditorHeight] = useState(minHeight);
  const [selection, setSelection] = useState<EditorSelectionState>(
    DEFAULT_SELECTION_STATE
  );
  const [sourceMode, setSourceMode] = useState(false);
  const [sourceDraft, setSourceDraft] = useState(value);

  const [linkModalVisible, setLinkModalVisible] = useState(false);
  const [linkModalMode, setLinkModalMode] = useState<'insert' | 'edit'>('insert');
  const [linkInitialHref, setLinkInitialHref] = useState('');
  const [linkInitialText, setLinkInitialText] = useState('');

  // Keep the WebView source stable across keystrokes so typing never reloads the document
  const editorDocument = useMemo(
    () =>
      buildEditorHtmlDocument({
        initialHtml: initialHtmlRef.current,
        placeholder,
        isDark,
        minHeight,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Sync theme changes dynamically without reloading the WebView
  useEffect(() => {
    const themePayload = JSON.stringify({
      bg: isDark ? '#131C2B' : '#FFFFFF',
      text: isDark ? '#F1F5F9' : '#0F172A',
      muted: isDark ? '#64748B' : '#94A3B8',
      link: isDark ? '#60A5FA' : '#1A73E8',
      quoteBorder: isDark ? '#334155' : '#CBD5E1',
    });
    webViewRef.current?.injectJavaScript(
      `window.__mailflow && window.__mailflow.setTheme(${themePayload}); true;`
    );
  }, [isDark]);

  // Sync external updates (e.g., template loaded or draft reset)
  useEffect(() => {
    lastEmittedHtmlRef.current = value;
    setSourceDraft(value);
    const serialized = JSON.stringify(value || '');
    webViewRef.current?.injectJavaScript(
      `window.__mailflow && window.__mailflow.setHtml(${serialized}); true;`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetVersion]);

  const runEditorCommand = useCallback((cmd: string) => {
    webViewRef.current?.injectJavaScript(
      `window.__mailflow && window.__mailflow.execFormat(${JSON.stringify(cmd)}); true;`
    );
  }, []);

  const handleOpenLinkModal = useCallback(() => {
    if (selection.activeLink) {
      setLinkModalMode('edit');
      setLinkInitialHref(selection.activeLink.href);
      setLinkInitialText(selection.activeLink.text);
    } else {
      setLinkModalMode('insert');
      setLinkInitialHref('');
      setLinkInitialText(selection.selectedText || '');
    }
    setLinkModalVisible(true);
  }, [selection.activeLink, selection.selectedText]);

  const handleSaveLink = useCallback((href: string, anchorText: string) => {
    setLinkModalVisible(false);
    webViewRef.current?.injectJavaScript(
      `window.__mailflow && window.__mailflow.upsertLink(${JSON.stringify(href)}, ${JSON.stringify(anchorText)}); true;`
    );
  }, []);

  const handleRemoveLink = useCallback(() => {
    setLinkModalVisible(false);
    webViewRef.current?.injectJavaScript(
      `window.__mailflow && window.__mailflow.unlinkActive(); true;`
    );
  }, []);

  const handlePasteFromClipboard = useCallback(async () => {
    try {
      let htmlFragment = '';
      try {
        const rawHtml = await Clipboard.getStringAsync({
          preferredFormat: Clipboard.StringFormat.HTML,
        });
        if (rawHtml && /<[a-z][\s\S]*>/i.test(rawHtml)) {
          htmlFragment = sanitizeEmailHtml(rawHtml);
        }
      } catch {
        // Fallback to plain text below
      }

      if (!htmlFragment) {
        const plain = await Clipboard.getStringAsync({
          preferredFormat: Clipboard.StringFormat.PLAIN_TEXT,
        });
        if (!plain.trim()) {
          Alert.alert('Clipboard Empty', 'No text or formatted content found on the clipboard.');
          return;
        }
        htmlFragment = plainTextToEmailHtml(plain);
      }

      if (sourceMode) {
        const merged = sourceDraft ? `${sourceDraft}\n${htmlFragment}` : htmlFragment;
        const clean = sanitizeEmailHtml(merged);
        setSourceDraft(clean);
        onChangeHtml(clean);
      } else {
        webViewRef.current?.injectJavaScript(
          `window.__mailflow && window.__mailflow.insertHtml(${JSON.stringify(htmlFragment)}); true;`
        );
      }
    } catch (error) {
      Alert.alert(
        'Paste Failed',
        error instanceof Error ? error.message : 'Unable to read clipboard.'
      );
    }
  }, [onChangeHtml, sourceDraft, sourceMode]);

  const handleToggleSourceMode = useCallback(() => {
    if (sourceMode) {
      const sanitized = sanitizeEmailHtml(sourceDraft);
      lastEmittedHtmlRef.current = sanitized;
      onChangeHtml(sanitized);
      setSourceDraft(sanitized);
      setSourceMode(false);
      setTimeout(() => {
        webViewRef.current?.injectJavaScript(
          `window.__mailflow && window.__mailflow.setHtml(${JSON.stringify(sanitized)}); true;`
        );
      }, 60);
    } else {
      setSourceDraft(lastEmittedHtmlRef.current);
      setSourceMode(true);
    }
  }, [onChangeHtml, sourceDraft, sourceMode]);

  const handleWebViewMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const data = JSON.parse(event.nativeEvent.data) as {
          type: string;
          html?: string;
          height?: number;
          state?: EditorSelectionState;
        };

        if (data.type === 'change' && typeof data.html === 'string') {
          const clean = sanitizeEmailHtml(data.html);
          lastEmittedHtmlRef.current = clean;
          onChangeHtml(clean);
        } else if (data.type === 'height' && typeof data.height === 'number') {
          setEditorHeight(Math.max(minHeight, Math.min(520, Math.ceil(data.height) + 12)));
        } else if (data.type === 'selection' && data.state) {
          setSelection(data.state);
        }
      } catch {
        // Ignore malformed bridge messages
      }
    },
    [minHeight, onChangeHtml]
  );

  const toolbarButtons = [
    {
      key: 'bold',
      icon: 'format-bold' as const,
      active: selection.bold,
      label: 'Bold',
      onPress: () => runEditorCommand('bold'),
    },
    {
      key: 'italic',
      icon: 'format-italic' as const,
      active: selection.italic,
      label: 'Italic',
      onPress: () => runEditorCommand('italic'),
    },
    {
      key: 'underline',
      icon: 'format-underline' as const,
      active: selection.underline,
      label: 'Underline',
      onPress: () => runEditorCommand('underline'),
    },
    {
      key: 'ul',
      icon: 'format-list-bulleted' as const,
      active: selection.ul,
      label: 'Bullet List',
      onPress: () => runEditorCommand('insertUnorderedList'),
    },
    {
      key: 'ol',
      icon: 'format-list-numbered' as const,
      active: selection.ol,
      label: 'Numbered List',
      onPress: () => runEditorCommand('insertOrderedList'),
    },
    {
      key: 'link',
      icon: selection.activeLink ? ('link-variant' as const) : ('link-variant-plus' as const),
      active: Boolean(selection.activeLink),
      label: selection.activeLink ? 'Edit Link' : 'Insert Link',
      onPress: handleOpenLinkModal,
    },
    {
      key: 'lineBreak',
      icon: 'keyboard-return' as const,
      active: false,
      label: 'Line Break',
      onPress: () => runEditorCommand('lineBreak'),
    },
    {
      key: 'undo',
      icon: 'undo' as const,
      active: false,
      label: 'Undo',
      onPress: () => runEditorCommand('undo'),
    },
    {
      key: 'redo',
      icon: 'redo' as const,
      active: false,
      label: 'Redo',
      onPress: () => runEditorCommand('redo'),
    },
  ];

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}>
      {/* Formatting Toolbar */}
      <View
        style={[
          styles.toolbarContainer,
          {
            backgroundColor: colors.surfaceVariant,
            borderBottomColor: colors.border,
          },
        ]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={styles.toolbarScroll}>
          {!sourceMode &&
            toolbarButtons.map((btn) => (
              <Pressable
                key={btn.key}
                onPress={btn.onPress}
                accessibilityLabel={btn.label}
                style={({ pressed }) => [
                  styles.toolBtn,
                  btn.active && { backgroundColor: colors.primaryContainer },
                  pressed && { opacity: 0.7 },
                ]}>
                <MaterialCommunityIcons
                  name={btn.icon}
                  size={20}
                  color={btn.active ? colors.primary : colors.textSecondary}
                />
              </Pressable>
            ))}

          {!sourceMode && selection.activeLink ? (
            <Pressable
              onPress={handleRemoveLink}
              accessibilityLabel="Remove Hyperlink"
              style={({ pressed }) => [
                styles.toolBtn,
                { backgroundColor: colors.errorContainer },
                pressed && { opacity: 0.7 },
              ]}>
              <MaterialCommunityIcons
                name="link-variant-off"
                size={19}
                color={colors.onErrorContainer}
              />
            </Pressable>
          ) : null}

          <Pressable
            onPress={handlePasteFromClipboard}
            accessibilityLabel="Paste formatted content"
            style={({ pressed }) => [
              styles.toolTextBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
              pressed && { opacity: 0.7 },
            ]}>
            <Ionicons name="clipboard-outline" size={15} color={colors.primary} />
            <Text style={[styles.toolTextBtnLabel, { color: colors.text }]}>
              Paste
            </Text>
          </Pressable>

          <Pressable
            onPress={handleToggleSourceMode}
            accessibilityLabel="Toggle HTML Source"
            style={({ pressed }) => [
              styles.toolTextBtn,
              {
                backgroundColor: sourceMode ? colors.primaryContainer : colors.surface,
                borderColor: sourceMode ? colors.primary : colors.border,
              },
              pressed && { opacity: 0.7 },
            ]}>
            <MaterialCommunityIcons
              name="code-tags"
              size={16}
              color={sourceMode ? colors.primary : colors.textSecondary}
            />
            <Text
              style={[
                styles.toolTextBtnLabel,
                { color: sourceMode ? colors.primary : colors.textSecondary },
              ]}>
              HTML
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      {/* Inline Active Hyperlink Inspector */}
      {!sourceMode && selection.activeLink ? (
        <View
          style={[
            styles.activeLinkBar,
            {
              backgroundColor: colors.primaryContainer,
              borderBottomColor: colors.border,
            },
          ]}>
          <Ionicons name="link" size={15} color={colors.onPrimaryContainer} />
          <Text
            style={[styles.activeLinkUrl, { color: colors.onPrimaryContainer }]}
            numberOfLines={1}>
            {selection.activeLink.text}: {selection.activeLink.href}
          </Text>
          <Pressable
            onPress={() => {
              if (selection.activeLink?.href) {
                WebBrowser.openBrowserAsync(selection.activeLink.href).catch(() => undefined);
              }
            }}
            style={styles.linkActionPill}>
            <Text style={[styles.linkActionText, { color: colors.primary }]}>Open</Text>
          </Pressable>
          <Pressable onPress={handleOpenLinkModal} style={styles.linkActionPill}>
            <Text style={[styles.linkActionText, { color: colors.primary }]}>Edit</Text>
          </Pressable>
          <Pressable onPress={handleRemoveLink} style={styles.linkActionPill}>
            <Text style={[styles.linkActionText, { color: colors.error }]}>Unlink</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Editor Surface */}
      {sourceMode ? (
        <TextInput
          value={sourceDraft}
          onChangeText={(next) => {
            setSourceDraft(next);
            const clean = sanitizeEmailHtml(next);
            lastEmittedHtmlRef.current = clean;
            onChangeHtml(clean);
          }}
          multiline
          textAlignVertical="top"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="<p>Hello,</p>"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.sourceInput,
            {
              color: colors.text,
              backgroundColor: colors.surface,
              minHeight: editorHeight,
              fontFamily: Fonts.mono,
            },
          ]}
        />
      ) : (
        <View style={{ height: editorHeight }}>
          <WebView
            ref={webViewRef}
            originWhitelist={['*']}
            source={{ html: editorDocument }}
            onMessage={handleWebViewMessage}
            javaScriptEnabled
            domStorageEnabled
            scrollEnabled
            nestedScrollEnabled
            hideKeyboardAccessoryView={false}
            keyboardDisplayRequiresUserAction={false}
            style={{ backgroundColor: colors.surface }}
            onShouldStartLoadWithRequest={(req) => {
              // Keep the editor locked to its internal document; never navigate away
              return req.url === 'about:blank' || req.url.startsWith('data:');
            }}
          />
        </View>
      )}

      <LinkEditorModal
        visible={linkModalVisible}
        mode={linkModalMode}
        initialHref={linkInitialHref}
        initialText={linkInitialText}
        onClose={() => setLinkModalVisible(false)}
        onSave={handleSaveLink}
        onRemoveLink={handleRemoveLink}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  toolbarContainer: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toolbarScroll: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignItems: 'center',
    gap: 4,
  },
  toolBtn: {
    width: 36,
    height: 34,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolTextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: Radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    marginLeft: 4,
  },
  toolTextBtnLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  activeLinkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  activeLinkUrl: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
  },
  linkActionPill: {
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  linkActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sourceInput: {
    padding: 14,
    fontSize: 13.5,
    lineHeight: 20,
  },
});
