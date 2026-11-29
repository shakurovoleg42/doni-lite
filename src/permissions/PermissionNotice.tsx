import { Linking } from "react-native";

import { Body, Button, Caption, Card } from "@/ui/components";

import type { PermissionState } from "./usePermission";

type Props = {
  state: PermissionState;
  /** «камере», «микрофону» — для текста «Нет доступа к …». */
  subject: string;
  /** Зачем нужен доступ — показываем ДО системного диалога (требование ТЗ). */
  reason: string;
  onRequest: () => void;
};

/**
 * Карточка вместо функции, пока нет доступа:
 * - askable → объясняем зачем и только по кнопке показываем системный диалог;
 * - blocked → объясняем, что делать, и ведём в настройки телефона.
 */
export function PermissionNotice({ state, subject, reason, onRequest }: Props) {
  if (state === "granted" || state === "checking") return null;

  if (state === "blocked") {
    return (
      <Card>
        <Body>Нет доступа к {subject}</Body>
        <Caption>{reason}</Caption>
        <Caption>Доступ запрещён в настройках телефона. Откройте настройки → Разрешения и включите его.</Caption>
        <Button title="Открыть настройки" onPress={() => void Linking.openSettings()} testID="open-settings" />
      </Card>
    );
  }

  return (
    <Card>
      <Body>Нужен доступ к {subject}</Body>
      <Caption>{reason}</Caption>
      <Button title="Разрешить доступ" onPress={onRequest} testID="request-permission" />
    </Card>
  );
}
