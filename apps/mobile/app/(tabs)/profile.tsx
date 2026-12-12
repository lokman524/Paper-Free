import { useQuery } from "@tanstack/react-query";
import { Link, router } from "expo-router";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth.store";
import { attemptApi } from "@/lib/api";

export default function Profile() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const statsQuery = useQuery({ queryKey: ["stats"], queryFn: attemptApi.stats });
  const stats = statsQuery.data;

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View className="topbar">
          <View>
            <Text className="big-title">{t("tabs.profile")}</Text>
            <Text className="small-title">{t("profile.subtitle")}</Text>
          </View>
          <Pressable
            className="h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white"
            onPress={() => router.push("/settings")}
          >
            <Ionicons name="settings-outline" size={20} color="#0f172a" />
          </Pressable>
        </View>

        <View className="page-content">
          <View className="items-center rounded-2xl border border-slate-200 bg-white p-6">
            <View className="h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-slate-900">
              {user?.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} className="h-20 w-20" />
              ) : (
                <Text className="text-2xl font-bold text-white">{user?.name?.slice(0, 1).toUpperCase() ?? "?"}</Text>
              )}
            </View>
            <Text className="mt-3 text-xl font-bold text-slate-900">{user?.name}</Text>
            <Text className="mt-1 text-sm text-slate-500">{user?.email}</Text>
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

          <View className="mt-4 flex-row gap-3">
            <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
              <Text className="text-xs text-slate-500">{t("records.totalAttempts")}</Text>
              <Text className="mt-1 text-2xl font-bold text-slate-900">{stats?.totalAttempts ?? 0}</Text>
            </View>
            <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
              <Text className="text-xs text-slate-500">{t("records.accuracy")}</Text>
              <Text className="mt-1 text-2xl font-bold text-slate-900">{stats?.accuracy ?? 0}%</Text>
            </View>
          </View>

          {statsQuery.isLoading && <ActivityIndicator className="mt-6" color="#0f172a" />}

          <Pressable
            className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"
            onPress={() => router.push("/settings")}
          >
            <View className="flex-row items-center">
              <Ionicons name="settings-outline" size={20} color="#475569" />
              <Text className="ml-3 flex-1 text-base font-medium text-slate-800">{t("home.settings")}</Text>
              <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
            </View>
          </Pressable>

          <Pressable
            className="mt-3 rounded-2xl border border-red-200 bg-red-50 p-5"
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
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
