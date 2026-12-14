export const MOODS = [
  { label: "😊", value: "happy", nameKey: "moodHappy" },
  { label: "😐", value: "neutral", nameKey: "moodNeutral" },
  { label: "😔", value: "sad", nameKey: "moodSad" },
  { label: "😴", value: "tired", nameKey: "moodTired" },
  { label: "😤", value: "angry", nameKey: "moodAngry" },
  { label: "🤯", value: "overwhelmed", nameKey: "moodOverwhelmed" },
] as const;

/** Translation key for a stored mood value ("tired" -> "moodTired"). */
export function moodKey(value: string): string {
  return MOODS.find((m) => m.value === value)?.nameKey ?? value;
}

export function moodEmoji(value: string): string {
  return MOODS.find((m) => m.value === value)?.label ?? "";
}
