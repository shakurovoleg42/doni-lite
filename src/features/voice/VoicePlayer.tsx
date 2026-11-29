import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { StyleSheet, View } from "react-native";

import { Button, Caption } from "@/ui/components";
import { radius, spacing, useTheme } from "@/ui/theme";

export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/**
 * Плеер одной заметки: и для прослушивания перед отправкой, и в списке отправленных.
 * Плеер создаётся на uri и освобождается сам, когда компонент уходит с экрана.
 */
export function VoicePlayer({ uri, durationSec }: { uri: string; durationSec: number }) {
  const theme = useTheme();
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const total = status.duration > 0 ? status.duration : durationSec;
  const progress = total > 0 ? Math.min(1, status.currentTime / total) : 0;

  const toggle = () => {
    if (status.playing) return player.pause();
    // Доиграли до конца → начинаем сначала.
    if (status.didJustFinish || status.currentTime >= total - 0.1) void player.seekTo(0);
    player.play();
  };

  return (
    <View style={styles.row}>
      <Button
        title={status.playing ? "Пауза" : "Слушать"}
        variant="secondary"
        onPress={toggle}
        disabled={!status.isLoaded}
        style={styles.button}
      />
      <View style={styles.flex}>
        <View style={[styles.track, { backgroundColor: theme.border }]}>
          <View style={[styles.fill, { backgroundColor: theme.primary, width: `${progress * 100}%` }]} />
        </View>
        <Caption>
          {formatDuration(status.currentTime)} / {formatDuration(total)}
        </Caption>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
  button: { minWidth: 100 },
  track: { height: 6, borderRadius: radius.sm, overflow: "hidden" },
  fill: { height: 6 },
});
