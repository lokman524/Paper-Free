import { useState } from "react";
import { Link, router } from "expo-router";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth.store";
import { ApiError, api, uploadImageFromUri } from "@/lib/api";
import { pickImage } from "@/lib/imagePicker";

export default function Settings() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const language = useAuthStore((state) => state.language);
  const setLanguage = useAuthStore((state) => state.setLanguage);
  const logout = useAuthStore((state) => state.logout);
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const [uploading, setUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const changeAvatar = async () => {
    setAvatarError(null);
    try {
      const image = await pickImage({ allowsEditing: true, aspect: [1, 1] });
      if (!image) return;

      setUploading(true);
      const upload = await uploadImageFromUri(image.uri, image.mimeType, "avatars");
      await api("/me", { method: "PATCH", body: JSON.stringify({ avatarKey: upload.key }) });
      await refreshUser();
    } catch (error) {
      if (error instanceof ApiError && error.code === "STORAGE_NOT_CONFIGURED") {
        setAvatarError(
          "Profile photo uploads are not enabled yet. The server administrator needs to configure Cloudflare R2."
        );
      } else {
        setAvatarError(error instanceof Error ? error.message : "Could not change your profile photo.");
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <View className="flex-row items-center px-6 pt-4">
        <Pressable
          className="mr-3 h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white"
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={20} color="#0f172a" />
        </Pressable>
        <View className="flex-1">
          <Text className="text-2xl font-bold text-slate-900">{t("settings.title")}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <View className="rounded-2xl border border-slate-200 bg-white p-5">
          <Text className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("settings.account")}</Text>
          <View className="mt-4 flex-row items-center">
            <View className="h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-slate-900">
              {user?.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} className="h-16 w-16" />
              ) : (
                <Text className="text-2xl font-bold text-white">{user?.name?.slice(0, 1).toUpperCase() ?? "?"}</Text>
              )}
            </View>
            <View className="ml-4 flex-1">
              <Text className="text-lg font-semibold text-slate-900">{user?.name}</Text>
              <Text className="text-sm text-slate-500">{user?.email}</Text>
              <Pressable className="mt-2 flex-row items-center" onPress={changeAvatar} disabled={uploading}>
                {uploading ? (
                  <ActivityIndicator size="small" color="#475569" />
                ) : (
                  <>
                    <Ionicons name="camera-outline" size={16} color="#475569" />
                    <Text className="ml-1 text-sm font-semibold text-slate-600">{t("settings.changePhoto")}</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
          <View className="mt-3 flex-row gap-2">
            <View className="badge bg-slate-100">
              <Text className="text-xs font-semibold text-slate-600">{user?.role}</Text>
            </View>
            {user?.isGuest && (
              <View className="badge bg-amber-100">
                <Text className="text-xs font-semibold text-amber-700">Guest</Text>
              </View>
            )}
          </View>
          {avatarError ? (
            <View className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3">
              <Text className="text-sm text-red-700">{avatarError}</Text>
            </View>
          ) : null}
        </View>

        {user?.isGuest && (
          <Link href="/(login)/upgrade" asChild>
            <Pressable className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <View className="flex-row items-center">
                <Ionicons name="sparkles-outline" size={24} color="#b45309" />
                <View className="ml-3 flex-1">
                  <Text className="text-base font-semibold text-amber-900">{t("settings.upgrade")}</Text>
                  <Text className="mt-0.5 text-sm text-amber-700">{t("settings.upgradeDesc")}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#b45309" />
              </View>
            </Pressable>
          </Link>
        )}

        <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
          <Text className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("settings.language")}</Text>
          <View className="mt-3 flex-row gap-2">
            <Pressable
              className={`flex-1 rounded-xl border p-3 ${language === "EN" ? "border-slate-900 bg-slate-900" : "border-slate-200"}`}
              onPress={() => setLanguage("EN")}
            >
              <Text className={`text-center text-sm font-semibold ${language === "EN" ? "text-white" : "text-slate-700"}`}>
                {t("settings.english")}
              </Text>
            </Pressable>
            <Pressable
              className={`flex-1 rounded-xl border p-3 ${language === "ZH_HK" ? "border-slate-900 bg-slate-900" : "border-slate-200"}`}
              onPress={() => setLanguage("ZH_HK")}
            >
              <Text className={`text-center text-sm font-semibold ${language === "ZH_HK" ? "text-white" : "text-slate-700"}`}>
                {t("settings.chinese")}
              </Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-5"
          onPress={async () => {
            await logout();
            router.replace("/(login)/login");
          }}
        >
          <View className="flex-row items-center justify-center">
            <Ionicons name="log-out-outline" size={20} color="#b91c1c" />
            <Text className="ml-2 text-base font-semibold text-red-700">{t("settings.logout")}</Text>
          </View>
        </Pressable>

        <View className="mt-6 items-center">
          <Text className="text-xs text-slate-400">{t("settings.version")}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
