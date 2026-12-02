// Organizer space: lets the WEI board add events to the programme.
// Only reachable by organizers (see the guard in _layout.tsx).
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { colors, fonts, radius, spacing, eventTypeColors } from "@/theme";
import { Card, Screen, SectionTitle } from "@/components/Screen";
import { useT } from "@/i18n";
import { Chip } from "@/components/Chip";
import { createEvent, getAssociations, getPlaces, updateEvent, type Association, type EventInput, type EventType, type Place } from "@/api/endpoints";
import { useEvents } from "@/events/EventsProvider";import { router, useLocalSearchParams } from "expo-router";
import { TimePicker } from "@/components/TimePicker";
import { Picker } from "@expo/ui/community/picker";
import { dayKey } from "@/events/dates";
import { replace } from "expo-router/build/global-state/router.js";

const EVENT_TYPES = Object.keys(eventTypeColors) as EventType[];
/** "2027-09-01" + "20:00" → a Date in the phone's time zone, or null if the text is not valid. */
function toDate(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time))
    return null;
  const result = new Date(`${date}T${time}:00`);
  return Number.isNaN(result.getTime()) ? null : result;
}
function timeOf(isoDate: string): string {
  const d = new Date(isoDate);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function OrganizerScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { events, reload } = useEvents();
  const editing = id ? events?.find((e) => e.id === Number(id)) : undefined;
  const [title, setTitle] = useState(editing?.title ?? "");
  const [type, setType] = useState<EventType>(editing?.type ?? "PARTY");
  const [date, setDate] = useState(dayKey(editing ? new Date(editing.startsAt) : new Date()));
  const [startTime, setStartTime] = useState(editing ? timeOf(editing.startsAt) : "11:00");
  const [endTime, setEndTime] = useState(editing ? timeOf(editing.endsAt) : "13:00");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [places, setPlaces] = useState<Place[]>([]);
  const [placeId, setPlaceId] = useState(editing?.place ? String(editing.place.id) : "");
  const [associations, setAssociations] = useState<Association[]>([]);
  const [associationIds, setAssociationIds] = useState<number[]>(
    editing?.associations.map((association) => association.id) ?? [],
  );
  const [hasShotgun, setHasShotgun] = useState(editing?.shotgun != null);
  const [shotgunUrl, setShotgunUrl] = useState(editing?.shotgun?.url ?? "");
  const opensAt = editing?.shotgun?.opensAt;
  const [shotgunDate, setShotgunDate] = useState(dayKey(opensAt ? new Date(opensAt) : new Date()));
  const [shotgunTime, setShotgunTime] = useState(opensAt ? timeOf(opensAt) : "12:00");

  useEffect(() => {
    getPlaces().then(setPlaces, () => setPlaces([]));
      getAssociations().then(setAssociations, () => setAssociations([]));

  }, []);
  function toggleAssociation(id: number) {
    setAssociationIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  

  async function publish() {
    if (title.trim() === "") {
      setError(t.organizer.missingTitle);
      return;
    }
    const startsAt = toDate(date, startTime);
    let endsAt = toDate(date, endTime);
    if (!startsAt || !endsAt) {
      setError(t.organizer.invalidDate);
      return;
    }
    // A party from 22:00 to 02:00 ends the next day.
    if (endsAt <= startsAt)
      endsAt = new Date(endsAt.getTime() + 24 * 60 * 60 * 1000);
    let shotgunOpensAt: Date | null = null;
    if (hasShotgun) {
      if (!shotgunUrl.trim().startsWith("https://")) {
        setError(t.organizer.invalidShotgunUrl);
        return;
      }
      shotgunOpensAt = toDate(shotgunDate, shotgunTime);
      if (!shotgunOpensAt) {
        setError(t.organizer.invalidDate);
        return;
      }
    }
    setSending(true);
    setError(null);
    try {
      const input: EventInput = {
        title,
        description,
        type,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        placeId: placeId === "" ? null : Number(placeId),
        associationIds,
        shotgunUrl: hasShotgun ? shotgunUrl.trim() : null,
        shotgunOpensAt: shotgunOpensAt ? shotgunOpensAt.toISOString() : null,
      };
      if (editing) await updateEvent(editing.id, input);
      else await createEvent(input);
      await reload();

      if (router.canGoBack()) router.back();
      else router.replace("/profile");
      
    } catch {
      setError(t.organizer.publishFailed);
      setSending(false);
    }
  }

  return (
    <Screen>
      <SectionTitle>{editing ? t.organizer.editEvent : t.organizer.newEvent}</SectionTitle>      
      <Card>
        <Text style={styles.label}>{t.organizer.titleLabel}</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder={t.organizer.titlePlaceholder}
          placeholderTextColor={colors.muted}
        />
        <Text style={styles.label}>{t.organizer.typeLabel}</Text>
        <View style={styles.chips}>
          {EVENT_TYPES.map((eventType) => (
            <Chip
              key={eventType}
              label={t.eventTypes[eventType]}
              dotColor={eventTypeColors[eventType]}
              selected={type === eventType}
              onPress={() => setType(eventType)}
            />
          ))}
        </View>
        <Text style={styles.label}>{t.organizer.dateLabel}</Text>
        <TextInput
          style={styles.input}
          value={date}
          onChangeText={setDate}
          placeholder="2027-09-01"
          placeholderTextColor={colors.muted}
        />
        <View style={styles.row}>
          <View style={styles.rowItem}>
            <Text style={styles.label}>{t.organizer.startLabel}</Text>
            <TimePicker value={startTime} onChange={setStartTime} />
          </View>
          <View style={styles.rowItem}>
            <Text style={styles.label}>{t.organizer.endLabel}</Text>
            <TimePicker value={endTime} onChange={setEndTime} />
          </View>
        </View>
        <Text style={styles.label}>{t.organizer.placeLabel}</Text>
        <Picker style={styles.picker} selectedValue={placeId} onValueChange={setPlaceId}>
          <Picker.Item label={t.organizer.noPlace} value="" />
          {places.map((place) => (
            <Picker.Item key={place.id} label={place.name} value={String(place.id)} />
          ))}
        </Picker>
        <Text style={styles.label}>{t.organizer.associationsLabel}</Text>
        <View style={styles.chips}>
          {associations.map((association) => (
            <Chip
              key={association.id}
              label={association.name}
              selected={associationIds.includes(association.id)}
              onPress={() => toggleAssociation(association.id)}
            />
          ))}
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.label}>{t.organizer.shotgunLabel}</Text>
          <Switch value={hasShotgun} onValueChange={setHasShotgun} />
        </View>
        {hasShotgun && (
          <>
            <Text style={styles.label}>{t.organizer.shotgunUrlLabel}</Text>
            <TextInput
              style={styles.input}
              value={shotgunUrl}
              onChangeText={setShotgunUrl}
              placeholder="https://"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              keyboardType="url"
            />
            <Text style={styles.label}>{t.organizer.shotgunOpensLabel}</Text>
            <View style={styles.row}>
              <View style={styles.rowItem}>
                <TextInput
                  style={styles.input}
                  value={shotgunDate}
                  onChangeText={setShotgunDate}
                  placeholder="2027-09-01"
                  placeholderTextColor={colors.muted}
                />
              </View>
              <View style={styles.rowItem}>
                <TimePicker value={shotgunTime} onChange={setShotgunTime} />
              </View>
            </View>
          </>
        )}
        <Text style={styles.label}>{t.organizer.descriptionLabel}</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={description}
          onChangeText={setDescription}
          placeholder={t.organizer.descriptionPlaceholder}
          placeholderTextColor={colors.muted}
          multiline
        />
        {error !== null && <Text style={styles.error}>{error}</Text>}
        <Pressable
          style={[styles.button, sending && styles.buttonDisabled]}
          onPress={() => void publish()}
          disabled={sending}
        >
        <Text style={styles.buttonText}>{editing ? t.organizer.save : t.organizer.publish}</Text>
        </Pressable>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: {
    fontFamily: fonts.bold,
    color: colors.navy,
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  input: {
    fontFamily: fonts.regular,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: spacing.md,
  },
  row: { flexDirection: "row", gap: spacing.md },
  rowItem: { flex: 1 },
  multiline: { minHeight: 90, textAlignVertical: "top" },
  error: { fontFamily: fonts.semiBold, color: colors.danger, marginBottom: spacing.sm },
  button: { backgroundColor: colors.navy, borderRadius: 12, padding: 12 },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { fontFamily: fonts.bold, color: "#fff", textAlign: "center" },
  picker: { marginBottom: spacing.md },
    switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md },
});
