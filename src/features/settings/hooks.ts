import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { settingsApi } from "@/api/endpoints";
import { errorMessage } from "@/api/errors";
import { queryKeys } from "@/api/queryClient";
import type { Settings } from "@/api/schemas";
import { showToast } from "@/ui/toast";

export function useSettings() {
  return useQuery({ queryKey: queryKeys.settings, queryFn: settingsApi.get });
}

/** Переключатель двигается сразу (оптимистично), при ошибке возвращается назад. */
export function useUpdateSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: settingsApi.update,
    onMutate: async (next: Settings) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.settings });
      const previous = queryClient.getQueryData<Settings>(queryKeys.settings);
      queryClient.setQueryData(queryKeys.settings, next);
      return { previous };
    },
    onError: (error, _next, context) => {
      if (context?.previous) queryClient.setQueryData(queryKeys.settings, context.previous);
      showToast(`Настройка не сохранена. ${errorMessage(error)}`, "danger");
    },
    onSuccess: (saved) => queryClient.setQueryData(queryKeys.settings, saved),
  });
}
