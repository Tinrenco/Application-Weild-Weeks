// Association page, opened from an event: name, description, Instagram and website.
// Photos and logo come later (they need image hosting on the server).
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { getAssociations, type Association } from "@/api/endpoints";
import { Screen } from "@/components/Screen";
import { useT } from "@/i18n";
import * as Linking from "expo-linking";
import { colors, fonts, radius, spacing } from "@/theme";

export default function AssociationScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [associations, setAssociations] = useState<Association[] | null>(null);

  // Load all associations once, then pick the one in the URL.
  useEffect(() => {
    getAssociations().then(setAssociations, () => setAssociations([]));
  }, []);

  const association = associations?.find((a) => a.id === Number(id));

  if (!association) {
    return (
      <Screen>
        <Text>
          {associations === null ? t.common.loading : t.association.notFound}
        </Text>
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={styles.name}>{association.name}</Text>
      {association.description !== "" && (
        <Text style={styles.description}>{association.description}</Text>
      )}

      <View style={styles.links}>
        {association.instagramUrl && (
          <Pressable
            style={styles.button}
            onPress={() => void Linking.openURL(association.instagramUrl!)}
          >
            <Text style={styles.buttonText}>{t.association.instagram}</Text>
          </Pressable>
        )}
        {association.websiteUrl && (
          <Pressable
            style={styles.button}
            onPress={() => void Linking.openURL(association.websiteUrl!)}
          >
            <Text style={styles.buttonText}>{t.association.website}</Text>
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: {
    fontFamily: fonts.extraBold,
    fontSize: 24,
    color: colors.navy,
    marginBottom: spacing.sm,
  },
  description: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  links: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.lg },
  button: {
    flex: 1,
    backgroundColor: colors.navy,
    borderRadius: radius.sm,
    padding: 12,
  },
  buttonText: { fontFamily: fonts.bold, color: "#fff", textAlign: "center" },
});
