// Organizer space: add or remove the associations that organize events.
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, TextInput } from "react-native";
import { ApiError } from "@/api/client";
import {
  createAssociation,
  deleteAssociation,
  getAssociations,
  type Association,
} from "@/api/endpoints";
import { DeletableRow, formStyles } from "@/components/Form";
import { Card, Screen, SectionTitle } from "@/components/Screen";
import { useEvents } from "@/events/EventsProvider";
import { useT } from "@/i18n";
import { colors } from "@/theme";

/** "" → null (no link), "https://…" → the link, anything else → undefined (invalid). */
function toLink(text: string): string | null | undefined {
  const link = text.trim();
  if (link === "") return null;
  return link.startsWith("https://") ? link : undefined;
}

export default function ManageAssociationsScreen() {
  const t = useT();
  const { reload: reloadEvents } = useEvents();
  const [associations, setAssociations] = useState<Association[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [instagram, setInstagram] = useState("");
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setAssociations(await getAssociations());
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, []);

  // First load. Promise callbacks (not load()) so React does not update state during the effect.
  useEffect(() => {
    let cancelled = false;
    getAssociations().then(
      (list) => !cancelled && setAssociations(list),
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
    const instagramUrl = toLink(instagram);
    const websiteUrl = toLink(website);
    if (instagramUrl === undefined || websiteUrl === undefined) {
      setError(t.manage.invalidLink);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await createAssociation({ name: name.trim(), description, instagramUrl, websiteUrl });
      setName("");
      setDescription("");
      setInstagram("");
      setWebsite("");
      await load();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? t.manage.associationExists : t.manage.sendFailed);
    } finally {
      setSending(false);
    }
  }

  async function remove(association: Association) {
    await deleteAssociation(association.id);
    await load();
    await reloadEvents(); // its events no longer list it as organizer
  }

  return (
    <Screen>
      <SectionTitle>{t.manage.newAssociation}</SectionTitle>
      <Card>
        <Text style={formStyles.label}>{t.manage.nameLabel}</Text>
        <TextInput
          style={formStyles.input}
          value={name}
          onChangeText={setName}
          placeholder={t.manage.associationNamePlaceholder}
          placeholderTextColor={colors.muted}
        />
        <Text style={formStyles.label}>{t.manage.descriptionLabel}</Text>
        <TextInput
          style={[formStyles.input, formStyles.multiline]}
          value={description}
          onChangeText={setDescription}
          multiline
        />
        <Text style={formStyles.label}>{t.manage.instagramLabel}</Text>
        <TextInput
          style={formStyles.input}
          value={instagram}
          onChangeText={setInstagram}
          placeholder="https://www.instagram.com/…"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          keyboardType="url"
        />
        <Text style={formStyles.label}>{t.manage.websiteLabel}</Text>
        <TextInput
          style={formStyles.input}
          value={website}
          onChangeText={setWebsite}
          placeholder="https://"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          keyboardType="url"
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

      <SectionTitle>{t.manage.associations}</SectionTitle>
      <Card>
        {loadFailed && <Text style={formStyles.error}>{t.manage.loadFailed}</Text>}
        {associations === null && !loadFailed && <Text style={formStyles.muted}>{t.common.loading}</Text>}
        {associations?.length === 0 && <Text style={formStyles.muted}>{t.manage.noAssociations}</Text>}
        {associations?.map((association) => (
          <DeletableRow
            key={association.id}
            title={association.name}
            subtitle={association.description}
            deleteHint={t.manage.deleteAssociationHint}
            onDelete={() => remove(association)}
          />
        ))}
      </Card>
    </Screen>
  );
}
