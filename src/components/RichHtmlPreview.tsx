import * as WebBrowser from 'expo-web-browser';
import React, { useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import WebView, { WebViewMessageEvent } from 'react-native-webview';

import { Radii } from '@/constants/theme';
import { useMailFlow } from '@/src/context/MailFlowContext';
import { buildPreviewDocumentHtml } from '@/src/utils/html';

interface RichHtmlPreviewProps {
  htmlBody: string;
  minHeight?: number;
}

export function RichHtmlPreview({
  htmlBody,
  minHeight = 180,
}: RichHtmlPreviewProps) {
  const { colors, colorScheme } = useMailFlow();
  const isDark = colorScheme === 'dark';
  const [contentHeight, setContentHeight] = useState(minHeight);

  const documentHtml = useMemo(
    () => buildPreviewDocumentHtml(htmlBody, isDark),
    [htmlBody, isDark]
  );

  const openExternalUrl = (url: string) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      WebBrowser.openBrowserAsync(url).catch(() => {
        Linking.openURL(url).catch(() => undefined);
      });
    } else {
      Linking.openURL(url).catch(() => undefined);
    }
  };

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        height?: number;
      };
      if (data.type === 'height' && typeof data.height === 'number') {
        setContentHeight(Math.max(minHeight, Math.ceil(data.height) + 8));
      }
    } catch {
      // Ignore
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          height: contentHeight,
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}>
      <WebView
        originWhitelist={['*']}
        source={{ html: documentHtml }}
        onMessage={handleMessage}
        scrollEnabled={false}
        javaScriptEnabled
        style={{ backgroundColor: colors.surface }}
        onShouldStartLoadWithRequest={(request) => {
          if (
            request.url === 'about:blank' ||
            request.url === 'about:srcdoc' ||
            request.url.startsWith('data:')
          ) {
            return true;
          }
          openExternalUrl(request.url);
          return false;
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
});
