import { ScrollView, Text, Pressable, View } from "react-native";
import type { AttemptQuestionState } from "@paper-free/shared";

export default function QuestionNav({
  questions,
  currentIndex,
  onSelect,
}: {
  questions: AttemptQuestionState[];
  currentIndex: number;
  onSelect: (index: number) => void;
}) {
  return (
    <View className="border-b border-slate-200 bg-white px-4 py-3">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {questions.map((question, index) => {
          const answered = Boolean(question.selectedOptionId || question.answerText || question.answerPhotoKeys?.length);
          const isCurrent = index === currentIndex;
          return (
            <Pressable
              key={question.id}
              onPress={() => onSelect(index)}
              className={`h-9 w-9 items-center justify-center rounded-xl border ${
                isCurrent
                  ? "border-slate-900 bg-slate-900"
                  : answered
                    ? "border-emerald-200 bg-emerald-50"
                    : "border-slate-200 bg-white"
              }`}
            >
              <Text className={`text-xs font-semibold ${isCurrent ? "text-white" : answered ? "text-emerald-700" : "text-slate-500"}`}>
                {index + 1}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
