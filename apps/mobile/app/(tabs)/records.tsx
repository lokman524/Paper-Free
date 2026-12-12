import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { attemptApi } from "@/lib/api";

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (minutes === 0) return `${remainder}s`;
  return `${minutes}m ${remainder}s`;
}

export default function Records() {
  const { t } = useTranslation();
  const statsQuery = useQuery({ queryKey: ["stats"], queryFn: attemptApi.stats });
  const historyQuery = useQuery({ queryKey: ["attempt-history"], queryFn: attemptApi.history });

  const stats = statsQuery.data;
  const history = historyQuery.data ?? [];

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View className="topbar">
          <View>
            <Text className="big-title">{t("records.title")}</Text>
            <Text className="small-title">{t("records.subtitle")}</Text>
          </View>
        </View>

        <View className="page-content">
          <View className="mb-4 flex-row gap-3">
            <View className="flex-1 rounded-2xl bg-slate-900 p-4">
              <Text className="text-xs font-medium text-slate-400">{t("records.accuracy")}</Text>
              <Text className="mt-1 text-3xl font-bold text-white">{stats?.accuracy ?? 0}%</Text>
            </View>
            <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
              <Text className="text-xs font-medium text-slate-500">{t("records.totalAttempts")}</Text>
              <Text className="mt-1 text-3xl font-bold text-slate-900">{stats?.totalAttempts ?? 0}</Text>
            </View>
            <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
              <Text className="text-xs font-medium text-slate-500">{t("records.answered")}</Text>
              <Text className="mt-1 text-3xl font-bold text-slate-900">{stats?.totalQuestions ?? 0}</Text>
            </View>
          </View>

          {stats?.bySubject?.length ? (
            <View className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
              <Text className="section-title mb-3">{t("records.bySubject")}</Text>
              <View className="gap-3">
                {stats.bySubject.map((subject) => (
                  <View key={subject.subjectId}>
                    <View className="mb-1 flex-row items-center justify-between">
                      <Text className="text-sm font-medium text-slate-700">{subject.nameEn}</Text>
                      <Text className="text-sm font-semibold text-slate-900">{subject.accuracy}%</Text>
                    </View>
                    <View className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <View className="h-2 rounded-full bg-slate-900" style={{ width: `${subject.accuracy}%` }} />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <Text className="section-title mb-3">{t("records.recent")}</Text>
          {statsQuery.isLoading || historyQuery.isLoading ? (
            <ActivityIndicator className="my-10" color="#0f172a" />
          ) : history.length === 0 ? (
            <View className="rounded-2xl border border-slate-200 bg-white p-8">
              <Text className="text-center text-sm text-slate-500">{t("records.noRecords")}</Text>
            </View>
          ) : (
            <View className="gap-3">
              {history.map((attempt) => {
                const percent = attempt.maxScore ? Math.round((attempt.score / attempt.maxScore) * 100) : 0;
                return (
                  <Pressable
                    key={attempt.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4"
                    onPress={() =>
                      router.push(
                        attempt.status === "IN_PROGRESS"
                          ? { pathname: "/quiz/Question/[id]", params: { id: attempt.id } }
                          : { pathname: "/attempt/[id]", params: { id: attempt.id } }
                      )
                    }
                  >
                    <View className="flex-row items-start justify-between">
                      <View className="flex-1 pr-3">
                        <Text className="text-base font-semibold text-slate-900">
                          {attempt.paper?.titleEn ?? "Paper"}
                        </Text>
                        <Text className="mt-0.5 text-sm text-slate-500">
                          {attempt.paper?.subject?.nameEn ?? ""} · {new Date(attempt.startedAt).toLocaleDateString()}
                        </Text>
                      </View>
                      <View className="items-end">
                        <Text className="text-lg font-bold text-slate-900">{percent}%</Text>
                        <Text className="text-xs text-slate-500">
                          {attempt.score} / {attempt.maxScore}
                        </Text>
                      </View>
                    </View>
                    <View className="mt-3 flex-row items-center justify-between">
                      <View className="flex-row items-center">
                        <Ionicons
                          name={attempt.status === "COMPLETED" ? "checkmark-circle" : "time"}
                          size={16}
                          color={attempt.status === "COMPLETED" ? "#047857" : "#b45309"}
                        />
                        <Text className="ml-1 text-xs text-slate-500">{attempt.status}</Text>
                      </View>
                      <Text className="text-xs font-semibold text-blue-600">
                        {attempt.status === "IN_PROGRESS" ? t("records.continue") : t("records.view")}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {stats?.totalTimeSeconds ? (
            <View className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
              <Text className="section-title">{t("records.time")}</Text>
              <Text className="mt-2 text-2xl font-bold text-slate-900">{formatDuration(stats.totalTimeSeconds)}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
