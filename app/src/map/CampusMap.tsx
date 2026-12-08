// Campus map on phones: the Leaflet page of campusMapHtml.ts inside a WebView.
// The web preview uses CampusMap.web.tsx instead (Expo picks it automatically).
import { useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { WebView as UntypedWebView } from "react-native-webview";
import { useT } from "@/i18n";
import { colors, fonts } from "@/theme";
import { campusMapHtml, type MapData, type MapMessage } from "./campusMapHtml";

// The types shipped with react-native-webview 14 resolve to `never` with React Native
// 0.88 (the component itself works). We describe the few props we use ourselves.
type WebViewHandle = { injectJavaScript: (script: string) => void };
type WebViewMessageEvent = { nativeEvent: { data: string } };
const WebView = UntypedWebView as unknown as ComponentType<{
  ref?: Ref<WebViewHandle>;
  source: { html: string; baseUrl: string };
  originWhitelist: string[];
  onMessage: (event: WebViewMessageEvent) => void;
  onError: () => void;
  scrollEnabled: boolean;
  style: StyleProp<ViewStyle>;
}>;

export type CampusMapProps = MapData & {
  /** False for the small map of an event page: no zoom, no drag, no tap. */
  interactive?: boolean;
  onSelect?: (placeId: number) => void;
};

export function CampusMap({ markers, focusId, interactive = true, onSelect }: CampusMapProps) {
  const t = useT();
  const webView = useRef<WebViewHandle>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Built once: changing the page would reload the map and lose the zoom.
  const html = useMemo(() => campusMapHtml({ interactive, selectedColor: colors.navy }), [interactive]);

  // Each time the markers change, ask the page to redraw them.
  useEffect(() => {
    if (!ready) return;
    const data: MapData = { markers, focusId };
    webView.current?.injectJavaScript(`window.showMap(${JSON.stringify(data)}); true;`);
  }, [ready, markers, focusId]);

  function onMessage(event: WebViewMessageEvent) {
    const message = JSON.parse(event.nativeEvent.data) as MapMessage;
    if (message.type === "ready") setReady(true);
    else if (message.type === "select") onSelect?.(message.id);
  }

  if (failed) {
    return (
      <View style={styles.failed}>
        <Text style={styles.failedText}>{t.map.loadFailed}</Text>
      </View>
    );
  }

  return (
    <WebView
      ref={webView}
      // The base URL gives the page a real address: OpenStreetMap refuses tile requests without one.
      source={{ html, baseUrl: "https://weildweeks.cs-campus.fr/" }}
      originWhitelist={["*"]}
      onMessage={onMessage}
      onError={() => setFailed(true)}
      scrollEnabled={false}
      style={styles.map}
    />
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: "#E8EFE3" },
  failed: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16, backgroundColor: colors.card },
  failedText: { fontFamily: fonts.semiBold, color: colors.muted, textAlign: "center" },
});
