import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";

import { documentsApi } from "@/api/endpoints";
import { errorMessage } from "@/api/errors";
import { queryKeys } from "@/api/queryClient";
import type { UploadFile } from "@/api/transport";
import type { PermissionApi } from "@/permissions/usePermission";
import { showToast } from "@/ui/toast";

/** Константа модуля, а не объект в компоненте: usePermission зависит от ссылки на api. */
export const cameraPermission: PermissionApi = {
  get: ImagePicker.getCameraPermissionsAsync,
  request: ImagePicker.requestCameraPermissionsAsync,
};

export function useDocuments() {
  return useQuery({ queryKey: queryKeys.documents, queryFn: documentsApi.list });
}

export function useUploadDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: documentsApi.upload,
    onSuccess: () => {
      showToast("Документ отправлен");
      return queryClient.invalidateQueries({ queryKey: queryKeys.documents });
    },
    onError: (error) => showToast(`Не удалось отправить. ${errorMessage(error)}`, "danger"),
  });
}

/**
 * Снять документ системной камерой. allowsEditing даёт обрезку кадра по краям листа.
 * null — пользователь передумал (нажал «Назад» в камере).
 */
export async function takeDocumentPhoto(): Promise<UploadFile | null> {
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7, allowsEditing: true });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    name: asset.fileName ?? `scan-${Date.now()}.jpg`,
    type: asset.mimeType ?? "image/jpeg",
  };
}
