// Event detail page, opened from the Calendar or Favourites.
// The shotgun button is only shown to family heads (and organizers): the API sends
// the shotgun link to them only. Other users just see that a shotgun exists.
// "See on the map" opens the Map tab centred on the place (src/app/(tabs)/map.tsx).
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EventBadge, FavoriteStar } from "@/components/EventRow";
import { Card, Screen } from "@/components/Screen";
import {
  dayKey,
  formatDayAndTime,
  formatDayLong,
  formatTime,
} from "@/events/dates";
import { useEvents } from "@/events/EventsProvider";
import { useT } from "@/i18n";
import { colors, eventTypeColors, fonts, radius, spacing } from "@/theme";
import { CampusMap } from "@/map/CampusMap";
import { deleteEvent } from "@/api/endpoints";
import { useSession } from "@/auth/SessionProvider";
import { Chip } from "@/components/Chip";

export default function EventScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { events, reload } = useEvents();
  const event = events?.find((e) => e.id === Number(id));
  const { user } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!event) {
    return (
      <Screen>
        <Text style={styles.muted}>
          {events === null ? t.common.loading : t.event.notFound}
        </Text>
      </Screen>
    );
  }

  const removeEvent = async () => {
    // First tap: ask for confirmation. Second tap: really delete.
    if (!confirming) {
      setConfirming(true);
      return;
    }
    try {
      await deleteEvent(event.id);
      // Leave the page first: once reloaded, this event no longer exists.
      if (router.canGoBack()) router.back();
      else router.replace("/calendar");
      await reload();
    } catch {
      setDeleteError(t.organizer.deleteFailed);
      setConfirming(false);
    }
  };

  const organizers = event.associations.map((a) => a.name).join(", ");
  const shotgun = event.shotgun;
  const shotgunNotOpenYet =
    shotgun?.opensAt != null && new Date(shotgun.opensAt) > new Date();

  return (
    <Screen>
      <View style={styles.hero}>
        <EventBadge event={event} size={52} />
        <View style={styles.heroText}>
          <Text style={styles.title}>{event.title}</Text>
          <Text style={styles.muted}>
            {[organizers && t.event.by(organizers), t.eventTypes[event.type]]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
      </View>

      <Info
        icon="calendar-outline"
        text={formatDayLong(t, dayKey(new Date(event.startsAt)))}
      />
      <Info
        icon="time-outline"
        text={`${formatTime(t, event.startsAt)} - ${formatTime(t, event.endsAt)}`}
      />
      {event.place && <Info icon="location-outline" text={event.place.name} />}

      {event.place && (
        <>
          {/* Small map that only shows where it is; the button opens the Map tab on this place. */}
          <View style={styles.miniMap} pointerEvents="none">
            <CampusMap
              interactive={false}
              markers={[
                {
                  id: event.place.id,
                  latitude: event.place.latitude,
                  longitude: event.place.longitude,
                  label: event.place.name,
                  color: eventTypeColors[event.type],
                  highlighted: true,
                  selected: true,
                },
              ]}
              focusId={event.place.id}
            />
          </View>
          <Pressable
            style={styles.mapButton}
            onPress={() =>
              router.push({
                pathname: "/map",
                params: { placeId: String(event.place!.id), day: dayKey(new Date(event.startsAt)) },
              })
            }
          >
            <Text style={styles.mapButtonText}>{t.map.seeOnMap}</Text>
          </Pressable>
        </>
      )}

      {event.description !== "" && (
        <Text style={styles.description}>{event.description}</Text>
      )}
            {event.associations.length > 0 && (
        <View style={styles.associations}>
          {event.associations.map((association) => (
            <Chip
              key={association.id}
              label={association.name}
              selected={false}
              onPress={() =>
                router.push({ pathname: "/association/[id]", params: { id: String(association.id) } })
              }
            />
          ))}
        </View>
      )}
      {shotgun && (
        <Card>
          {shotgun.opensAt && shotgunNotOpenYet && (
            <Text style={styles.shotgunText}>
              {t.event.shotgunOpens(formatDayAndTime(t, shotgun.opensAt))}
            </Text>
          )}
          {shotgun.url ? (
            <Pressable
              style={styles.button}
              onPress={() => void Linking.openURL(shotgun.url!)}
            >
              <Text style={styles.buttonText}>{t.event.shotgunButton}</Text>
            </Pressable>
          ) : (
            <Text style={styles.muted}>{t.event.shotgunForHeads}</Text>
          )}
        </Card>
      )}

      <View style={styles.favorite}>
        <Text style={styles.favoriteLabel}>
          {event.isFavorite ? t.event.inFavorites : t.event.addFavorite}
        </Text>
        <FavoriteStar event={event} size={34} />
      </View>
            {user?.role === "ORGANIZER" && (
        <View style={styles.organizerZone}>
          {deleteError !== null && <Text style={styles.error}>{deleteError}</Text>}
          <Pressable
            style={styles.editButton}
            onPress={() => router.push({ pathname: "/organizer", params: { id: String(event.id) } })}
          >
            <Text style={styles.editButtonText}>{t.organizer.editEvent}</Text>
          </Pressable>
          <Pressable style={styles.deleteButton} onPress={() => void removeEvent()}>
            <Text style={styles.deleteButtonText}>
              {confirming ? t.organizer.confirmDelete : t.organizer.deleteEvent}
            </Text>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}

function Info({
  icon,
  text,
}: {
  icon: ComponentProps<typeof Ionicons>["name"];
  text: string;
}) {
  return (
    <View style={styles.info}>
      <Ionicons name={icon} size={16} color={colors.orangeDark} />
      <Text style={styles.infoText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    marginBottom: spacing.sm,
  },
  heroText: { flex: 1, gap: 2 },
  title: {
    fontFamily: fonts.extraBold,
    fontSize: 19,
    color: colors.orangeDark,
  },
  muted: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  info: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  infoText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.orangeDark,
  },
  description: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.ink,
    marginVertical: spacing.sm,
  },
  shotgunText: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.ink },
  button: {
    backgroundColor: colors.navy,
    borderRadius: radius.sm,
    padding: 12,
    marginTop: spacing.xs,
  },
  buttonText: { fontFamily: fonts.bold, color: "#fff", textAlign: "center" },
  favorite: { alignItems: "center", gap: spacing.xs, marginTop: spacing.md },
  favoriteLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.orangeDark,
  },
  organizerZone: { marginTop: spacing.lg, gap: spacing.sm },
  miniMap: {
    height: 150,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: "hidden",
    marginTop: spacing.sm,
  },
  mapButton: {
    borderWidth: 1,
    borderColor: colors.navy,
    borderRadius: radius.sm,
    padding: 10,
  },
  mapButtonText: { fontFamily: fonts.bold, color: colors.navy, textAlign: "center" },
  error: { fontFamily: fonts.semiBold, color: colors.danger, textAlign: "center" },
  deleteButton: { borderWidth: 1, borderColor: colors.danger, borderRadius: radius.sm, padding: 12 },
  deleteButtonText: { fontFamily: fonts.bold, color: colors.danger, textAlign: "center" },
  editButton: { backgroundColor: colors.navy, borderRadius: radius.sm, padding: 12 },
  editButtonText: { fontFamily: fonts.bold, color: "#fff", textAlign: "center" },
  associations: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: spacing.sm },
});
