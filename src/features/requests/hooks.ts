import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { requestsApi } from "@/api/endpoints";
import { queryKeys } from "@/api/queryClient";
import type { DoniRequest } from "@/api/schemas";

/** Список запросов. Кэш живёт в TanStack Query: при возврате из фона и появлении сети он обновится сам. */
export function useRequests() {
  return useQuery({
    queryKey: queryKeys.requests.list(),
    queryFn: requestsApi.list,
  });
}

/**
 * «Прислать тестовый запрос»: мок создаёт новый запрос, мы кладём его в начало списка
 * и всё равно перезапрашиваем список — сервер остаётся источником правды.
 * На шаге 12 сюда добавится локальное уведомление с кнопками.
 */
export function useCreateTestRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: requestsApi.createTest,
    onSuccess: (created) => {
      queryClient.setQueryData<DoniRequest[]>(queryKeys.requests.list(), (list) =>
        list ? [created, ...list.filter((item) => item.id !== created.id)] : [created],
      );
      queryClient.setQueryData(queryKeys.requests.detail(created.id), created);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.requests.all }),
  });
}
