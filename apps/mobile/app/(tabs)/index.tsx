import { useQuery } from "@tanstack/react-query";
import { Link, router } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth.store";
import { attemptApi, contentApi } from "@/lib/api";

export default function Home() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);

  const subjectsQuery = useQuery({ queryKey: ["subjects"], queryFn: contentApi.subjects });
  const statsQuery = useQuery({ queryKey: ["stats"], queryFn: attemptApi.stats });

  const stats = statsQuery.data;

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View className="topbar">
          <View>
            <Text className="big-title">{t("home.hello", { name: user?.name ?? "there" })}</Text>
            <Text className="small-title">{t("home.welcome")}</Text>
          </View>
          <Pressable
            className="h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white"
            onPress={() => router.push("/settings")}
          >
            <Ionicons name="settings-outline" size={20} color="#0f172a" />
          </Pressable>
        </View>

        <View className="page-content">
          {status === "guest" && (
            <View className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <Text className="text-sm font-medium text-amber-900">{t("home.guestBanner")}</Text>
              <Link href="/(login)/upgrade" className="mt-2 text-sm font-bold text-amber-900 underline">
                {t("home.createAccount")}
              </Link>
            </View>
          )}

          <View className="mb-4 flex-row gap-3">
            <View className="flex-1 rounded-2xl bg-slate-900 p-4">
              <Text className="text-xs font-medium text-slate-400">{t("records.accuracy")}</Text>
              <Text className="mt-1 text-3xl font-bold text-white">{stats?.accuracy ?? 0}%</Text>
              <Text className="mt-1 text-xs text-slate-400">
                {stats?.correctQuestions ?? 0} / {stats?.totalQuestions ?? 0} {t("common.questions")}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
              <Text className="text-xs font-medium text-slate-500">{t("records.totalAttempts")}</Text>
              <Text className="mt-1 text-3xl font-bold text-slate-900">{stats?.totalAttempts ?? 0}</Text>
              <Text className="mt-1 text-xs text-slate-400">{t("home.learningRecordsDesc")}</Text>
            </View>
          </View>

          <View className="mb-6 gap-3">
            <Pressable
              className="flex-row items-center rounded-2xl border border-slate-200 bg-white p-4"
              onPress={() => router.push("/subject_selection")}
            >
              <View className="mr-4 h-12 w-12 items-center justify-center rounded-2xl bg-blue-50">
                <Ionicons name="help-circle-outline" size={24} color="#1d4ed8" />
              </View>
              <View className="flex-1">
                <Text className="text-base font-semibold text-slate-900">{t("home.questionBank")}</Text>
                <Text className="mt-0.5 text-sm text-slate-500">{t("home.questionBankDesc")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
            </Pressable>

            <Pressable
              className="flex-row items-center rounded-2xl border border-slate-200 bg-white p-4"
              onPress={() => router.push("/(tabs)/saved")}
            >
              <View className="mr-4 h-12 w-12 items-center justify-center rounded-2xl bg-rose-50">
                <Ionicons name="bookmark-outline" size={24} color="#be123c" />
              </View>
              <View className="flex-1">
                <Text className="text-base font-semibold text-slate-900">{t("home.errorBooks")}</Text>
                <Text className="mt-0.5 text-sm text-slate-500">{t("home.errorBooksDesc")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
            </Pressable>

            <Pressable
              className="flex-row items-center rounded-2xl border border-slate-200 bg-white p-4"
              onPress={() => router.push("/(tabs)/records")}
            >
              <View className="mr-4 h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50">
                <Ionicons name="stats-chart-outline" size={24} color="#047857" />
              </View>
              <View className="flex-1">
                <Text className="text-base font-semibold text-slate-900">{t("home.learningRecords")}</Text>
                <Text className="mt-0.5 text-sm text-slate-500">{t("home.learningRecordsDesc")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
            </Pressable>
          </View>

          <View className="mb-2 flex-row items-center justify-between">
            <Text className="section-title">{t("subjects.title")}</Text>
            <Pressable onPress={() => router.push("/subject_selection")}>
              <Text className="text-sm font-semibold text-blue-600">{t("common.seeAll")}</Text>
            </Pressable>
          </View>

          {subjectsQuery.isLoading ? (
            <ActivityIndicator className="my-8" color="#0f172a" />
          ) : (
            <View className="gap-3">
              {subjectsQuery.data?.map((subject) => (
                <Pressable
                  key={subject.id}
                  className="flex-row items-center rounded-2xl border border-slate-200 bg-white p-4"
                  onPress={() => router.push({ pathname: "/subject_selection", params: { subjectId: subject.id } })}
                >
                  <View className="mr-4 h-10 w-10 items-center justify-center rounded-xl bg-slate-100">
                    <Text className="text-sm font-bold text-slate-700">{subject.code.slice(0, 3)}</Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-base font-semibold text-slate-900">{subject.nameEn}</Text>
                    <Text className="mt-0.5 text-sm text-slate-500">
                      {subject.nameZh} · {subject.paperCount ?? 0} {t("subjects.papers")}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
                </Pressable>
              ))}
              {!subjectsQuery.isLoading && !subjectsQuery.data?.length && (
                <Text className="muted">{t("subjects.noPapers")}</Text>
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
