// Root of the app (Expo Router). Loads fonts, provides the session, and decides
// which screens are reachable: the tabs when logged in, the login screen otherwise.
import {
  Montserrat_400Regular,
  Montserrat_600SemiBold,
  Montserrat_700Bold,
  Montserrat_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/montserrat";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SessionProvider, useSession } from "@/auth/SessionProvider";
import { EventsProvider } from "@/events/EventsProvider";
import { useT } from "@/i18n";
import { colors, fonts } from "@/theme";

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Montserrat_400Regular,
    Montserrat_600SemiBold,
    Montserrat_700Bold,
    Montserrat_800ExtraBold,
  });
  if (!fontsLoaded) return null;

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
