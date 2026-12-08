// The campus map is a small web page using Leaflet (https://leafletjs.com) and the free
// OpenStreetMap tiles. It is shown in a WebView on phones (CampusMap.tsx) and in an
// iframe on the web preview (CampusMap.web.tsx).
//
// The app and the page talk with short JSON messages:
//   app  → page : { type: "show", data: MapData }   markers to draw (see showMap below)
//   page → app  : { type: "ready" }                  the page is loaded, send the markers
//                 { type: "select", id }             the user tapped a marker
//
// Leaflet and the map tiles are downloaded from the Internet: no connection, no map.

/** One point on the map: a place. */
export type MapMarker = {
  id: number;
  latitude: number;
  longitude: number;
  /** Shown next to the marker when it is selected. */
  label: string;
  color: string;
  /** Bigger marker: something happens there on the chosen day. */
  highlighted: boolean;
  /** Outlined marker with its name: the place shown in the card under the map. */
  selected: boolean;
};

export type MapData = {
  markers: MapMarker[];
  /** Centre the map on this marker (e.g. coming from "See on the map"). */
  focusId: number | null;
};

/** Messages sent by the page to the app. */
export type MapMessage = { type: "ready" } | { type: "select"; id: number };

/** Campus of Paris-Saclay (Gif-sur-Yvette), used until markers are known. */
const CAMPUS_CENTER = [48.7095, 2.1665];

const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist";

/** The whole page. `interactive: false` for the small map on an event page (no zoom, no drag). */
export function campusMapHtml(options: { interactive: boolean; selectedColor: string }): string {
  const interactive = options.interactive ? "true" : "false";
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="stylesheet" href="${LEAFLET}/leaflet.css">
<style>
  html, body, #map { margin: 0; height: 100%; background: #E8EFE3; }
  .leaflet-tooltip { font: 600 12px sans-serif; }
</style>
</head>
<body>
<div id="map"></div>
<script src="${LEAFLET}/leaflet.js"></script>
<script>
  // Sends a message to the app (WebView on phones, parent window on the web preview).
  function send(message) {
    var text = JSON.stringify(message);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
    else window.parent.postMessage(text, "*");
  }

  var interactive = ${interactive};
  var map = L.map("map", {
    zoomControl: interactive,
    dragging: interactive,
    touchZoom: interactive,
    scrollWheelZoom: interactive,
    doubleClickZoom: interactive,
    boxZoom: interactive,
    keyboard: interactive,
  }).setView(${JSON.stringify(CAMPUS_CENTER)}, 16);

  // OpenStreetMap asks to always show this credit.
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap",
  }).addTo(map);

  var layer = L.layerGroup().addTo(map);
  var firstShow = true;
  var lastFocusId = null;

  // Draws the markers sent by the app (replaces the previous ones).
  function showMap(data) {
    layer.clearLayers();
    var points = [];
    data.markers.forEach(function (m) {
      var marker = L.circleMarker([m.latitude, m.longitude], {
        radius: m.highlighted ? 11 : 7,
        color: m.selected ? "${options.selectedColor}" : "#ffffff",
        weight: m.selected ? 4 : 2,
        fillColor: m.color,
        fillOpacity: 1,
      });
      if (m.selected) marker.bindTooltip(m.label, { permanent: true, direction: "top", offset: [0, -10] });
      marker.on("click", function () { send({ type: "select", id: m.id }); });
      marker.addTo(layer);
      points.push([m.latitude, m.longitude]);
    });

    var focus = data.markers.find(function (m) { return m.id === data.focusId; });
    if (focus && data.focusId !== lastFocusId) {
      map.setView([focus.latitude, focus.longitude], 17);
    } else if (firstShow && points.length > 1) {
      map.fitBounds(points, { padding: [30, 30], maxZoom: 17 });
    } else if (firstShow && points.length === 1) {
      map.setView(points[0], 17);
    }
    lastFocusId = data.focusId;
    if (points.length > 0) firstShow = false;
  }
  window.showMap = showMap;

  // Web preview: the app sends { type: "show", data } with postMessage.
  window.addEventListener("message", function (event) {
    try {
      var message = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      if (message && message.type === "show") showMap(message.data);
    } catch (e) {}
  });

  send({ type: "ready" });
</script>
</body>
</html>`;
}
