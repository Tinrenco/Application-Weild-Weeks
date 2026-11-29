// Time choice with two drop-down lists: hours (00-23) and minutes (every 15 minutes).
// The value is a "HH:MM" string, the format the organizer form already uses.
import { Picker } from "@expo/ui/community/picker";
import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, spacing } from "@/theme";

/** ["00", "01", ..., "23"] */
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = ["00", "15", "30", "45"];

export function TimePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [hours = "00", minutes = "00"] = value.split(":");

  return (
    <View style={styles.row}>
      <Picker style={styles.picker} selectedValue={hours} onValueChange={(h) => onChange(`${h}:${minutes}`)}>
        {HOURS.map((h) => (
          <Picker.Item key={h} label={h} value={h} />
        ))}
      </Picker>
      <Text style={styles.separator}>:</Text>
      <Picker style={styles.picker} selectedValue={minutes} onValueChange={(m) => onChange(`${hours}:${m}`)}>        
        {MINUTES.map((m) => (
          <Picker.Item key={m} label={m} value={m} />
        ))}
      </Picker>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs, marginBottom: spacing.md },
  picker: { flex: 1 },
  separator: { fontFamily: fonts.bold, color: colors.navy },
});