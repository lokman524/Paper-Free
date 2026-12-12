import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { contentApi } from "@/lib/api";

export default function SubjectSelection() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ subjectId?: string }>();
  const subjectId = params.subjectId;

  const subjectsQuery = useQuery({ queryKey: ["subjects"], queryFn: contentApi.subjects });
  const papersQuery = useQuery({
    queryKey: ["papers", subjectId],
    queryFn: () => contentApi.papers(subjectId!),
    enabled: Boolean(subjectId),
  });

  const subject = papersQuery.data?.subject;
  const papers = papersQuery.data?.papers ?? [];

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
          <Text className="text-2xl font-bold text-slate-900">{subject ? subject.nameEn : t("subjects.title")}</Text>
          <Text className="mt-0.5 text-sm text-slate-500">
            {subject ? subject.nameZh : t("subjects.subtitle")}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        {subjectId ? (
          papersQuery.isLoading ? (
            <ActivityIndicator className="my-10" color="#0f172a" />
          ) : papers.length === 0 ? (
            <View className="rounded-2xl border border-slate-200 bg-white p-8">
              <Text className="text-center text-sm text-slate-500">{t("subjects.noPapers")}</Text>
            </View>
          ) : (
            <View className="gap-3">
              {papers.map((paper) => (
                <Pressable
                  key={paper.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5"
                  onPress={() =>
                    router.push({
                      pathname: "/quiz/[subject]",
                      params: {
                        subject: paper.titleEn,
                        paperId: paper.id,
                        questionCount: String(paper.questionCount),
                        durationMinutes: String(paper.durationMinutes),
                        markingMode: paper.markingMode,
                        language: paper.language,
                        call: "subject_selection",
                      },
                    })
                  }
                >
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 pr-3">
                      <Text className="text-base font-semibold text-slate-900">{paper.titleEn}</Text>
                      <Text className="mt-0.5 text-sm text-slate-500">{paper.titleZh}</Text>
                      <View className="mt-3 flex-row flex-wrap gap-2">
                        <View className="badge bg-slate-100">
                          <Text className="text-xs font-semibold text-slate-600">
                            {t("papers.questionCount", { count: paper.questionCount })}
                          </Text>
                        </View>
                        <View className="badge bg-slate-100">
                          <Text className="text-xs font-semibold text-slate-600">
                            {t("papers.duration", { minutes: paper.durationMinutes })}
                          </Text>
                        </View>
                        {paper.year ? (
                          <View className="badge bg-slate-100">
                            <Text className="text-xs font-semibold text-slate-600">{paper.year}</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
                  </View>
                </Pressable>
              ))}
            </View>
          )
        ) : subjectsQuery.isLoading ? (
          <ActivityIndicator className="my-10" color="#0f172a" />
        ) : (
          <View className="gap-3">
            {subjectsQuery.data?.map((entry) => (
              <Pressable
                key={entry.id}
                className="flex-row items-center rounded-2xl border border-slate-200 bg-white p-5"
                onPress={() => router.push({ pathname: "/subject_selection", params: { subjectId: entry.id } })}
              >
                <View className="mr-4 h-12 w-12 items-center justify-center rounded-2xl bg-slate-100">
                  <Text className="text-sm font-bold text-slate-700">{entry.code.slice(0, 3)}</Text>
                </View>
                <View className="flex-1">
                  <Text className="text-base font-semibold text-slate-900">{entry.nameEn}</Text>
                  <Text className="mt-0.5 text-sm text-slate-500">
                    {entry.nameZh} · {entry.paperCount ?? 0} {t("subjects.papers")}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
