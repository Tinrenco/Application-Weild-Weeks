// Campus map on the web preview (`npx expo start --web`): WebView does not exist in a
// browser, so the same Leaflet page (campusMapHtml.ts) is shown in an iframe.
// Same props as CampusMap.tsx.
import { useEffect, useMemo, useRef, useState } from "react";
import { colors } from "@/theme";
import { campusMapHtml, type MapData, type MapMessage } from "./campusMapHtml";
import type { CampusMapProps } from "./CampusMap";

export function CampusMap({ markers, focusId, interactive = true, onSelect }: CampusMapProps) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const html = useMemo(() => campusMapHtml({ interactive, selectedColor: colors.navy }), [interactive]);

  // Messages from the page: only those coming from OUR iframe.
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== iframe.current?.contentWindow || typeof event.data !== "string") return;
      const message = JSON.parse(event.data) as MapMessage;
      if (message.type === "ready") setReady(true);
      else if (message.type === "select") onSelect?.(message.id);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onSelect]);

  useEffect(() => {
    if (!ready) return;
    const data: MapData = { markers, focusId };
    iframe.current?.contentWindow?.postMessage(JSON.stringify({ type: "show", data }), "*");
  }, [ready, markers, focusId]);

  return (
    <iframe
      ref={iframe}
      srcDoc={html}
      title="map"
      style={{ border: 0, width: "100%", height: "100%", flex: 1, pointerEvents: interactive ? "auto" : "none" }}
    />
  );
}
