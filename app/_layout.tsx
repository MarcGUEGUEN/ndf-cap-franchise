// app/_layout.tsx
import React, { useEffect, useMemo, useState } from "react";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  Platform,
} from "react-native";
import "react-native-reanimated";

import { useColorScheme } from "@/hooks/use-color-scheme";
import { getCurrentUser, signIn, waitForAuthReady } from "@/src/firebase/authService";

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const colorScheme = useColorScheme();

  const [booting, setBooting] = useState(true);
  const [userReady, setUserReady] = useState(false);

  // petit login inline (simple)
  const [email, setEmail] = useState("marogue71@gmail.com");
  const [password, setPassword] = useState("");
  const [signing, setSigning] = useState(false);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const u = await waitForAuthReady();
        if (!alive) return;

        setUserReady(!!u);
      } catch (e) {
        console.error("❌ Auth init error", e);
      } finally {
        if (alive) setBooting(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const theme = useMemo(
    () => (colorScheme === "dark" ? DarkTheme : DefaultTheme),
    [colorScheme]
  );

  async function handleLogin() {
    if (!email.trim() || !password) {
      Alert.alert("Login", "Renseigne email + mot de passe.");
      return;
    }

    try {
      setSigning(true);
      const u = await signIn(email.trim(), password);
      console.log("✅ Signed in:", u.uid); // VSC peut râler si u potentiellement null: ici u existe.
      setUserReady(!!getCurrentUser());
      setPassword(""); // ✅ on efface le champ (pas de stockage)
    } catch (e: any) {
      console.error("❌ Sign-in error", e);
      Alert.alert("Connexion impossible", e?.message ?? "Erreur de connexion.");
    } finally {
      setSigning(false);
    }
  }

  if (booting) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  // ✅ Pas connecté -> écran login minimal (dans le layout)
  if (!userReady) {
    return (
      <ThemeProvider value={theme}>
        <View style={{ flex: 1, padding: 20, justifyContent: "center" }}>
          <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 8 }}>
            Connexion
          </Text>
          <Text style={{ opacity: 0.7, marginBottom: 16 }}>
            Connecte-toi une fois. Ensuite la session restera active.
          </Text>

          <Text style={{ marginBottom: 6 }}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            style={{
              borderWidth: 1,
              borderColor: "#ccc",
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: Platform.OS === "ios" ? 12 : 10,
              marginBottom: 12,
              backgroundColor: "#fff",
            }}
          />

          <Text style={{ marginBottom: 6 }}>Mot de passe</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            style={{
              borderWidth: 1,
              borderColor: "#ccc",
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: Platform.OS === "ios" ? 12 : 10,
              marginBottom: 16,
              backgroundColor: "#fff",
            }}
          />

          <TouchableOpacity
            onPress={handleLogin}
            disabled={signing}
            style={{
              backgroundColor: "#FF6B35",
              paddingVertical: 12,
              borderRadius: 999,
              alignItems: "center",
              opacity: signing ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700" }}>
              {signing ? "Connexion..." : "Se connecter"}
            </Text>
          </TouchableOpacity>

          <StatusBar style="auto" />
        </View>
      </ThemeProvider>
    );
  }

  // ✅ Connecté -> app normale
  return (
    <ThemeProvider value={theme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: "modal", title: "Modal" }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
