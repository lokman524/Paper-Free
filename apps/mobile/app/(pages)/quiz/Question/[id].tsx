import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import type { AttemptQuestionState } from "@paper-free/shared";
import { attemptApi, errorBookApi, uploadImageFromUri } from "@/lib/api";
import { pickImage } from "@/lib/imagePicker";
import { notify } from "@/lib/alert";
import QuestionNav from "./questionNav";

function formatRemaining(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export default function QuizQuestion() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();

  const attemptQuery = useQuery({
    queryKey: ["attempt", id],
    queryFn: () => attemptApi.get(id!),
    enabled: Boolean(id),
  });
  const attempt = attemptQuery.data;

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, string[]>>({});
  const [feedback, setFeedback] = useState<
    Record<string, { isCorrect: boolean; correctOptionId: string | null; correctOptionLabel: string | null }>
  >({});
  const [initialized, setInitialized] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [showBooks, setShowBooks] = useState(false);
  const [markingQuestion, setMarkingQuestion] = useState<AttemptQuestionState | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [answerKey, setAnswerKey] = useState<{
    marks: number;
    modelAnswer: string | null;
    markingScheme: string | null;
    answerImageUrl: string | null;
    schemeImageUrl: string | null;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    if (!attempt || initialized) return;
    const nextSelected: Record<string, string> = {};
    const nextText: Record<string, string> = {};
    const nextPhotos: Record<string, string[]> = {};
    const nextFeedback: Record<string, { isCorrect: boolean; correctOptionId: string | null; correctOptionLabel: string | null }> = {};
    for (const question of attempt.questions) {
      if (question.selectedOptionId) nextSelected[question.questionId] = question.selectedOptionId;
      if (question.answerText) nextText[question.questionId] = question.answerText;
      if (question.answerPhotoKeys?.length) nextPhotos[question.questionId] = question.answerPhotoKeys;
      if (attempt.mode !== "FULL" && question.type === "MC" && question.isCorrect !== null && question.isCorrect !== undefined) {
        nextFeedback[question.questionId] = {
          isCorrect: question.isCorrect,
          correctOptionId: null,
          correctOptionLabel: null,
        };
      }
    }
    setSelected(nextSelected);
    setTextAnswers(nextText);
    setPhotos(nextPhotos);
    setFeedback(nextFeedback);
    setInitialized(true);
  }, [attempt, initialized]);

  useEffect(() => {
    if (!attempt || !attempt.expiresAt) {
      setRemaining(null);
      return;
    }
    const update = () => setRemaining(new Date(attempt.expiresAt!).getTime() - Date.now());
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [attempt?.expiresAt]);

  const saveAllLongAnswers = async () => {
    if (!attempt) return;
    await Promise.all(
      attempt.questions
        .filter((question) => question.type === "LONG")
        .map((question) =>
          attemptApi.answer(id!, question.questionId, {
            answerText: textAnswers[question.questionId] ?? "",
            answerPhotoKeys: photos[question.questionId] ?? [],
          })
        )
    );
  };

  const submit = useMutation({
    mutationFn: async () => {
      await saveAllLongAnswers();
      return attemptApi.submit(id!);
    },
    onSuccess: (next) => {
      void queryClient.invalidateQueries({ queryKey: ["attempt", id] });
      void queryClient.invalidateQueries({ queryKey: ["attempt-history"] });
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
      void queryClient.invalidateQueries({ queryKey: ["error-books"] });
      router.replace({ pathname: "/attempt/[id]", params: { id: next.id } });
    },
    onError: (error) => {
      submittedRef.current = false;
      notify("Could not submit", error.message);
    },
  });

  useEffect(() => {
    if (!attempt) return;
    if (attempt.status !== "IN_PROGRESS") {
      router.replace({ pathname: "/attempt/[id]", params: { id: attempt.id } });
      return;
    }
    if (remaining !== null && remaining <= 0 && !submittedRef.current && !submit.isPending) {
      submittedRef.current = true;
      submit.mutate();
    }
  }, [remaining, attempt?.status]);

  const current = attempt?.questions[index];
  const answeredCount = useMemo(
    () =>
      attempt?.questions.filter((question) =>
        question.type === "MC"
          ? Boolean(selected[question.questionId])
          : Boolean(textAnswers[question.questionId]?.trim() || photos[question.questionId]?.length)
      ).length ?? 0,
    [attempt?.questions, selected, textAnswers, photos]
  );

  const saveLong = async (question: AttemptQuestionState) => {
    await attemptApi.answer(id!, question.questionId, {
      answerText: textAnswers[question.questionId] ?? "",
      answerPhotoKeys: photos[question.questionId] ?? [],
    });
    void queryClient.invalidateQueries({ queryKey: ["attempt", id] });
  };

  const chooseOption = async (question: AttemptQuestionState, optionId: string) => {
    setSelected((previous) => ({ ...previous, [question.questionId]: optionId }));
    try {
      const response = await attemptApi.answer(id!, question.questionId, { selectedOptionId: optionId });
      if (response.feedback) {
        setFeedback((previous) => ({ ...previous, [question.questionId]: response.feedback! }));
      }
      void queryClient.invalidateQueries({ queryKey: ["attempt", id] });
    } catch (error) {
      notify("Could not save answer", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const addPhoto = async (question: AttemptQuestionState) => {
    try {
      const image = await pickImage();
      if (!image) return;

      setUploading(true);
      const upload = await uploadImageFromUri(image.uri, image.mimeType, "student-answers");
      const next = [...(photos[question.questionId] ?? []), upload.key];
      setPhotos((previous) => ({ ...previous, [question.questionId]: next }));
      await attemptApi.answer(id!, question.questionId, {
        answerText: textAnswers[question.questionId] ?? "",
        answerPhotoKeys: next,
      });
      void queryClient.invalidateQueries({ queryKey: ["attempt", id] });
    } catch (error) {
      notify("Upload failed", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const openMarking = async (question: AttemptQuestionState) => {
    try {
      const key = await attemptApi.answerKey(id!, question.questionId);
      setAnswerKey(key);
      setMarkingQuestion(question);
    } catch (error) {
      notify("Could not open marking scheme", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const selfMark = async (marks: number) => {
    if (!markingQuestion) return;
    try {
      await attemptApi.selfMark(id!, markingQuestion.questionId, marks);
      setMarkingQuestion(null);
      setAnswerKey(null);
      void queryClient.invalidateQueries({ queryKey: ["attempt", id] });
    } catch (error) {
      notify("Could not save mark", error instanceof Error ? error.message : "Please try again.");
    }
  };

  if (attemptQuery.isLoading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#0f172a" />
      </SafeAreaView>
    );
  }

  if (!attempt || !current) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-center text-slate-500">This attempt could not be loaded.</Text>
        <Pressable className="btn-secondary mt-4" onPress={() => router.replace("/")}>
          <Text className="btn-secondary-text">{t("common.back")}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const currentFeedback = feedback[current.questionId];
  const isLast = index === attempt.questions.length - 1;
  const selfMarked = current.selfMarked;
  const immediate = attempt.paper?.markingMode === "IMMEDIATE";

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <View className="flex-row items-center justify-between px-5 pt-2">
        <Pressable
          className="h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white"
          onPress={() => setShowLeaveConfirm(true)}
        >
          <Ionicons name="close" size={20} color="#0f172a" />
        </Pressable>
        <View className="flex-1 px-3">
          <Text className="text-center text-sm font-semibold text-slate-900" numberOfLines={1}>
            {attempt.paper?.titleEn}
          </Text>
          <Text className="text-center text-xs text-slate-500">
            {answeredCount} / {attempt.questions.length}
          </Text>
        </View>
        {remaining !== null ? (
          <View className={`rounded-xl px-3 py-2 ${remaining < 300_000 ? "bg-red-50" : "bg-white border border-slate-200"}`}>
            <Text className={`text-sm font-bold ${remaining < 300_000 ? "text-red-600" : "text-slate-800"}`}>
              {formatRemaining(remaining)}
            </Text>
          </View>
        ) : (
          <View className="w-10" />
        )}
      </View>

      <QuestionNav questions={attempt.questions} currentIndex={index} onSelect={setIndex} />

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <View className="mb-3 flex-row items-center justify-between">
          <Text className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t("common.question")} {index + 1} {t("common.of")} {attempt.questions.length}
          </Text>
          <View className="flex-row items-center gap-2">
            <View className="badge bg-slate-100">
              <Text className="text-xs font-semibold text-slate-600">
                {current.marks} {t("common.marks")}
              </Text>
            </View>
            {selfMarked ? (
              <View className="badge bg-emerald-100">
                <Text className="text-xs font-semibold text-emerald-700">
                  {current.awardedMarks ?? 0}/{current.marks}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-5">
          <Text className="text-lg font-medium leading-7 text-slate-900">{current.prompt}</Text>
          {current.imageUrl ? (
            <Image
              source={{ uri: current.imageUrl }}
              className="mt-4 h-64 w-full rounded-xl bg-slate-50"
              resizeMode="contain"
            />
          ) : null}

          {current.type === "MC" ? (
            <View className="mt-5 gap-2">
              {current.options.map((option, optionIndex) => {
                const isSelected = selected[current.questionId] === option.id;
                const isCorrectOption = currentFeedback?.correctOptionId === option.id;
                const isWrongSelection = currentFeedback && isSelected && !currentFeedback.isCorrect;
                return (
                  <Pressable
                    key={option.id}
                    className={`flex-row items-center rounded-xl border p-4 ${
                      isCorrectOption
                        ? "border-emerald-300 bg-emerald-50"
                        : isWrongSelection
                          ? "border-red-300 bg-red-50"
                          : isSelected
                            ? "border-slate-900 bg-slate-50"
                            : "border-slate-200 bg-white"
                    }`}
                    onPress={() => void chooseOption(current, option.id)}
                  >
                    <View
                      className={`mr-3 h-5 w-5 items-center justify-center rounded-full border-2 ${
                        isSelected ? "border-slate-900 bg-slate-900" : "border-slate-300"
                      }`}
                    >
                      {isSelected && <View className="h-2 w-2 rounded-full bg-white" />}
                    </View>
                    <Text className="flex-1 text-base text-slate-800">
                      {String.fromCharCode(65 + optionIndex)}. {option.label}
                    </Text>
                    {isCorrectOption && <Ionicons name="checkmark-circle" size={20} color="#047857" />}
                  </Pressable>
                );
              })}
              {currentFeedback ? (
                <View
                  className={`mt-2 flex-row items-center rounded-xl p-3 ${
                    currentFeedback.isCorrect ? "bg-emerald-50" : "bg-red-50"
                  }`}
                >
                  <Ionicons
                    name={currentFeedback.isCorrect ? "checkmark-circle" : "close-circle"}
                    size={18}
                    color={currentFeedback.isCorrect ? "#047857" : "#b91c1c"}
                  />
                  <Text className={`ml-2 text-sm font-semibold ${currentFeedback.isCorrect ? "text-emerald-700" : "text-red-700"}`}>
                    {currentFeedback.isCorrect ? t("quiz.correct") : t("quiz.wrong")}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View className="mt-5">
              <TextInput
                className="input min-h-40"
                multiline
                textAlignVertical="top"
                placeholder={t("quiz.answerPlaceholder")}
                value={textAnswers[current.questionId] ?? ""}
                onChangeText={(value) =>
                  setTextAnswers((previous) => ({ ...previous, [current.questionId]: value }))
                }
                onBlur={() => void saveLong(current)}
              />
              <View className="mt-3 flex-row items-center gap-2">
                <Pressable className="btn-secondary flex-1" onPress={() => void addPhoto(current)} disabled={uploading}>
                  <View className="flex-row items-center justify-center">
                    <Ionicons name="camera-outline" size={18} color="#334155" />
                    <Text className="ml-2 text-sm font-semibold text-slate-700">
                      {uploading ? "Uploading..." : t("quiz.addPhoto")}
                    </Text>
                  </View>
                </Pressable>
                {photos[current.questionId]?.length ? (
                  <View className="badge bg-emerald-100">
                    <Text className="text-xs font-semibold text-emerald-700">
                      {photos[current.questionId]!.length} photo
                    </Text>
                  </View>
                ) : null}
              </View>

              {immediate && !selfMarked && (textAnswers[current.questionId]?.trim() || photos[current.questionId]?.length) ? (
                <Pressable className="btn-primary mt-3" onPress={() => void openMarking(current)}>
                  <Text className="btn-primary-text">{t("quiz.selfMark")}</Text>
                </Pressable>
              ) : null}

              {selfMarked ? (
                <View className="mt-3 rounded-xl bg-emerald-50 p-3">
                  <Text className="text-sm font-semibold text-emerald-700">
                    Self-marked: {current.awardedMarks ?? 0} / {current.marks}
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </View>

        <Pressable
          className="mt-4 flex-row items-center justify-center rounded-xl border border-slate-200 bg-white p-3"
          onPress={() => setShowBooks(true)}
        >
          <Ionicons name="bookmark-outline" size={18} color="#475569" />
          <Text className="ml-2 text-sm font-semibold text-slate-700">{t("quiz.saveToErrorBook")}</Text>
        </Pressable>
      </ScrollView>

      <View className="flex-row gap-3 border-t border-slate-200 bg-white px-4 py-3">
        <Pressable
          className="btn-secondary flex-1"
          disabled={index === 0}
          onPress={async () => {
            if (current.type === "LONG") await saveLong(current);
            setIndex((value) => Math.max(0, value - 1));
          }}
        >
          <Text className="btn-secondary-text">{t("common.previous")}</Text>
        </Pressable>
        <Pressable
          className="btn-primary flex-1"
          onPress={async () => {
            if (current.type === "LONG") await saveLong(current);
            if (isLast) {
              submit.mutate();
            } else {
              setIndex((value) => Math.min(attempt.questions.length - 1, value + 1));
            }
          }}
          disabled={submit.isPending}
        >
          {submit.isPending ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="btn-primary-text">{isLast ? t("quiz.submitQuiz") : t("common.next")}</Text>
          )}
        </Pressable>
      </View>

      <Modal
        visible={showLeaveConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLeaveConfirm(false)}
      >
        <View className="flex-1 items-center justify-center bg-slate-900/40 px-6">
          <View className="w-full rounded-2xl bg-white p-6">
            <Text className="text-lg font-bold text-slate-900">{t("quiz.leaveTitle")}</Text>
            <Text className="mt-2 text-sm text-slate-500">{t("quiz.leaveMessage")}</Text>
            <View className="mt-5 flex-row gap-3">
              <Pressable className="btn-secondary flex-1" onPress={() => setShowLeaveConfirm(false)}>
                <Text className="btn-secondary-text">{t("quiz.stay")}</Text>
              </Pressable>
              <Pressable
                className="btn-primary flex-1"
                onPress={() => {
                  setShowLeaveConfirm(false);
                  if (router.canGoBack()) {
                    router.back();
                  } else {
                    router.replace("/");
                  }
                }}
              >
                <Text className="btn-primary-text">{t("quiz.leave")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <ErrorBookModal
        visible={showBooks}
        questionId={current.questionId}
        onClose={() => setShowBooks(false)}
      />

      <Modal
        visible={Boolean(markingQuestion && answerKey)}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setMarkingQuestion(null);
          setAnswerKey(null);
        }}
      >
        <View className="flex-1 justify-end bg-slate-900/40">
          <View className="max-h-[85%] rounded-t-3xl bg-white p-6">
            <Text className="text-lg font-bold text-slate-900">{t("quiz.selfMark")}</Text>
            <Text className="mt-1 text-sm text-slate-500">{t("quiz.selfMarkHint")}</Text>
            <ScrollView className="mt-4">
              {answerKey?.modelAnswer ? (
                <View className="mb-3 rounded-xl bg-slate-50 p-4">
                  <Text className="text-xs font-semibold uppercase text-slate-400">{t("quiz.modelAnswer")}</Text>
                  <Text className="mt-1 text-sm text-slate-700">{answerKey.modelAnswer}</Text>
                </View>
              ) : null}
              {answerKey?.markingScheme ? (
                <View className="mb-3 rounded-xl bg-amber-50 p-4">
                  <Text className="text-xs font-semibold uppercase text-amber-600">{t("quiz.markingScheme")}</Text>
                  <Text className="mt-1 text-sm text-amber-900">{answerKey.markingScheme}</Text>
                </View>
              ) : null}
              {answerKey?.answerImageUrl ? (
                <Image
                  source={{ uri: answerKey.answerImageUrl }}
                  className="mb-3 h-56 w-full rounded-xl bg-slate-50"
                  resizeMode="contain"
                />
              ) : null}
              {answerKey?.schemeImageUrl ? (
                <Image
                  source={{ uri: answerKey.schemeImageUrl }}
                  className="mb-3 h-56 w-full rounded-xl bg-slate-50"
                  resizeMode="contain"
                />
              ) : null}
            </ScrollView>
            <View className="mt-4 flex-row flex-wrap gap-2">
              {buildMarkSteps(answerKey?.marks ?? markingQuestion?.marks ?? 1).map((mark) => (
                <Pressable
                  key={mark}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2"
                  onPress={() => void selfMark(mark)}
                >
                  <Text className="text-sm font-semibold text-slate-700">
                    {mark} / {answerKey?.marks ?? markingQuestion?.marks}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              className="btn-secondary mt-3"
              onPress={() => {
                setMarkingQuestion(null);
                setAnswerKey(null);
              }}
            >
              <Text className="btn-secondary-text">{t("common.cancel")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function buildMarkSteps(marks: number) {
  const steps: number[] = [];
  const step = marks >= 4 ? 0.5 : 1;
  for (let value = 0; value <= marks + 1e-9; value += step) {
    steps.push(Math.round(value * 2) / 2);
  }
  if (steps[steps.length - 1] !== marks) steps.push(marks);
  return steps;
}

function ErrorBookModal({
  visible,
  questionId,
  onClose,
}: {
  visible: boolean;
  questionId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const booksQuery = useQuery({ queryKey: ["error-books"], queryFn: errorBookApi.list, enabled: visible });
  const add = useMutation({
    mutationFn: (bookId: string) => errorBookApi.addQuestions(bookId, [questionId]),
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
