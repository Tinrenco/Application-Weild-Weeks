// Building blocks shared by the organizer screens (places, associations, announcements,
// families): form styles, an error message, and a list row with a delete button.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useT } from "@/i18n";
import { colors, fonts, radius, spacing } from "@/theme";

/** Same look as the event form in src/app/organizer.tsx. */
export const formStyles = StyleSheet.create({
  label: { fontFamily: fonts.bold, color: colors.navy, fontSize: 13, marginBottom: spacing.xs },
  input: {
    fontFamily: fonts.regular,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  multiline: { minHeight: 90, textAlignVertical: "top" },
  hint: { fontFamily: fonts.regular, color: colors.muted, fontSize: 12, marginBottom: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: spacing.md },
  error: { fontFamily: fonts.semiBold, color: colors.danger, marginBottom: spacing.sm },
  button: { backgroundColor: colors.navy, borderRadius: 12, padding: 12 },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { fontFamily: fonts.bold, color: "#fff", textAlign: "center" },
  muted: { fontFamily: fonts.regular, color: colors.muted, fontSize: 13 },
});

/**
 * One item of a list, with a delete button that asks for a second tap
 * (no system dialog: they do not work on the web preview).
 */
export function DeletableRow(props: {
  title: string;
  subtitle?: string;
  /** Shown while waiting for the second tap, e.g. what happens to the events. */
  deleteHint?: string;
  onDelete: () => Promise<void>;
}) {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  async function press() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setDeleting(true);
    setFailed(false);
    try {
      await props.onDelete(); // the parent reloads its list: this row disappears
    } catch {
      setFailed(true);
      setConfirming(false);
      setDeleting(false);
    }
  }

  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.title}>{props.title}</Text>
        {props.subtitle ? <Text style={formStyles.muted}>{props.subtitle}</Text> : null}
        {confirming && props.deleteHint ? <Text style={styles.warning}>{props.deleteHint}</Text> : null}
        {failed && <Text style={styles.warning}>{t.manage.deleteFailed}</Text>}
      </View>
      <View style={styles.actions}>
        {confirming && !deleting && (
          <Pressable onPress={() => setConfirming(false)} hitSlop={8}>
            <Text style={styles.cancel}>{t.manage.cancel}</Text>
          </Pressable>
        )}
        <Pressable
          style={[styles.delete, confirming && styles.deleteConfirm]}
          onPress={() => void press()}
          disabled={deleting}
        >
          <Text style={[styles.deleteText, confirming && styles.deleteTextConfirm]}>
            {confirming ? t.manage.confirmDelete : t.manage.delete}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.semiBold, color: colors.ink, fontSize: 14 },
  warning: { fontFamily: fonts.semiBold, color: colors.danger, fontSize: 12 },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  cancel: { fontFamily: fonts.semiBold, color: colors.muted, fontSize: 12 },
  delete: {
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  deleteConfirm: { backgroundColor: colors.danger },
  deleteText: { fontFamily: fonts.bold, color: colors.danger, fontSize: 12 },
  deleteTextConfirm: { color: "#fff" },
});
