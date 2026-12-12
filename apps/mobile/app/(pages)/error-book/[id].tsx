import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import type { ErrorBook } from "@paper-free/shared";
import { attemptApi, errorBookApi } from "@/lib/api";
import { notify } from "@/lib/alert";

type ErrorBookItem = NonNullable<ErrorBook["items"]>[number];

export default function ErrorBookDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();

  const bookQuery = useQuery({
    queryKey: ["error-book", id],
    queryFn: () => errorBookApi.get(id!),
    enabled: Boolean(id),
  });
  const book = bookQuery.data;

  const grouped = useMemo(() => {
    const map = new Map<string, { paperId: string; title: string; subject: string; questions: ErrorBookItem[] }>();
    for (const item of book?.items ?? []) {
      const key = item.question.paperId;
      const entry = map.get(key) ?? {
        paperId: key,
        title: item.question.paperTitleEn,
        subject: "",
        questions: [],
      };
      entry.questions!.push(item);
      map.set(key, entry);
    }
    return [...map.values()];
  }, [book?.items]);

  const removeQuestion = useMutation({
    mutationFn: (questionId: string) => errorBookApi.removeQuestion(id!, questionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["error-book", id] });
      void queryClient.invalidateQueries({ queryKey: ["error-books"] });
    },
  });

  const startPractice = useMutation({
    mutationFn: ({ paperId, questionIds }: { paperId: string; questionIds: string[] }) =>
      attemptApi.create({ paperId, mode: "RANGE", questionIds, timerEnabled: false }),
    onSuccess: (attempt) => router.push({ pathname: "/quiz/Question/[id]", params: { id: attempt.id } }),
    onError: (error) => notify("Could not start", error.message),
  });

  if (bookQuery.isLoading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#0f172a" />
      </SafeAreaView>
    );
  }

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
          <Text className="text-2xl font-bold text-slate-900">{book?.name ?? t("errorBooks.title")}</Text>
          <Text className="mt-0.5 text-sm text-slate-500">
            {t("errorBooks.items", { count: book?.itemCount ?? 0 })}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        {!book?.items?.length ? (
          <View className="rounded-2xl border border-slate-200 bg-white p-8">
            <Text className="text-center text-base font-semibold text-slate-800">{t("errorBooks.empty")}</Text>
            <Text className="mt-2 text-center text-sm text-slate-500">{t("errorBooks.emptyDesc")}</Text>
          </View>
        ) : (
          <View className="gap-5">
            {grouped.map((group) => (
              <View key={group.paperId} className="rounded-2xl border border-slate-200 bg-white p-5">
                <View className="flex-row items-center justify-between">
                  <Text className="flex-1 text-base font-semibold text-slate-900">{group.title}</Text>
                  <Pressable
                    className="rounded-xl bg-slate-900 px-3 py-2"
                    onPress={() =>
                      startPractice.mutate({
                        paperId: group.paperId,
                        questionIds: group.questions!.map((item) => item.questionId),
                      })
                    }
                    disabled={startPractice.isPending}
                  >
                    <Text className="text-xs font-semibold text-white">{t("errorBooks.start")}</Text>
                  </Pressable>
                </View>
                <View className="mt-4 gap-3">
                  {group.questions!.map((item, index) => (
                    <View key={item.id} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                      <View className="flex-row items-start justify-between">
                        <Text className="flex-1 text-sm font-medium text-slate-800">
                          {index + 1}. {item.question.prompt}
                        </Text>
                        <Pressable
                          className="ml-3 rounded-lg p-1"
                          onPress={() => removeQuestion.mutate(item.questionId)}
                        >
                          <Ionicons name="trash-outline" size={18} color="#94a3b8" />
                        </Pressable>
                      </View>
                      <View className="mt-2 flex-row gap-2">
                        <View className="badge bg-white">
                          <Text className="text-xs font-semibold text-slate-500">
                            {item.question.type === "MC" ? "MC" : "Long answer"}
                          </Text>
                        </View>
                        <View className="badge bg-white">
                          <Text className="text-xs font-semibold text-slate-500">
                            {item.question.marks} {t("common.marks")}
                          </Text>
                        </View>
                        {item.source === "AUTO" ? (
                          <View className="badge bg-rose-50">
                            <Text className="text-xs font-semibold text-rose-600">Auto</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
