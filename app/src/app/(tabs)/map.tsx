// Campus map tab: every place as a dot, coloured when something happens there on the
// chosen day. Tapping a dot shows the place and its events under the map.
// Opened with ?placeId=…&day=… by "See on the map" on an event page.
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { getPlaces, type EventType, type Place } from "@/api/endpoints";
import { Chip } from "@/components/Chip";
import { EventRow } from "@/components/EventRow";
import { dayKey, formatDayLong } from "@/events/dates";
import { useEvents } from "@/events/EventsProvider";
import { useT } from "@/i18n";
import { CampusMap } from "@/map/CampusMap";
import type { MapMarker } from "@/map/campusMapHtml";
import { colors, eventTypeColors, fonts, radius, spacing } from "@/theme";

const EVENT_TYPES = Object.keys(eventTypeColors) as EventType[];

/** Today if something happens today, otherwise the next day with events, otherwise the last one. */
function defaultDay(days: string[]): string | null {
  const today = dayKey(new Date());
  return days.find((day) => day >= today) ?? days.at(-1) ?? null;
}

export default function MapScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ placeId?: string; day?: string }>();
  const { events } = useEvents();

  const [places, setPlaces] = useState<Place[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getPlaces().then(
      (list) => !cancelled && setPlaces(list),
      () => !cancelled && setLoadFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const [chosenDay, setChosenDay] = useState<string | null>(params.day ?? null);
  const [types, setTypes] = useState<EventType[]>([]); // empty = every type
  const [selectedId, setSelectedId] = useState<number | null>(
    params.placeId ? Number(params.placeId) : null,
  );

  // "See on the map" while this tab is already open: follow the new place and day.
  const paramsKey = `${params.placeId ?? ""}|${params.day ?? ""}`;
  const [appliedParams, setAppliedParams] = useState(paramsKey);
  if (paramsKey !== appliedParams) {
    setAppliedParams(paramsKey);
    if (params.placeId) setSelectedId(Number(params.placeId));
    if (params.day) setChosenDay(params.day);
  }

  // Days that have at least one event, in order (events are sorted by start).
  const days = useMemo(
    () => [...new Set((events ?? []).map((event) => dayKey(new Date(event.startsAt))))],
    [events],
  );
  const day = chosenDay ?? defaultDay(days);

  /** Events of the chosen day matching the type filters, that have a place. */
  const dayEvents = useMemo(
    () =>
      (events ?? []).filter(
        (event) =>
          event.place !== null &&
          dayKey(new Date(event.startsAt)) === day &&
          (types.length === 0 || types.includes(event.type)),
      ),
    [events, day, types],
  );

  const markers = useMemo<MapMarker[]>(
    () =>
      (places ?? []).map((place) => {
        const here = dayEvents.filter((event) => event.place?.id === place.id);
        return {
          id: place.id,
          latitude: place.latitude,
          longitude: place.longitude,
          label: place.name,
          // Colour of the first event there; grey when nothing happens there that day.
          color: here[0] ? eventTypeColors[here[0].type] : colors.inactive,
          highlighted: here.length > 0,
          selected: place.id === selectedId,
        };
      }),
    [places, dayEvents, selectedId],
  );

  const selectedPlace = places?.find((place) => place.id === selectedId) ?? null;
  const selectedEvents = dayEvents.filter((event) => event.place?.id === selectedId);

  const select = useCallback((placeId: number) => setSelectedId(placeId), []);

  function toggleType(type: EventType) {
    setTypes((current) => (current.includes(type) ? current.filter((t) => t !== type) : [...current, type]));
  }

  return (
    <View style={styles.screen}>
      {days.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsRow}
          contentContainerStyle={styles.chips}
        >
          {days.map((d) => (
            <Chip key={d} label={formatDayLong(t, d)} selected={d === day} onPress={() => setChosenDay(d)} />
          ))}
        </ScrollView>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsRow}
        contentContainerStyle={styles.chips}
      >
        {EVENT_TYPES.map((type) => (
          <Chip
            key={type}
            label={t.eventTypes[type]}
            dotColor={eventTypeColors[type]}
            selected={types.includes(type)}
            onPress={() => toggleType(type)}
          />
        ))}
      </ScrollView>

      <View style={styles.mapBox}>
        {loadFailed ? (
          <Text style={styles.message}>{t.map.loadFailed}</Text>
        ) : places?.length === 0 ? (
          <Text style={styles.message}>{t.map.noPlaces}</Text>
        ) : (
          <CampusMap markers={markers} focusId={selectedId} onSelect={select} />
        )}
      </View>

      {selectedPlace && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitle}>
              <Text style={styles.placeName}>{selectedPlace.name}</Text>
              <Text style={styles.muted}>{t.manage.placeTypes[selectedPlace.type]}</Text>
            </View>
            <Pressable onPress={() => setSelectedId(null)} hitSlop={10} accessibilityLabel={t.map.close}>
              <Ionicons name="close" size={22} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView style={styles.cardList} contentContainerStyle={styles.cardListContent}>
            {selectedEvents.length > 0 ? (
              selectedEvents.map((event) => <EventRow key={event.id} event={event} />)
            ) : (
              <Text style={styles.muted}>{day ? t.map.nothingHere(formatDayLong(t, day)) : t.map.noEvents}</Text>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingTop: spacing.sm },
  // A row of filters: only as tall as the chips (otherwise it stretches to fill the screen).
  chipsRow: { flexGrow: 0, flexShrink: 0 },
  chips: { gap: 6, paddingHorizontal: spacing.md, paddingBottom: spacing.sm, alignItems: "center" },
  mapBox: {
    flex: 1,
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: "hidden",
    backgroundColor: colors.card,
    justifyContent: "center",
  },
  message: { fontFamily: fonts.semiBold, color: colors.muted, textAlign: "center", padding: spacing.md },
  card: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    maxHeight: "45%",
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  cardTitle: { flex: 1, gap: 2 },
  placeName: { fontFamily: fonts.extraBold, color: colors.navy, fontSize: 16 },
  muted: { fontFamily: fonts.regular, color: colors.muted, fontSize: 13 },
  cardList: { flexGrow: 0 },
  cardListContent: { gap: spacing.xs },
});
