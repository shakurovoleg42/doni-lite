import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { errorMessage } from "@/api/errors";
import type { DoniDocument } from "@/api/schemas";
import type { UploadFile } from "@/api/transport";
import { cameraPermission, takeDocumentPhoto, useDocuments, useUploadDocument } from "@/features/documents/hooks";
import { PermissionNotice } from "@/permissions/PermissionNotice";
import { usePermission } from "@/permissions/usePermission";
import { Body, Button, Caption, Card, EmptyView, ErrorView, LoadingView, ScreenHeader } from "@/ui/components";
import { radius, spacing, useTheme } from "@/ui/theme";

const keyExtractor = (item: DoniDocument) => item.id;

/** Экран «Документы»: снять → посмотреть превью → отправить; ниже список отправленных. */
export default function DocumentsScreen() {
  const theme = useTheme();
  const documents = useDocuments();

  let list: ReactNode;
  if (documents.isPending) list = <LoadingView label="Загружаем документы…" />;
  else if (documents.isError && !documents.data)
    list = (
      <ErrorView
        message={errorMessage(documents.error)}
        onRetry={() => void documents.refetch()}
        retrying={documents.isRefetching}
      />
    );
  else
    list = (
      <FlatList
        data={documents.data}
        keyExtractor={keyExtractor}
        renderItem={({ item }) => <DocumentRow document={item} />}
        ListHeaderComponent={<ScanCard />}
        ListEmptyComponent={<EmptyView title="Пока нет документов" description="Сфотографируйте первый документ." />}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={documents.isRefetching}
            onRefresh={() => void documents.refetch()}
            colors={[theme.primary]}
            progressBackgroundColor={theme.surface}
          />
        }
      />
    );

  return (
    <SafeAreaView edges={["top"]} style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Документы" subtitle="Сканы, отправленные Doni" />
      <View style={styles.flex}>{list}</View>
    </SafeAreaView>
  );
}

/** Верхняя карточка: разрешение → кнопка камеры → превью и отправка. */
function ScanCard() {
  const camera = usePermission(cameraPermission);
  const upload = useUploadDocument();
  const [draft, setDraft] = useState<UploadFile | null>(null);

  const shoot = async () => {
    const photo = await takeDocumentPhoto();
    if (photo) setDraft(photo);
  };

  const send = (file: UploadFile) => upload.mutate(file, { onSuccess: () => setDraft(null) });

  if (camera.state !== "granted") {
    return (
      <PermissionNotice
        state={camera.state}
        subject="камере"
        reason="Камера нужна, чтобы сфотографировать документ и отправить его Doni."
        onRequest={() => void camera.request()}
      />
    );
  }

  if (!draft) {
    return <Button title="Сфотографировать документ" onPress={() => void shoot()} testID="take-photo" />;
  }

  return (
    <Card>
      <Body>Превью</Body>
      <Image source={{ uri: draft.uri }} style={styles.preview} contentFit="contain" />
      <Button title="Отправить" onPress={() => send(draft)} loading={upload.isPending} testID="send-document" />
      <View style={styles.row}>
        <Button
          title="Переснять"
          variant="secondary"
          onPress={() => void shoot()}
          disabled={upload.isPending}
          style={styles.flex}
        />
        <Button
          title="Отмена"
          variant="secondary"
          onPress={() => setDraft(null)}
          disabled={upload.isPending}
          style={styles.flex}
        />
      </View>
    </Card>
  );
}

function DocumentRow({ document }: { document: DoniDocument }) {
  const theme = useTheme();
  return (
    <Card style={styles.docRow}>
      <Image source={{ uri: document.uri }} style={[styles.thumb, { backgroundColor: theme.border }]} />
      <View style={styles.flex}>
        <Body>Скан документа</Body>
        <Caption>{new Date(document.createdAt).toLocaleString("ru-RU")}</Caption>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  row: { flexDirection: "row", gap: spacing.sm },
  preview: { width: "100%", aspectRatio: 3 / 4, borderRadius: radius.md },
  docRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  thumb: { width: 56, height: 72, borderRadius: radius.sm },
});
