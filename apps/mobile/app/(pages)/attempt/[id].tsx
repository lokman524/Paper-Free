import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import type { AttemptReviewQuestion } from "@paper-free/shared";
import { attemptApi, errorBookApi } from "@/lib/api";
import { notify } from "@/lib/alert";

function formatElapsed(start: string, end: string | null | undefined) {
  if (!end) return "—";
  const seconds = Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 1000));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return minutes > 0 ? `${minutes}m ${remainder}s` : `${remainder}s`;
}

function buildMarkSteps(marks: number) {
  const steps: number[] = [];
  const step = marks >= 4 ? 0.5 : 1;
  for (let value = 0; value <= marks + 1e-9; value += step) steps.push(Math.round(value * 2) / 2);
  if (steps[steps.length - 1] !== marks) steps.push(marks);
  return steps;
}

export default function AttemptReview() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [showBooks, setShowBooks] = useState(false);

  const reviewQuery = useQuery({
    queryKey: ["review", id],
    queryFn: () => attemptApi.review(id!),
    enabled: Boolean(id),
  });
  const attempt = reviewQuery.data;

  const selfMark = useMutation({
    mutationFn: ({ questionId, marks }: { questionId: string; marks: number }) =>
      attemptApi.selfMark(id!, questionId, marks),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["review", id] });
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
      void queryClient.invalidateQueries({ queryKey: ["attempt-history"] });
      void queryClient.invalidateQueries({ queryKey: ["error-books"] });
    },
    onError: (error) => notify("Could not save mark", error.message),
  });

  if (reviewQuery.isLoading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#0f172a" />
      </SafeAreaView>
    );
  }

  if (!attempt) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-center text-slate-500">This attempt could not be loaded.</Text>
        <Pressable className="btn-secondary mt-4" onPress={() => router.replace("/")}>
          <Text className="btn-secondary-text">{t("common.back")}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const percent = attempt.maxScore ? Math.round((attempt.score / attempt.maxScore) * 100) : 0;
  const pending = attempt.status === "AWAITING_SELF_MARK";

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <View className="flex-row items-center px-6 pt-4">
        <Pressable
          className="mr-3 h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white"
          onPress={() => router.replace("/")}
        >
          <Ionicons name="arrow-back" size={20} color="#0f172a" />
        </Pressable>
        <View className="flex-1">
          <Text className="text-2xl font-bold text-slate-900">{t("results.title")}</Text>
          <Text className="mt-0.5 text-sm text-slate-500">{attempt.paper?.titleEn}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <View className="rounded-2xl bg-slate-900 p-6">
          <Text className="text-sm font-medium text-slate-400">{t("results.score")}</Text>
          <Text className="mt-1 text-4xl font-bold text-white">{percent}%</Text>
          <Text className="mt-1 text-sm text-slate-400">
            {attempt.score} / {attempt.maxScore} marks
          </Text>
          <View className="mt-4 flex-row gap-4">
            <View>
              <Text className="text-xs text-slate-400">{t("results.completed")}</Text>
              <Text className="text-sm font-medium text-white">
                {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString() : "—"}
              </Text>
            </View>
            <View>
              <Text className="text-xs text-slate-400">{t("results.elapsed")}</Text>
              <Text className="text-sm font-medium text-white">{formatElapsed(attempt.startedAt, attempt.submittedAt)}</Text>
            </View>
          </View>
        </View>

        {pending ? (
          <View className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <Text className="text-sm font-semibold text-amber-900">{t("results.pending")}</Text>
          </View>
        ) : null}

        {attempt.status === "IN_PROGRESS" ? (
          <Pressable
            className="btn-primary mt-4"
            onPress={() => router.replace({ pathname: "/quiz/Question/[id]", params: { id: attempt.id } })}
          >
            <Text className="btn-primary-text">{t("quiz.continue")}</Text>
          </Pressable>
        ) : null}

        <View className="mt-6 gap-3">
          {attempt.questions.map((question, index) => (
            <ReviewCard
              key={question.id}
              question={question}
              index={index}
              pending={pending}
              onSelfMark={(marks) => selfMark.mutate({ questionId: question.questionId, marks })}
            />
          ))}
        </View>

        {attempt.status === "COMPLETED" ? (
          <Pressable className="btn-secondary mt-6" onPress={() => setShowBooks(true)}>
            <Text className="btn-secondary-text">{t("results.addAll")}</Text>
          </Pressable>
        ) : null}

        <Pressable className="btn-primary mt-3" onPress={() => router.replace("/")}>
          <Text className="btn-primary-text">{t("results.back")}</Text>
        </Pressable>
      </ScrollView>

      <AddAllModal
        visible={showBooks}
        questionIds={attempt.questions.map((question) => question.questionId)}
        onClose={() => setShowBooks(false)}
      />
    </SafeAreaView>
  );
}

