import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { getAnnouncements, type Announcement } from "@/api/endpoints";
import { useSession } from "@/auth/SessionProvider";
import { Card, Screen, SectionTitle } from "@/components/Screen";
import { useT } from "@/i18n";
import { colors, fonts } from "@/theme";
import { EventRow } from "@/components/EventRow";
import { useEvents } from "@/events/EventsProvider";
import { dayKey, formatDayAndTime, formatDayLong } from "@/events/dates";

/** How many announcements the home screen shows (newest first). */
const ANNOUNCEMENTS_SHOWN = 3;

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
        () => undefined, // no network: keep the previous list
      );
      return () => {
        cancelled = true;
      };
    }, []),
  );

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
    </Screen>
  );
}

const styles = StyleSheet.create({
  greeting: { fontFamily: fonts.extraBold, fontSize: 24, color: colors.navy },
  muted: { fontFamily: fonts.regular, color: colors.muted, fontSize: 13 },
  dayAndEvent: { gap: 4, marginBottom: 8 },
  announcementTitle: { fontFamily: fonts.bold, color: colors.navy, fontSize: 15 },
  announcementContent: { fontFamily: fonts.regular, color: colors.ink, fontSize: 13, lineHeight: 19 },
});
