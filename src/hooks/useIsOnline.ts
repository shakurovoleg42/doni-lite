import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

/**
 * Есть ли сеть — берём из onlineManager TanStack Query (его кормит NetInfo в setupQueryLifecycle).
 * Один источник правды: и Query, и UI видят одно и то же состояние сети.
 */
export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
  );
}