function ReviewCard({
  question,
  index,
  pending,
  onSelfMark,
}: {
  question: AttemptReviewQuestion;
  index: number;
  pending: boolean;
  onSelfMark: (marks: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="rounded-2xl border border-slate-200 bg-white p-5">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t("common.question")} {index + 1}
        </Text>
        <View className="flex-row gap-2">
          <View className="badge bg-slate-100">
            <Text className="text-xs font-semibold text-slate-600">{question.marks} {t("common.marks")}</Text>
          </View>
          {question.awardedMarks !== null && question.awardedMarks !== undefined ? (
            <View className={`badge ${question.isCorrect ? "bg-emerald-100" : "bg-amber-100"}`}>
              <Text className={`text-xs font-semibold ${question.isCorrect ? "text-emerald-700" : "text-amber-700"}`}>
                {question.awardedMarks}/{question.marks}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <Text className="mt-3 text-base font-medium leading-6 text-slate-900">{question.prompt}</Text>
      {question.imageUrl ? (
        <Image
          source={{ uri: question.imageUrl }}
          className="mt-3 h-56 w-full rounded-xl bg-slate-50"
          resizeMode="contain"
        />
      ) : null}

      {question.type === "MC" ? (
        <View className="mt-4 gap-2">
          {question.options.map((option, optionIndex) => {
            const selected = question.selectedOptionId === option.id;
            const correct = question.correctOptionId === option.id;
            return (
              <View
                key={option.id}
                className={`flex-row items-center rounded-xl border p-3 ${
                  correct ? "border-emerald-300 bg-emerald-50" : selected ? "border-red-300 bg-red-50" : "border-slate-200"
                }`}
              >
                <Text className="flex-1 text-sm text-slate-700">
                  {String.fromCharCode(65 + optionIndex)}. {option.label}
                </Text>
                {correct && <Ionicons name="checkmark-circle" size={18} color="#047857" />}
                {selected && !correct && <Ionicons name="close-circle" size={18} color="#b91c1c" />}
              </View>
            );
          })}
        </View>
      ) : (
        <View className="mt-4 gap-3">
          <View className="rounded-xl bg-slate-50 p-3">
            <Text className="text-xs font-semibold uppercase text-slate-400">{t("quiz.yourAnswer")}</Text>
            <Text className="mt-1 text-sm text-slate-700">{question.answerText || "—"}</Text>
            {question.answerPhotoUrls?.length ? (
              <View className="mt-2 flex-row flex-wrap gap-2">
                {question.answerPhotoUrls.map((url) => (
                  <Image key={url} source={{ uri: url }} className="h-24 w-24 rounded-lg bg-slate-100" resizeMode="cover" />
                ))}
              </View>
            ) : null}
          </View>
          {question.modelAnswer ? (
            <View className="rounded-xl bg-emerald-50 p-3">
              <Text className="text-xs font-semibold uppercase text-emerald-600">{t("quiz.modelAnswer")}</Text>
              <Text className="mt-1 text-sm text-emerald-900">{question.modelAnswer}</Text>
            </View>
          ) : null}
          {question.markingScheme ? (
            <View className="rounded-xl bg-amber-50 p-3">
              <Text className="text-xs font-semibold uppercase text-amber-600">{t("quiz.markingScheme")}</Text>
              <Text className="mt-1 text-sm text-amber-900">{question.markingScheme}</Text>
            </View>
          ) : null}
          {question.answerImageUrl ? (
            <Image
              source={{ uri: question.answerImageUrl }}
              className="h-56 w-full rounded-xl bg-slate-50"
              resizeMode="contain"
            />
          ) : null}
          {question.schemeImageUrl ? (
            <Image
              source={{ uri: question.schemeImageUrl }}
              className="h-56 w-full rounded-xl bg-slate-50"
              resizeMode="contain"
            />
          ) : null}
          {pending && !question.selfMarked ? (
            <View className="rounded-xl border border-amber-200 p-3">
              <Text className="text-sm font-semibold text-amber-800">{t("quiz.selfMark")}</Text>
              <View className="mt-2 flex-row flex-wrap gap-2">
                {buildMarkSteps(question.marks).map((mark) => (
                  <Pressable
                    key={mark}
                    className="rounded-xl border border-slate-300 px-3 py-2"
                    onPress={() => onSelfMark(mark)}
                  >
                    <Text className="text-sm font-semibold text-slate-700">
                      {mark}/{question.marks}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

function AddAllModal({
  visible,
  questionIds,
  onClose,
}: {
  visible: boolean;
  questionIds: string[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const booksQuery = useQuery({ queryKey: ["error-books"], queryFn: errorBookApi.list, enabled: visible });
  const add = useMutation({
    mutationFn: (bookId: string) => errorBookApi.addQuestions(bookId, questionIds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["error-books"] });
      notify(t("quiz.saved"));
      onClose();
    },
    onError: (error) => notify("Could not save", error.message),
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-slate-900/40">
        <View className="rounded-t-3xl bg-white p-6">
          <Text className="text-lg font-bold text-slate-900">{t("quiz.chooseBook")}</Text>
          {booksQuery.isLoading ? (
            <ActivityIndicator className="my-6" color="#0f172a" />
          ) : (
            <View className="mt-4 gap-2">
              {booksQuery.data?.map((book) => (
                <Pressable
                  key={book.id}
                  className="flex-row items-center justify-between rounded-xl border border-slate-200 p-4"
                  onPress={() => add.mutate(book.id)}
                  disabled={add.isPending}
                >
                  <Text className="text-base font-medium text-slate-800">{book.name}</Text>
                  <Text className="text-xs text-slate-500">{book.itemCount}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Pressable className="btn-secondary mt-4" onPress={onClose}>
            <Text className="btn-secondary-text">{t("common.cancel")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
