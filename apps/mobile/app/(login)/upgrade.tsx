import { useState } from "react";
import { Redirect, router } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth.store";
import { ApiError } from "@/lib/api";

export default function UpgradeGuest() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const upgradeGuest = useAuthStore((state) => state.upgradeGuest);

  const [name, setName] = useState(user?.name === "Guest" ? "" : user?.name ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [classCode, setClassCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user?.isGuest) return <Redirect href="/" />;

  const submit = async () => {
    setError(null);
    if (!name.trim() || !email.trim() || !password) {
      setError("Please fill in every field.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await upgradeGuest({
        name: name.trim(),
        email: email.trim(),
        password,
        classCode: classCode.trim() || undefined,
      });
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create your account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-white">
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View className="flex-1 px-6 pb-10 pt-8">
          <Text className="text-3xl font-bold text-slate-900">{t("settings.upgrade")}</Text>
          <Text className="mt-2 text-sm text-slate-500">{t("settings.upgradeDesc")}</Text>

          {error ? (
            <View className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
              <Text className="text-sm text-red-700">{error}</Text>
            </View>
          ) : null}

          <View className="mt-6 space-y-4">
            <View>
              <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.name")}</Text>
              <TextInput className="input" value={name} onChangeText={setName} placeholder="Alex Wong" />
            </View>
            <View>
              <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.email")}</Text>
              <TextInput
                className="input"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="student@school.edu"
              />
            </View>
            <View>
              <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.password")}</Text>
              <TextInput className="input" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••" />
            </View>
            <View>
              <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.confirmPassword")}</Text>
              <TextInput
                className="input"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                placeholder="••••••••"
              />
            </View>
            <View>
              <Text className="mb-1 text-sm font-medium text-slate-700">{t("auth.classCode")}</Text>
              <TextInput
                className="input"
                value={classCode}
                onChangeText={setClassCode}
                autoCapitalize="characters"
                placeholder="DSE2026"
              />
            </View>
            <Pressable className="btn-primary mt-2" onPress={submit} disabled={busy}>
              {busy ? <ActivityIndicator color="white" /> : <Text className="btn-primary-text">{t("settings.upgrade")}</Text>}
            </Pressable>
            <Pressable className="btn-secondary" onPress={() => router.back()}>
              <Text className="btn-secondary-text">{t("common.cancel")}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
