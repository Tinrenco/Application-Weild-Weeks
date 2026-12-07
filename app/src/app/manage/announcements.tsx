// Organizer space: publish or remove the announcements shown on the home screen.
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, TextInput } from "react-native";
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncements,
  type Announcement,
} from "@/api/endpoints";
import { DeletableRow, formStyles } from "@/components/Form";
import { Card, Screen, SectionTitle } from "@/components/Screen";
import { formatDayAndTime } from "@/events/dates";
import { useT } from "@/i18n";
import { colors } from "@/theme";

export default function ManageAnnouncementsScreen() {
  const t = useT();
  const [announcements, setAnnouncements] = useState<Announcement[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setAnnouncements(await getAnnouncements());
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, []);

  // First load. Promise callbacks (not load()) so React does not update state during the effect.
  useEffect(() => {
    let cancelled = false;
    getAnnouncements().then(
      (list) => !cancelled && setAnnouncements(list),
      () => !cancelled && setLoadFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  async function publish() {
    if (title.trim() === "" || content.trim() === "") {
      setError(t.manage.missingAnnouncement);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await createAnnouncement({ title: title.trim(), content: content.trim() });
      setTitle("");
      setContent("");
      await load();
    } catch {
      setError(t.manage.sendFailed);
    } finally {
      setSending(false);
    }
  }

  async function remove(announcement: Announcement) {
    await deleteAnnouncement(announcement.id);
    await load();
  }

  return (
    <Screen>
      <SectionTitle>{t.manage.newAnnouncement}</SectionTitle>
      <Card>
        <Text style={formStyles.label}>{t.organizer.titleLabel}</Text>
        <TextInput
          style={formStyles.input}
          value={title}
          onChangeText={setTitle}
          placeholder={t.manage.announcementTitlePlaceholder}
          placeholderTextColor={colors.muted}
        />
        <Text style={formStyles.label}>{t.manage.contentLabel}</Text>
        <TextInput
          style={[formStyles.input, formStyles.multiline]}
          value={content}
          onChangeText={setContent}
          multiline
        />
        {error !== null && <Text style={formStyles.error}>{error}</Text>}
        <Pressable
          style={[formStyles.button, sending && formStyles.buttonDisabled]}
          onPress={() => void publish()}
          disabled={sending}
        >
          <Text style={formStyles.buttonText}>{t.manage.publish}</Text>
        </Pressable>
      </Card>

      <SectionTitle>{t.manage.announcements}</SectionTitle>
      <Card>
        {loadFailed && <Text style={formStyles.error}>{t.manage.loadFailed}</Text>}
        {announcements === null && !loadFailed && <Text style={formStyles.muted}>{t.common.loading}</Text>}
        {announcements?.length === 0 && <Text style={formStyles.muted}>{t.announcements.none}</Text>}
        {announcements?.map((announcement) => (
          <DeletableRow
            key={announcement.id}
            title={announcement.title}
            subtitle={formatDayAndTime(t, announcement.publishedAt)}
            onDelete={() => remove(announcement)}
          />
        ))}
      </Card>
    </Screen>
  );
}
