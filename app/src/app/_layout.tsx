// Root of the app (Expo Router). Loads fonts, provides the session, and decides
// which screens are reachable: the tabs when logged in, the login screen otherwise.
import {
  Montserrat_400Regular,
  Montserrat_600SemiBold,
  Montserrat_700Bold,
  Montserrat_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/montserrat";
import { Stack, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SessionProvider, useSession } from "@/auth/SessionProvider";
import { EventsProvider } from "@/events/EventsProvider";
import { useT } from "@/i18n";
import { colors, fonts } from "@/theme";

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Montserrat_400Regular,
    Montserrat_600SemiBold,
    Montserrat_700Bold,
    Montserrat_800ExtraBold,
  });
  // On phones (native app), wait for the fonts, but never forever: if they fail to load,
  // show the app with the system font rather than an empty screen.
  // On the website, don't wait at all: the browser swaps the font in by itself once it
  // has downloaded, and iPhone browsers never report the font as ready, which made
  // expo-font wait for its full 12-second timeout before showing anything.
  const waitForFonts = Platform.OS !== "web";
  if (waitForFonts && !fontsLoaded && !fontError) return null;

  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </SessionProvider>
  );
}

function RootNavigator() {
  const t = useT();
  const { isLoading, user } = useSession();
  if (isLoading) return null;

  // EventsProvider shares the programme between the Calendar, Favourites and event pages.
  return (
    <EventsProvider userId={user?.id ?? null}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={user !== null}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="event/[id]"
            options={{
              headerShown: true,
              title: t.event.title,
              headerTintColor: colors.navy,
              headerTitleStyle: { fontFamily: fonts.extraBold, color: colors.navy },
              headerStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
            }}
          />
          <Stack.Screen
            name="association/[id]"
            options={{
              headerShown: true,
              title: t.association.title,
              headerTintColor: colors.navy,
              headerTitleStyle: { fontFamily: fonts.extraBold, color: colors.navy },
              headerStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={user?.role === "ORGANIZER"}>
          <Stack.Screen
            name="organizer"
            options={{
              headerShown: true,
              title: t.organizer.title,
              headerTintColor: colors.navy,
              headerTitleStyle: { fontFamily: fonts.extraBold, color: colors.navy },
              headerStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
            }}
          />
          {/* Organizer space: one screen per kind of data (src/app/manage/). */}
          {(
            [
              ["manage/places", t.manage.places],
              ["manage/associations", t.manage.associations],
              ["manage/families", t.manage.families],
              ["manage/announcements", t.manage.announcements],
            ] as const
          ).map(([name, title]) => (
            <Stack.Screen
              key={name}
              name={name}
              options={{
                headerShown: true,
                title,
                headerTintColor: colors.navy,
                headerTitleStyle: { fontFamily: fonts.extraBold, color: colors.navy },
                headerStyle: { backgroundColor: colors.background },
                headerShadowVisible: false,
              }}
            />
          ))}
        </Stack.Protected>
        <Stack.Protected guard={user === null}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
    </EventsProvider>
  );
}

/**
 * Shown by Expo Router instead of a blank screen when a screen crashes. Displays the
 * error message so a tester can report it. Uses the system font on purpose: the
 * crash may come from the custom fonts.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const t = useT();
  return (
    <View style={errorStyles.page}>
      <Text style={errorStyles.title}>{t.common.crashTitle}</Text>
      <Text style={errorStyles.message}>{error.message}</Text>
      <Pressable style={errorStyles.button} onPress={() => void retry()}>
        <Text style={errorStyles.buttonText}>{t.common.retry}</Text>
      </Pressable>
    </View>
  );
}

const errorStyles = StyleSheet.create({
  page: { flex: 1, justifyContent: "center", padding: 24, gap: 16, backgroundColor: colors.background },
  title: { fontSize: 20, fontWeight: "800", color: colors.navy },
  message: { fontSize: 13, color: colors.ink },
  button: { alignSelf: "flex-start", backgroundColor: colors.orange, borderRadius: 12, padding: 12 },
  buttonText: { color: "#fff", fontWeight: "700" },
});
