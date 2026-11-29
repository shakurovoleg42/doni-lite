import type { ReactNode } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { errorMessage } from "@/api/errors";
import type { VoiceNote } from "@/api/schemas";
import {
  MAX_RECORDING_SEC,
  microphonePermission,
  useUploadVoiceNote,
  useVoiceNotes,
  useVoiceRecorder,
} from "@/features/voice/hooks";
import { formatDuration, VoicePlayer } from "@/features/voice/VoicePlayer";
import { PermissionNotice } from "@/permissions/PermissionNotice";
import { usePermission } from "@/permissions/usePermission";
import { Body, Button, Caption, Card, EmptyView, ErrorView, LoadingView, ScreenHeader } from "@/ui/components";
import { radius, spacing, useTheme } from "@/ui/theme";

const keyExtractor = (item: VoiceNote) => item.id;

/** Экран «Голос»: запись до 60 с → прослушивание → отправка; ниже отправленные заметки. */
export default function VoiceScreen() {
  const theme = useTheme();
  const notes = useVoiceNotes();

  let list: ReactNode;
  if (notes.isPending) list = <LoadingView label="Загружаем заметки…" />;
  else if (notes.isError && !notes.data)
    list = (
      <ErrorView message={errorMessage(notes.error)} onRetry={() => void notes.refetch()} retrying={notes.isRefetching} />
    );
  else
    list = (
      <FlatList
        data={notes.data}
        keyExtractor={keyExtractor}
        renderItem={({ item }) => <NoteRow note={item} />}
        ListHeaderComponent={<RecorderCard />}
        ListEmptyComponent={<EmptyView title="Пока нет заметок" description="Запишите первую голосовую заметку." />}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={notes.isRefetching}
            onRefresh={() => void notes.refetch()}
            colors={[theme.primary]}
            progressBackgroundColor={theme.surface}
          />
        }
      />
    );

  return (
    <SafeAreaView edges={["top"]} style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Голосовые заметки" subtitle={`До ${MAX_RECORDING_SEC} секунд`} />
      <View style={styles.flex}>{list}</View>
    </SafeAreaView>
  );
}

function RecorderCard() {
  const theme = useTheme();
  const mic = usePermission(microphonePermission);
  const recorder = useVoiceRecorder();
  const upload = useUploadVoiceNote();

  if (mic.state !== "granted") {
    return (
      <PermissionNotice
        state={mic.state}
        subject="микрофону"
        reason="Микрофон нужен, чтобы записать голосовую заметку для Doni."
        onRequest={() => void mic.request()}
      />
    );
  }

  const { recording } = recorder;

  // Записано — слушаем и отправляем.
  if (recording && !recorder.isRecording) {
    const send = () => upload.mutate(recording, { onSuccess: recorder.discard });
    return (
      <Card>
        <Body>Прослушайте перед отправкой</Body>
        <VoicePlayer uri={recording.file.uri} durationSec={recording.durationSec} />
        <Button title="Отправить" onPress={send} loading={upload.isPending} testID="send-voice" />
        <Button
          title="Записать заново"
          variant="secondary"
          onPress={() => void recorder.start()}
          disabled={upload.isPending}
        />
      </Card>
    );
  }

  const progress = recorder.elapsedSec / MAX_RECORDING_SEC;
  return (
    <Card>
      <Text style={[styles.timer, { color: recorder.isRecording ? theme.danger : theme.text }]}>
        {formatDuration(recorder.elapsedSec)} / {formatDuration(MAX_RECORDING_SEC)}
      </Text>
      <View style={[styles.track, { backgroundColor: theme.border }]}>
        <View style={[styles.fill, { backgroundColor: theme.danger, width: `${progress * 100}%` }]} />
      </View>
      {recorder.isRecording ? (
        <Button title="Остановить" variant="danger" onPress={() => void recorder.stop()} testID="stop-recording" />
      ) : (
        <Button title="Начать запись" onPress={() => void recorder.start()} testID="start-recording" />
      )}
    </Card>
  );
}

function NoteRow({ note }: { note: VoiceNote }) {
  return (
    <Card>
      <Caption>{new Date(note.createdAt).toLocaleString("ru-RU")}</Caption>
      <VoicePlayer uri={note.uri} durationSec={note.durationSec} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  timer: { fontSize: 40, fontWeight: "700", textAlign: "center", fontVariant: ["tabular-nums"] },
  track: { height: 6, borderRadius: radius.sm, overflow: "hidden" },
  fill: { height: 6 },
});
