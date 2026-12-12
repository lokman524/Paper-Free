import { Stack } from "expo-router";
import { AuthGate } from "@/components/AuthGate";

export default function PagesLayout() {
  return (
    <AuthGate>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#f8fafc" },
        }}
      />
    </AuthGate>
  );
}
