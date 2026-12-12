import { useState } from "react";
import { Redirect, router, Link } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth.store";
import { ApiError } from "@/lib/api";

export default function Login() {
  const { t } = useTranslation();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const continueAsGuest = useAuthStore((state) => state.continueAsGuest);
  const language = useAuthStore((state) => state.language);
  const setLanguage = useAuthStore((state) => state.setLanguage);

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [classCode, setClassCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === "authenticated") return <Redirect href="/" />;

  const submit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    if (mode === "signup") {
      if (!name.trim()) {
        setError("Please enter your name.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }
    setBusy(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({
          email: email.trim(),
          password,
          name: name.trim(),
          classCode: classCode.trim() || undefined,
        });
      }
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const guest = async () => {
    setError(null);
    setBusy(true);
    try {
      await continueAsGuest();
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start guest mode.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-white">
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View className="flex-1 px-6 pb-10 pt-8">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center">
              <View className="mr-3 h-11 w-11 items-center justify-center rounded-2xl bg-slate-900">
                <Text className="text-xl font-bold text-white">P</Text>
              </View>
              <View>
                <Text className="text-xl font-bold text-slate-900">Paper-Free</Text>
                <Text className="text-xs text-slate-500">{t("auth.tagline")}</Text>
              </View>
            </View>
            <View className="flex-row rounded-xl bg-slate-100 p-1">
              <Pressable
                className={`rounded-lg px-3 py-1 ${language === "EN" ? "bg-white shadow-sm" : ""}`}
                onPress={() => setLanguage("EN")}
              >
                <Text className={`text-xs font-semibold ${language === "EN" ? "text-slate-900" : "text-slate-500"}`}>EN</Text>
              </Pressable>
              <Pressable
                className={`rounded-lg px-3 py-1 ${language === "ZH_HK" ? "bg-white shadow-sm" : ""}`}
                onPress={() => setLanguage("ZH_HK")}
              >
                <Text className={`text-xs font-semibold ${language === "ZH_HK" ? "text-slate-900" : "text-slate-500"}`}>中</Text>
              </Pressable>
            </View>
          </View>

          <View className="mt-10">
            <Text className="text-3xl font-bold text-slate-900">
              {mode === "login" ? t("auth.login") : t("auth.signup")}
            </Text>
            <Text className="mt-2 text-sm text-slate-500">
              {mode === "login"
                ? "Use your school account to continue."
                : "Create an account to keep your progress."}
            </Text>
          </View>

          {error ? (
            <View className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
              <Text className="text-sm text-red-700">{error}</Text>
            </View>
          ) : null}

          <View className="mt-6 space-y-4">
            {mode === "signup" && (
              <View>
                <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.name")}</Text>
                <TextInput
                  className="input"
                  value={name}
                  onChangeText={setName}
                  placeholder="Alex Wong"
                  autoCapitalize="words"
                />
              </View>
            )}
            <View>
              <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.email")}</Text>
              <TextInput
                className="input"
                value={email}
                onChangeText={setEmail}
                placeholder="student@school.edu"
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
              />
            </View>
            <View>
              <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.password")}</Text>
              <TextInput
                className="input"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                secureTextEntry
              />
            </View>
            {mode === "signup" && (
              <>
                <View>
                  <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.confirmPassword")}</Text>
                  <TextInput
                    className="input"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="••••••••"
                    secureTextEntry
                  />
                </View>
                <View>
                  <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.classCode")}</Text>
                  <TextInput
                    className="input"
                    value={classCode}
                    onChangeText={setClassCode}
                    placeholder="DSE2026"
                    autoCapitalize="characters"
                  />
                </View>
              </>
            )}

            <Pressable className="btn-primary mt-2" onPress={submit} disabled={busy}>
              {busy ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className="btn-primary-text">{mode === "login" ? t("auth.login") : t("auth.signup")}</Text>
              )}
            </Pressable>

            <Pressable className="btn-secondary" onPress={guest} disabled={busy}>
              <Text className="btn-secondary-text">{t("auth.guest")}</Text>
            </Pressable>

            {mode === "login" ? (
              <View className="flex-row items-center justify-center">
                <Text className="text-sm text-slate-500">{t("auth.noAccount")} </Text>
                <Pressable onPress={() => setMode("signup")}>
                  <Text className="text-sm font-semibold text-blue-600">{t("auth.signup")}</Text>
                </Pressable>
              </View>
            ) : (
              <View className="flex-row items-center justify-center">
                <Text className="text-sm text-slate-500">{t("auth.haveAccount")} </Text>
                <Pressable onPress={() => setMode("login")}>
                  <Text className="text-sm font-semibold text-blue-600">{t("auth.login")}</Text>
                </Pressable>
              </View>
            )}

            {status === "guest" && (
              <Link href="/(login)/upgrade" className="text-center text-sm font-semibold text-blue-600">
                {t("settings.upgrade")}
              </Link>
            )}

            <Text className="mt-2 text-center text-xs text-slate-400">{t("auth.forgot")}</Text>
          </View>

          {__DEV__ && (
            <View className="mt-10 rounded-2xl bg-slate-50 p-4">
              <Text className="text-xs font-semibold text-slate-700">Demo accounts</Text>
              <Text className="mt-2 text-xs text-slate-500">Student: student@paperfree.local / Student123!</Text>
              <Text className="text-xs text-slate-500">Teacher: teacher@paperfree.local / Teacher123!</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
