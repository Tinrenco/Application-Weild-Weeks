// Organizer space: import the sponsorship families from a CSV file, and check the result.
// The file format and what the import does are explained in api/src/families.ts.
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/api/client";
import {
  getFamilies,
  importFamilies,
  type CsvProblem,
  type FamiliesImportSummary,
  type FamilyOverview,
} from "@/api/endpoints";
import { formStyles } from "@/components/Form";
import { Card, Screen, SectionTitle } from "@/components/Screen";
import { useSession } from "@/auth/SessionProvider";
import { useT } from "@/i18n";
import { colors, fonts, radius, spacing } from "@/theme";

/** The file chosen by the organizer, read but not sent yet. */
type PickedFile = { name: string; content: string };

/** Reads the picked file as text: from the browser on the web preview, from the phone otherwise. */
async function readPickedFile(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (Platform.OS === "web" && asset.file) return asset.file.text();
  return new File(asset.uri).text();
}

export default function ManageFamiliesScreen() {
  const t = useT();
  const { refreshUser } = useSession();
  const [families, setFamilies] = useState<FamilyOverview[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<CsvProblem[]>([]);
  const [summary, setSummary] = useState<FamiliesImportSummary | null>(null);

  const load = useCallback(async () => {
    try {
      setFamilies(await getFamilies());
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, []);

  // First load. Promise callbacks (not load()) so React does not update state during the effect.
  useEffect(() => {
    let cancelled = false;
    getFamilies().then(
      (list) => !cancelled && setFamilies(list),
      () => !cancelled && setLoadFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  /** Step 1: choose and read the file. Nothing is sent before the confirmation. */
  async function choose() {
    setError(null);
    setProblems([]);
    setSummary(null);
    const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    try {
      setPicked({ name: asset.name, content: await readPickedFile(asset) });
    } catch {
      setError(t.manage.readFailed);
    }
  }

  /** Step 2: send it. The API checks every line and changes nothing if one is wrong. */
  async function confirmImport() {
    if (!picked) return;
    setImporting(true);
    setError(null);
    try {
      setSummary(await importFamilies(picked.content));
      setPicked(null);
      await load();
      // My own family may have changed: refresh the profile tab.
      await refreshUser().catch(() => undefined);
    } catch (e) {
      const body = e instanceof ApiError ? (e.body as { error?: string; problems?: CsvProblem[] } | null) : null;
      if (body?.error === "invalid_csv" && body.problems) setProblems(body.problems);
      else setError(t.manage.importFailed);
      setPicked(null);
    } finally {
      setImporting(false);
    }
  }

  return (
    <Screen>
      <SectionTitle>{t.manage.importTitle}</SectionTitle>
      <Card>
        <Text style={formStyles.hint}>{t.manage.importHint}</Text>
        <Text style={styles.example}>{t.manage.importExample}</Text>
        <Text style={formStyles.hint}>{t.manage.importEmailHint}</Text>

        {error !== null && <Text style={formStyles.error}>{error}</Text>}

        {picked ? (
          <View style={styles.confirmBox}>
            <Pressable
              style={[styles.confirmButton, importing && formStyles.buttonDisabled]}
              onPress={() => void confirmImport()}
              disabled={importing}
            >
              <Text style={formStyles.buttonText}>
                {importing ? t.manage.importing : t.manage.confirmImport(picked.name)}
              </Text>
            </Pressable>
            {!importing && (
              <Pressable onPress={() => setPicked(null)}>
                <Text style={styles.cancel}>{t.manage.cancel}</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Pressable style={formStyles.button} onPress={() => void choose()}>
            <Text style={formStyles.buttonText}>{t.manage.chooseFile}</Text>
          </Pressable>
        )}

        {problems.length > 0 && (
          <View style={styles.result}>
            <Text style={formStyles.error}>{t.manage.importErrors}</Text>
            {problems.map((problem, index) => (
              <Text key={index} style={styles.problem}>
                {t.manage.csvProblem(problem.line, problem.code, problem.detail ?? "")}
              </Text>
            ))}
          </View>
        )}

        {summary && (
          <View style={styles.result}>
            <Text style={styles.success}>{t.manage.importDone(summary.families, summary.people)}</Text>
            {summary.created > 0 && <Text style={formStyles.muted}>{t.manage.importCreated(summary.created)}</Text>}
            {summary.familiesWithoutHead.length > 0 && (
              <Text style={styles.problem}>{t.manage.withoutHead(summary.familiesWithoutHead.join(", "))}</Text>
            )}
          </View>
        )}
      </Card>

      <SectionTitle>{t.manage.currentFamilies}</SectionTitle>
      {loadFailed && <Text style={formStyles.error}>{t.manage.loadFailed}</Text>}
      {families === null && !loadFailed && <Text style={formStyles.muted}>{t.common.loading}</Text>}
      {families?.length === 0 && <Text style={formStyles.muted}>{t.manage.noFamilies}</Text>}
      {families?.map((family) => (
        <Card key={family.id}>
          <Text style={styles.familyName}>{family.name}</Text>
          <Text style={formStyles.muted}>{t.manage.membersCount(family.members.length)}</Text>
          {family.members.map((member) => (
            <View key={member.id} style={styles.member}>
              <Text style={styles.memberName}>
                {member.firstName} {member.lastName}
                {!member.hasLoggedIn && <Text style={formStyles.muted}> · {t.manage.notLoggedIn}</Text>}
              </Text>
              {member.isFamilyHead && <Text style={styles.tag}>{t.profile.familyHead}</Text>}
            </View>
          ))}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  example: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    fontSize: 11,
    color: colors.ink,
    backgroundColor: colors.sand,
    borderRadius: radius.sm,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  confirmBox: { gap: spacing.sm, alignItems: "stretch" },
  confirmButton: { backgroundColor: colors.danger, borderRadius: 12, padding: 12 },
  cancel: { fontFamily: fonts.semiBold, color: colors.muted, textAlign: "center" },
  result: { marginTop: spacing.md, gap: 4 },
  problem: { fontFamily: fonts.regular, color: colors.danger, fontSize: 13 },
  success: { fontFamily: fonts.bold, color: colors.ok },
  familyName: { fontFamily: fonts.bold, color: colors.orangeDark, fontSize: 16 },
  member: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  memberName: { fontFamily: fonts.regular, color: colors.ink, fontSize: 13, flexShrink: 1 },
  tag: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.orangeDark,
    backgroundColor: colors.sand,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
});
