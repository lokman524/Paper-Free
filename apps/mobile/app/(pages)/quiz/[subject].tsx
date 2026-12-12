import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { attemptApi, contentApi } from "@/lib/api";

type Mode = "FULL" | "RANGE" | "RANDOM";

export default function QuizSetup() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{
    paperId: string;
    subject?: string;
    questionCount?: string;
    durationMinutes?: string;
    markingMode?: string;
    call?: string;
  }>();

  const paperId = params.paperId;
  const paperQuery = useQuery({
    queryKey: ["paper", paperId],
    queryFn: () => contentApi.paper(paperId!),
    enabled: Boolean(paperId),
  });
  const paper = paperQuery.data;

  const [mode, setMode] = useState<Mode>("FULL");
  const [start, setStart] = useState("1");
  const [count, setCount] = useState(params.questionCount ?? "1");
  const [timer, setTimer] = useState(true);

  const totalQuestions = paper?.questions.length ?? Number(params.questionCount ?? 0);
  const duration = paper?.durationMinutes ?? Number(params.durationMinutes ?? 60);

  const selectedIds = useMemo(() => {
    if (!paper) return undefined;
    if (mode === "RANGE") {
      const startIndex = Math.max(0, Math.min(totalQuestions - 1, Number(start) - 1 || 0));
      const amount = Math.max(1, Math.min(Number(count) || 1, totalQuestions - startIndex));
      return paper.questions.slice(startIndex, startIndex + amount).map((question) => question.id);
    }
    return undefined;
  }, [paper, mode, start, count, totalQuestions]);

  const createAttempt = useMutation({
    mutationFn: () =>
      attemptApi.create({
        paperId: paperId!,
        mode,
        questionIds: mode === "RANGE" ? selectedIds : undefined,
        count: mode === "RANDOM" ? Number(count) || 1 : undefined,
        timerEnabled: timer && duration > 0,
      }),
    onSuccess: (attempt) => {
      router.replace({ pathname: "/quiz/Question/[id]", params: { id: attempt.id } });
    },
  });

  if (paperQuery.isLoading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#0f172a" />
      </SafeAreaView>
    );
  }

  if (!paper) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-center text-slate-500">This paper could not be loaded.</Text>
        <Pressable className="btn-secondary mt-4" onPress={() => router.back()}>
          <Text className="btn-secondary-text">{t("common.back")}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const modes: Array<{ id: Mode; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
    { id: "FULL", label: t("papers.full"), icon: "documents-outline" },
    { id: "RANGE", label: t("papers.range"), icon: "list-outline" },
    { id: "RANDOM", label: t("papers.random"), icon: "shuffle-outline" },
  ];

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
          <Text className="text-2xl font-bold text-slate-900">{paper.titleEn}</Text>
          <Text className="mt-0.5 text-sm text-slate-500">{t("papers.setupDesc")}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <View className="mb-4 rounded-2xl bg-slate-900 p-5">
          <Text className="text-sm font-medium text-slate-400">{paper.subject?.nameEn}</Text>
          <Text className="mt-1 text-2xl font-bold text-white">{t("papers.questionCount", { count: totalQuestions })}</Text>
          <Text className="mt-1 text-sm text-slate-400">
            {t("papers.duration", { minutes: duration })} · {paper.totalMarks ?? 0} marks
          </Text>
        </View>

        <Text className="mb-2 text-sm font-semibold text-slate-700">{t("papers.mode")}</Text>
        <View className="mb-5 flex-row gap-2">
          {modes.map((entry) => (
            <Pressable
              key={entry.id}
              className={`flex-1 items-center rounded-2xl border p-4 ${
                mode === entry.id ? "border-slate-900 bg-slate-900" : "border-slate-200 bg-white"
              }`}
              onPress={() => {
                setMode(entry.id);
                if (entry.id === "RANGE") setCount("1");
              }}
            >
              <Ionicons name={entry.icon} size={22} color={mode === entry.id ? "white" : "#475569"} />
              <Text className={`mt-2 text-center text-xs font-semibold ${mode === entry.id ? "text-white" : "text-slate-600"}`}>
                {entry.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {mode === "RANGE" && (
          <View className="mb-5 rounded-2xl border border-slate-200 bg-white p-5">
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-1 text-sm font-medium text-slate-700">{t("papers.startQuestion")}</Text>
                <TextInput
                  className="input"
                  keyboardType="number-pad"
                  value={start}
                  onChangeText={(value) => setStart(value.replace(/[^0-9]/g, ""))}
                />
              </View>
              <View className="flex-1">
                <Text className="mb-1 text-sm font-medium text-slate-700">{t("papers.numberOfQuestions")}</Text>
                <TextInput
                  className="input"
                  keyboardType="number-pad"
                  value={count}
                  onChangeText={(value) => setCount(value.replace(/[^0-9]/g, ""))}
                />
              </View>
            </View>
            <Text className="mt-2 text-xs text-slate-500">
              {selectedIds?.length ?? 0} {t("common.questions")}
            </Text>
          </View>
        )}

        {mode === "RANDOM" && (
          <View className="mb-5 rounded-2xl border border-slate-200 bg-white p-5">
            <Text className="mb-1 text-sm font-medium text-slate-700">{t("papers.numberOfQuestions")}</Text>
            <TextInput
              className="input"
              keyboardType="number-pad"
              value={count}
              onChangeText={(value) => setCount(value.replace(/[^0-9]/g, ""))}
            />
            <Text className="mt-2 text-xs text-slate-500">
              {Math.min(Number(count) || 1, totalQuestions)} {t("common.questions")}
            </Text>
          </View>
        )}

        <View className="mb-6 flex-row items-center justify-between rounded-2xl border border-slate-200 bg-white p-5">
          <View className="flex-1 pr-4">
            <Text className="text-base font-semibold text-slate-900">{t("papers.timer")}</Text>
            <Text className="mt-1 text-sm text-slate-500">{t("papers.timerDesc", { minutes: duration })}</Text>
          </View>
          <Switch value={timer} onValueChange={setTimer} />
        </View>

        {createAttempt.error ? (
          <View className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3">
            <Text className="text-sm text-red-700">{createAttempt.error.message}</Text>
          </View>
        ) : null}

        <Pressable
          className="btn-primary"
          disabled={createAttempt.isPending || (mode !== "FULL" && (selectedIds?.length ?? (Number(count) || 0)) < 1)}
          onPress={() => createAttempt.mutate()}
        >
          {createAttempt.isPending ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="btn-primary-text">{t("papers.startTest")}</Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
