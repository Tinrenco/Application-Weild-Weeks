// Organizer space: add or remove the campus places used by events (and later the map).
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { ApiError } from "@/api/client";
import { createPlace, deletePlace, getPlaces, type Place } from "@/api/endpoints";
import { Chip } from "@/components/Chip";
import { DeletableRow, formStyles } from "@/components/Form";
import { Card, Screen, SectionTitle } from "@/components/Screen";
import { useEvents } from "@/events/EventsProvider";
import { useT } from "@/i18n";
import { colors } from "@/theme";

const PLACE_TYPES: Place["type"][] = ["SCHOOL", "ASSOCIATION", "SPORT", "OUTDOOR", "OTHER"];

/** "48.7106, 2.1676" (as copied from Google Maps) → { latitude, longitude }, or null. */
function parseCoordinates(text: string): { latitude: number; longitude: number } | null {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

export default function ManagePlacesScreen() {
  const t = useT();
  const { reload: reloadEvents } = useEvents();
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const [name, setName] = useState("");
  const [type, setType] = useState<Place["type"]>("SCHOOL");
  const [coordinates, setCoordinates] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPlaces(await getPlaces());
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, []);

  // First load. Promise callbacks (not load()) so React does not update state during the effect.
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

  async function add() {
    if (name.trim() === "") {
      setError(t.manage.missingName);
      return;
    }
    const position = parseCoordinates(coordinates);
    if (!position) {
      setError(t.manage.invalidCoordinates);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await createPlace({ name: name.trim(), type, ...position });
      setName("");
      setCoordinates("");
      await load();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? t.manage.placeExists : t.manage.sendFailed);
    } finally {
      setSending(false);
    }
  }

  async function remove(place: Place) {
    await deletePlace(place.id);
    await load();
    await reloadEvents(); // events of this place now have no place
  }

  return (
    <Screen>
      <SectionTitle>{t.manage.newPlace}</SectionTitle>
      <Card>
        <Text style={formStyles.label}>{t.manage.nameLabel}</Text>
        <TextInput
          style={formStyles.input}
          value={name}
          onChangeText={setName}
          placeholder={t.manage.placeNamePlaceholder}
          placeholderTextColor={colors.muted}
        />
        <Text style={formStyles.label}>{t.manage.placeTypeLabel}</Text>
        <View style={formStyles.chips}>
          {PLACE_TYPES.map((placeType) => (
            <Chip
              key={placeType}
              label={t.manage.placeTypes[placeType]}
              selected={type === placeType}
              onPress={() => setType(placeType)}
            />
          ))}
        </View>
        <Text style={formStyles.label}>{t.manage.coordinatesLabel}</Text>
        <Text style={formStyles.hint}>{t.manage.coordinatesHint}</Text>
        <TextInput
          style={formStyles.input}
          value={coordinates}
          onChangeText={setCoordinates}
          placeholder="48.7106, 2.1676"
          placeholderTextColor={colors.muted}
          keyboardType="numbers-and-punctuation"
          autoCapitalize="none"
        />
        {error !== null && <Text style={formStyles.error}>{error}</Text>}
        <Pressable
          style={[formStyles.button, sending && formStyles.buttonDisabled]}
          onPress={() => void add()}
          disabled={sending}
        >
          <Text style={formStyles.buttonText}>{t.manage.add}</Text>
        </Pressable>
      </Card>

      <SectionTitle>{t.manage.places}</SectionTitle>
      <Card>
        {loadFailed && <Text style={formStyles.error}>{t.manage.loadFailed}</Text>}
        {places === null && !loadFailed && <Text style={formStyles.muted}>{t.common.loading}</Text>}
        {places?.length === 0 && <Text style={formStyles.muted}>{t.manage.noPlaces}</Text>}
        {places?.map((place) => (
          <DeletableRow
            key={place.id}
            title={place.name}
            subtitle={`${t.manage.placeTypes[place.type]} · ${place.latitude}, ${place.longitude}`}
            deleteHint={t.manage.deletePlaceHint}
            onDelete={() => remove(place)}
          />
        ))}
      </Card>
    </Screen>
  );
}
