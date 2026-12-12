import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { errorBookApi } from "@/lib/api";
import { confirmAction } from "@/lib/alert";

export default function Saved() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");

  const booksQuery = useQuery({ queryKey: ["error-books"], queryFn: errorBookApi.list });

  const createBook = useMutation({
    mutationFn: () => errorBookApi.create(name.trim()),
    onSuccess: () => {
      setName("");
      setShowAdd(false);
      void queryClient.invalidateQueries({ queryKey: ["error-books"] });
    },
  });

  const removeBook = useMutation({
    mutationFn: (id: string) => errorBookApi.remove(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["error-books"] }),
  });

  const confirmDelete = (id: string, bookName: string) => {
    confirmAction(
      t("common.delete"),
      `${t("errorBooks.deleteConfirm")}\n\n${bookName}`,
      () => removeBook.mutate(id),
      t("common.delete")
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View className="topbar">
          <View>
            <Text className="big-title">{t("errorBooks.title")}</Text>
            <Text className="small-title">{t("home.errorBooksDesc")}</Text>
          </View>
          <Pressable
            className="h-11 w-11 items-center justify-center rounded-2xl bg-slate-900"
            onPress={() => setShowAdd(true)}
          >
            <Ionicons name="add" size={24} color="white" />
          </Pressable>
        </View>

        <View className="page-content">
          {booksQuery.isLoading ? (
            <ActivityIndicator className="my-10" color="#0f172a" />
          ) : (
            <View className="gap-3">
              {booksQuery.data?.map((book) => (
                <Pressable
                  key={book.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5"
                  onPress={() => router.push({ pathname: "/error-book/[id]", params: { id: book.id } })}
                  onLongPress={() => {
                    if (!book.isDefault) confirmDelete(book.id, book.name);
                  }}
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center">
                      <View className={`mr-3 h-10 w-10 items-center justify-center rounded-xl ${book.isDefault ? "bg-rose-50" : "bg-slate-100"}`}>
                        <Ionicons
                          name={book.isDefault ? "heart" : "bookmark-outline"}
                          size={20}
                          color={book.isDefault ? "#be123c" : "#475569"}
                        />
                      </View>
                      <View>
                        <Text className="text-base font-semibold text-slate-900">{book.name}</Text>
                        <Text className="mt-0.5 text-sm text-slate-500">{t("errorBooks.items", { count: book.itemCount })}</Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
                  </View>
                </Pressable>
              ))}
              {!booksQuery.isLoading && !booksQuery.data?.length && (
                <View className="rounded-2xl border border-slate-200 bg-white p-8">
                  <Text className="text-center text-base font-semibold text-slate-800">{t("errorBooks.empty")}</Text>
                  <Text className="mt-2 text-center text-sm text-slate-500">{t("errorBooks.emptyDesc")}</Text>
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      <Modal visible={showAdd} transparent animationType="fade" onRequestClose={() => setShowAdd(false)}>
        <View className="flex-1 items-center justify-center bg-slate-900/40 px-6">
          <View className="w-full rounded-2xl bg-white p-6">
            <Text className="text-lg font-semibold text-slate-900">{t("errorBooks.add")}</Text>
            <TextInput
              className="input mt-4"
              value={name}
              onChangeText={setName}
              placeholder={t("errorBooks.namePlaceholder")}
              autoFocus
            />
            <View className="mt-4 flex-row justify-end gap-3">
              <Pressable className="btn-secondary flex-1" onPress={() => setShowAdd(false)}>
                <Text className="btn-secondary-text">{t("common.cancel")}</Text>
              </Pressable>
              <Pressable
                className="btn-primary flex-1"
                disabled={!name.trim() || createBook.isPending}
                onPress={() => createBook.mutate()}
              >
                <Text className="btn-primary-text">{t("common.save")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
