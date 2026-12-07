import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/api/client";
import { getAnnouncements, getHealth, type Announcement, type Health } from "@/api/endpoints";
import { useSession } from "@/auth/SessionProvider";
import { Card, Screen, SectionTitle } from "@/components/Screen";
import { useT } from "@/i18n";
import { colors, fonts } from "@/theme";
import { EventRow } from "@/components/EventRow";
import { useEvents } from "@/events/EventsProvider";
import { dayKey, formatDayAndTime, formatDayLong } from "@/events/dates";

/** How many announcements the home screen shows (newest first). */
const ANNOUNCEMENTS_SHOWN = 3;

type Status = "loading" | "ok" | "dbDown" | "down";

function toStatus(health: Health): Status {
  return health.database === "ok" ? "ok" : "dbDown";
}

export default function HomeScreen() {
  const t = useT();
  const { user } = useSession();
  const { events } = useEvents();
  const now = new Date();
  const current = (events ?? []).filter(
    (event) => new Date(event.startsAt) <= now && now < new Date(event.endsAt),
  );
  const next = (events ?? []).find((event) => new Date(event.startsAt) > now);
  const upcomingFavorites = (events ?? [])
    .filter((event) => event.isFavorite && new Date(event.startsAt) > now)
    .slice(0, 5); //Show at most 5
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  // Reloaded each time the tab is shown, so a new announcement appears without restarting.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getAnnouncements().then(
        (list) => !cancelled && setAnnouncements(list.slice(0, ANNOUNCEMENTS_SHOWN)),
        () => undefined, // keep the previous list; the API status card below shows the problem
      );
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0); // incremented by "Retry" to re-run the check

  useEffect(() => {
    let cancelled = false; // ignore the answer if the screen was left meanwhile
    getHealth().then(
      (health) => !cancelled && setStatus(toStatus(health)),
      // A 503 from /health means the API runs but the database does not.
      (error) =>
        !cancelled &&
        setStatus(error instanceof ApiError && error.status === 503 ? "dbDown" : "down"),
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  function retry() {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }

  const label = {
    loading: t.common.loading,
    ok: t.home.apiOk,
    dbDown: t.home.apiDbDown,
    down: t.home.apiDown,
  }[status];
  const dotColor = status === "ok" ? colors.ok : status === "loading" ? colors.muted : colors.danger;

  return (
    <Screen>
      <Text style={styles.greeting}>{t.home.greeting(user?.firstName ?? "")}</Text>
      {announcements.length > 0 && (
        <>
          <SectionTitle>{t.announcements.title}</SectionTitle>
          {announcements.map((announcement) => (
            <Card key={announcement.id}>
              <Text style={styles.announcementTitle}>{announcement.title}</Text>
              <Text style={styles.announcementContent}>{announcement.content}</Text>
              <Text style={styles.muted}>
                {[
                  formatDayAndTime(t, announcement.publishedAt),
                  announcement.author &&
                    t.announcements.by(`${announcement.author.firstName} ${announcement.author.lastName}`),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </Card>
          ))}
        </>
      )}
      <SectionTitle>{t.home.now}</SectionTitle>
      {current.length > 0 ? (
        current.map((event) => <EventRow key={event.id} event={event} />)
      ) : (
        <Text style={styles.muted}>{t.home.nothingNow}</Text>
      )}
      <SectionTitle>{t.home.favoritesNext}</SectionTitle>
      {upcomingFavorites.length > 0 ? (
        upcomingFavorites.map((event) => (
          <View key={event.id} style={styles.dayAndEvent}>
            <Text style={styles.muted}>{formatDayLong(t, dayKey(new Date(event.startsAt)))}</Text>
            <EventRow event={event} />
          </View>
        ))
      ) : (
        <Text style={styles.muted}>{t.home.favoritesHint}</Text>
      )}
      <SectionTitle>{t.home.next}</SectionTitle>
      {next ? (
        <>
          <Text style={styles.muted}>{formatDayLong(t, dayKey(new Date(next.startsAt)))}</Text>
          <EventRow event={next} />
        </>
      ) : (
        <Text style={styles.muted}>{t.home.nothingNext}</Text>
      )}
      <SectionTitle>{t.home.apiStatus}</SectionTitle>
      <Card>
        <View style={styles.row}>
          <View style={[styles.dot, { backgroundColor: dotColor }]} />
          <Text style={styles.status}>{label}</Text>
        </View>
        {status !== "ok" && status !== "loading" && (
          <Pressable onPress={retry}>
            <Text style={styles.link}>{t.common.retry}</Text>
          </Pressable>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  greeting: { fontFamily: fonts.extraBold, fontSize: 24, color: colors.navy },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  status: { fontFamily: fonts.semiBold, color: colors.ink, flexShrink: 1 },
  muted: { fontFamily: fonts.regular, color: colors.muted, fontSize: 13 },
  dayAndEvent: { gap: 4, marginBottom: 8 },
  announcementTitle: { fontFamily: fonts.bold, color: colors.navy, fontSize: 15 },
  announcementContent: { fontFamily: fonts.regular, color: colors.ink, fontSize: 13, lineHeight: 19 },
  link: { fontFamily: fonts.bold, color: colors.navy, textDecorationLine: "underline", marginTop: 4 },
});
