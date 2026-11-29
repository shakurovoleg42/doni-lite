import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";

import { voiceNotesApi } from "@/api/endpoints";
import { errorMessage } from "@/api/errors";
import { queryKeys } from "@/api/queryClient";
import type { UploadFile } from "@/api/transport";
import type { PermissionApi } from "@/permissions/usePermission";
import { showToast } from "@/ui/toast";

export const MAX_RECORDING_SEC = 60;

export const microphonePermission: PermissionApi = {
  get: getRecordingPermissionsAsync,
  request: requestRecordingPermissionsAsync,
};

export function useVoiceNotes() {
  return useQuery({ queryKey: queryKeys.voiceNotes, queryFn: voiceNotesApi.list });
}

export function useUploadVoiceNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ file, durationSec }: { file: UploadFile; durationSec: number }) =>
      voiceNotesApi.upload(file, durationSec),
    onSuccess: () => {
      showToast("Заметка отправлена");
      return queryClient.invalidateQueries({ queryKey: queryKeys.voiceNotes });
    },
    onError: (error) => showToast(`Не удалось отправить. ${errorMessage(error)}`, "danger"),
  });
}

export type Recording = { file: UploadFile; durationSec: number };

/**
 * Запись голосовой заметки: start → (stop | автостоп на 60 с) → recording с файлом.
 * Таймер берём из состояния рекордера (обновляется каждые 200 мс).
 */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 200);
  const [recording, setRecording] = useState<Recording | null>(null);
  const stopping = useRef(false);

  const start = useCallback(async () => {
    setRecording(null);
    try {
      // allowsRecording включает запись на iOS; playsInSilentMode — звук даже при беззвучном режиме.
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      // forDuration — страховка на стороне натива, основной стоп — эффект ниже.
      recorder.record({ forDuration: MAX_RECORDING_SEC + 1 });
    } catch (error) {
      showToast(`Не удалось начать запись. ${errorMessage(error)}`, "danger");
    }
  }, [recorder]);

  const stop = useCallback(async () => {
    if (stopping.current) return; // кнопка и автостоп могут сработать одновременно
    stopping.current = true;
    try {
      const durationSec = Math.min(MAX_RECORDING_SEC, Math.max(1, Math.round(recorder.currentTime)));
      await recorder.stop();
      // Без этого на iOS звук при прослушивании пойдёт в разговорный динамик.
      await setAudioModeAsync({ allowsRecording: false });
      if (recorder.uri) {
        setRecording({
          durationSec,
          file: { uri: recorder.uri, name: `voice-${Date.now()}.m4a`, type: "audio/mp4" },
        });
      }
    } finally {
      stopping.current = false;
    }
  }, [recorder]);

  // Лимит 60 секунд из ТЗ.
  const reachedLimit = recorderState.isRecording && recorderState.durationMillis >= MAX_RECORDING_SEC * 1000;
  useEffect(() => {
    if (reachedLimit) void stop();
  }, [reachedLimit, stop]);

  return {
    isRecording: recorderState.isRecording,
    elapsedSec: Math.floor(recorderState.durationMillis / 1000),
    recording,
    start,
    stop,
    discard: () => setRecording(null),
  };
}
