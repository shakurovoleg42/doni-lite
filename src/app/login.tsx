import { useMutation } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams, type Href } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { z } from "zod";

import { authApi } from "@/api/endpoints";
import { errorMessage } from "@/api/errors";
import { useAuth } from "@/auth/store";
import { Body, Button, Caption } from "@/ui/components";
import { radius, spacing, useTheme } from "@/ui/theme";

const EmailSchema = z.email();

/** Пускаем только на карточку запроса — чтобы через ?redirect= нельзя было увести куда угодно. */
function safeRedirect(value: string | undefined): Href | null {
  // Строка уже проверена регуляркой, поэтому приведение к Href безопасно.
  return value && /^\/request\/[\w-]+$/.test(value) ? (value as Href) : null;
}

export default function LoginScreen() {
  const theme = useTheme();
  const status = useAuth((state) => state.status);
  const signIn = useAuth((state) => state.signIn);
  const params = useLocalSearchParams<{ redirect?: string }>();
  const redirect = safeRedirect(params.redirect);

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const codeInput = useRef<ComponentRef<typeof TextInput>>(null);

  const emailValid = EmailSchema.safeParse(email.trim()).success;

  // Шаг 1: POST /auth/request-code
  const requestCode = useMutation({
    mutationFn: () => authApi.requestCode(email.trim()),
    onSuccess: () => {
      setStep("code");
      setTimeout(() => codeInput.current?.focus(), 100);
    },
  });

  // Шаг 2: POST /auth/verify → токены в SecureStore
  const verify = useMutation({ mutationFn: () => signIn(email, code) });

  if (status === "loading") return null;
  if (status === "signedIn") return <Redirect href={redirect ?? "/"} />;

  const error = step === "email" ? requestCode.error : verify.error;
  const busy = requestCode.isPending || verify.isPending;
  const inputStyle = [
    styles.input,
    {
      color: theme.text,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
  ];

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior="height">
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.hero}>
            <Body style={styles.logo}>Doni</Body>
            <Caption style={styles.center}>
              Личный ассистент: разбирает почту и календарь и предлагает
              действия
            </Caption>
          </View>

          {redirect ? (
            <Caption style={styles.center}>
              Войдите, чтобы открыть запрос
            </Caption>
          ) : null}

          <TextInput
            testID="email-input"
            style={inputStyle}
            placeholder="Email"
            placeholderTextColor={theme.textSecondary}
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (step === "code") setStep("email"); // сменили email — код нужно запросить заново
            }}
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!busy}
          />

          {step === "email" ? (
            <Button
              testID="request-code-button"
              title="Получить код"
              onPress={() => requestCode.mutate()}
              disabled={!emailValid}
              loading={requestCode.isPending}
            />
          ) : (
            <>
              <Caption>
                Код отправлен на {email.trim()}. В демо-версии код всегда 1234.
              </Caption>
              <TextInput
                testID="code-input"
                ref={codeInput}
                style={[inputStyle, styles.code]}
                placeholder="Код из письма"
                placeholderTextColor={theme.textSecondary}
                value={code}
                onChangeText={(value) =>
                  setCode(value.replace(/\D/g, "").slice(0, 4))
                }
                keyboardType="number-pad"
                autoComplete="one-time-code"
                maxLength={4}
                editable={!verify.isPending}
              />
              <Button
                testID="sign-in-button"
                title="Войти"
                onPress={() => verify.mutate()}
                disabled={code.length !== 4}
                loading={verify.isPending}
              />
            </>
          )}

          {error ? (
            <Caption style={[styles.center, { color: theme.danger }]}>
              {errorMessage(error)}
            </Caption>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  hero: { alignItems: "center", gap: spacing.sm, marginBottom: spacing.xl },
  logo: { fontSize: 40, fontWeight: "800" },
  center: { textAlign: "center" },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    fontSize: 17,
  },
  code: { letterSpacing: 8, textAlign: "center", fontSize: 22 },
});
