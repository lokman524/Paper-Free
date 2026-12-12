import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuthStore } from "@/store/auth.store";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((state) => state.status);

  if (status === "loading") {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator size="large" color="#0f172a" />
      </View>
    );
  }

  if (status === "unauthenticated") {
    return <Redirect href="/(login)/login" />;
  }

  return <>{children}</>;
}
