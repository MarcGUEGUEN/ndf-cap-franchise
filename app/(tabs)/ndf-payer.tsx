// app/(tabs)/ndf-payer.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  FlatList,
  Image,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AntDesign from "@expo/vector-icons/AntDesign";

import type { NoteDeFraisLite } from "../../src/ndfPayer/ndfPayerService";
import {
  listenNotesApprouvees,
  payerNoteDeFrais,
} from "../../src/ndfPayer/ndfPayerService";

const COLORS = {
  background: "#E8F1F5",
  header: "#1A3A52",
  headerText: "#FF6B35",

  cardBg: "#F3F3CE",
  border: "#D0D7E2",
  text: "#102A43",
  muted: "#6B7B93",

  pay: "#1E7D34",
  white: "#FFFFFF",
};

const baseText: any = { fontFamily: "Inter" };

/* =======================
   HEADER HARMONISÉ (même que ndf-soumettre)
======================= */
function NdfPayerHeader() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.headerHybrid]}>
      <View style={styles.headerRowHybrid}>
        <View>
          <Text style={styles.headerTitleHybrid}>SASU – Notes de frais</Text>
          <Text style={styles.headerSubtitleHybrid}>Payer des notes</Text>
        </View>

        <View style={styles.logoWrapperHybrid}>
          <Image
            source={require("../../assets/logo-cap-monochrome.png")}
            style={styles.logoHybrid}
            resizeMode="contain"
          />
        </View>
      </View>
    </View>
  );
}

function formatAmount(n?: number) {
  const v = typeof n === "number" ? n : 0;
  return `${v.toFixed(2).replace(".", ",")} €`;
}

function formatDate(ts?: any) {
  try {
    const d =
      ts?.toDate?.() instanceof Date ? ts.toDate() : ts instanceof Date ? ts : null;
    return d ? d.toLocaleDateString("fr-FR") : "—";
  } catch {
    return "—";
  }
}

export default function NdfPayerTabScreen() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<NoteDeFraisLite[]>([]);
  const [payingId, setPayingId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = listenNotesApprouvees(
      (list) => {
        const sorted = [...list].sort((a, b) =>
          String(b.libelle).localeCompare(String(a.libelle), "fr", {
            sensitivity: "base",
          })
        );
        setItems(sorted);
        setLoading(false);
      },
      (err) => {
        console.error("listenNotesApprouvees error", err);
        setItems([]);
        setLoading(false);
      }
    );
    return () => unsub?.();
  }, []);

  const nb = useMemo(() => items.length, [items]);

  async function onPay(item: NoteDeFraisLite) {
    Alert.alert(
      "Payer la note",
      `Confirmer le paiement de :\n${item.libelle}\n(${formatAmount(item.montantTtc)})`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Payer",
          onPress: async () => {
            try {
              setPayingId(item.id);
              await payerNoteDeFrais(item.id);
              Alert.alert("OK", "Note payée.");
            } catch (e: any) {
              console.error("payerNoteDeFrais error", e);
              Alert.alert("Erreur", e?.message ?? "Impossible de payer la note.");
            } finally {
              setPayingId(null);
            }
          },
        },
      ]
    );
  }

  const renderItem = ({ item }: { item: NoteDeFraisLite }) => {
    const isPaying = payingId === item.id;

    return (
      <View style={styles.card}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {item.libelle}
          </Text>

          <Text style={styles.cardLine}>N° : {item.numero ?? "—"}</Text>
          <Text style={styles.cardLine}>Soumise : {formatDate(item.dateSoumission)}</Text>
          <Text style={styles.cardLine}>Montant TTC : {formatAmount(item.montantTtc)}</Text>

          <Text style={styles.badge}>
            Statut : <Text style={{ fontWeight: "900" }}>APPROUVEE</Text>
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.payBtn, isPaying && { opacity: 0.65 }]}
          onPress={() => onPay(item)}
          disabled={isPaying}
          activeOpacity={0.85}
        >
          {isPaying ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <AntDesign name="check" size={18} color="#6B7D00" />
          )}
          <Text style={styles.payBtnText}>{isPaying ? "..." : "Payer"}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.safe}>
      <View style={styles.root}>
        {/* ✅ Header harmonisé */}
        <NdfPayerHeader />

        <SafeAreaView edges={["left", "right"]} style={{ flex: 1 }}>
          <View style={styles.container}>
            <Text style={styles.screenTitle}>Payer</Text>
            <Text style={styles.screenSubtitle}>Notes approuvées à payer ({nb})</Text>

            {loading ? (
              <View style={styles.loading}>
                <ActivityIndicator color={COLORS.headerText} />
              </View>
            ) : items.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>Aucune note approuvée.</Text>
              </View>
            ) : (
              <FlatList
                data={items}
                keyExtractor={(it) => it.id}
                renderItem={renderItem}
                contentContainerStyle={{ paddingBottom: 18 }}
              />
            )}
          </View>
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.header },
  root: { flex: 1, backgroundColor: COLORS.background },

  /* ✅ Header harmonisé */
  headerHybrid: {
    backgroundColor: COLORS.header,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  headerRowHybrid: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitleHybrid: {
    ...baseText,
    fontSize: 26,
    fontWeight: "600",
    color: COLORS.headerText,
  },
  headerSubtitleHybrid: {
    ...baseText,
    fontSize: 18,
    fontWeight: "600",
    color: "#E8F1F5",
    marginTop: 6,
  },
  logoWrapperHybrid: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  logoHybrid: {
    width: 30,
    height: 30,
    tintColor: "#E8F1F5",
  },

  /* styles existants inchangés */
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  screenTitle: { ...baseText, fontSize: 22, fontWeight: "700", color: "#2D5F7E" },
  screenSubtitle: {
    ...baseText,
    fontSize: 14,
    color: "#2D5F7E",
    marginTop: 8,
    marginBottom: 12,
  },

  loading: { flex: 1, justifyContent: "center" },
  empty: { marginTop: 30, alignItems: "center" },
  emptyText: { ...baseText, color: COLORS.muted, fontWeight: "700" },

  card: {
    backgroundColor: "#F3F3CE",
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#6B7D00",
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },

  cardTitle: { ...baseText, fontSize: 15, fontWeight: "700", color: "#6B7D00" },
  cardLine: {
    ...baseText,
    fontSize: 13,
    color: "#6B7D00",
    marginTop: 3,
  },
  badge: { ...baseText, fontSize: 12, marginTop: 8, color: "#6B7D00", fontWeight: "700" },

  payBtn: {
    backgroundColor: "#FFFFFF",
    borderColor: "#6B7D00",
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  payBtnText: { ...baseText, color: "#6B7D00", fontWeight: "700" },
});
