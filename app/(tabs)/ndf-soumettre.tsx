// app/(tabs)/ndf-soumettre.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  FlatList,
  ScrollView,
  Modal,
  Image,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRouter } from "expo-router";
import AntDesign from "@expo/vector-icons/AntDesign";

import { db } from "../../src/firebase/firebaseConfig";
import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  Timestamp,
  where,
  onSnapshot,
} from "firebase/firestore";

import {
  fetchDeplacements,
  updateDeplacementStatut,
} from "../../src/deplacements/deplacementsService";
import {
  fetchFraisBouche,
  updateFraisBoucheStatut,
} from "../../src/fraisBouche/fraisBoucheService";
import {
  fetchAutresFrais,
  updateAutreFrais,
} from "../../src/autresFrais/autresFraisService";

const COLORS = {
  background: "#E8F1F5",
  header: "#1A3A52",
  headerText: "#FF6B35",

  cardBg: "#FFE1D7",
  cardText: "#9A2900",

  border: "#D0D7E2",
  text: "#102A43",
  muted: "#6B7B93",

  submit: "#FF6B35",
  white: "#FFFFFF",
};

const baseText: any = { fontFamily: "Inter" };

type FraisRow = {
  id: string;
  sourceType: "DEPLACEMENT" | "FRAIS_BOUCHE" | "AUTRE_FRAIS";
  sourceId: string;

  dateFrais: Date;
  typeLibelle: "Déplacement" | "Frais de bouche" | "Autres frais";
  missionLibelle: string;
  motif: string;

  montantHt: number;
  montantTva: number;
  montantTtc: number;

  statut: "ENREGISTRE" | "SOUMIS";
  dateCreation: Date;
  dateMaj: Date;

  // legacy / nouveau
  rectoImageUri?: string | null;
  versoImageUri?: string | null;
  factureImageUrls?: string[];
  justificatifsUrls?: string[];
};

function formatDateFR(d: Date) {
  return d.toLocaleDateString("fr-FR");
}
function formatAmount(n: number) {
  return `${(n ?? 0).toFixed(2).replace(".", ",")} €`;
}

/* =======================
   HEADER (IDENTIQUE FRAIS BOUCHE)
   (dédié pour ne pas impacter le header de la modale)
======================= */
function NdfSoumettreHeader() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.headerHybrid]}>
      <View style={styles.headerRowHybrid}>
        <View>
          <Text style={styles.headerTitleHybrid}>SASU – Notes de frais</Text>
          <Text style={styles.headerSubtitleHybrid}>Création des notes de frais</Text>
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

export default function NdfSoumettreScreen() {
  const navigation = useNavigation();
  const router = useRouter();

  const [step, setStep] = useState<"CONFIRM" | "LIST">("CONFIRM");
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<FraisRow[]>([]);

  // pastille tab (ENREGISTRE)
  const [depCount, setDepCount] = useState(0);
  const [fbCount, setFbCount] = useState(0);
  const [afCount, setAfCount] = useState(0);
  const totalEnregistres = depCount + fbCount + afCount;

  // viewer justificatifs
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerImages, setViewerImages] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);

  const totals = useMemo(() => {
    const montantHt = rows.reduce((sum, r) => sum + (r.montantHt || 0), 0);
    const montantTva = rows.reduce((sum, r) => sum + (r.montantTva || 0), 0);
    const montantTtc = rows.reduce((sum, r) => sum + (r.montantTtc || 0), 0);
    return { montantHt, montantTva, montantTtc };
  }, [rows]);

  // --- BADGES (3 collections)
  useEffect(() => {
    const unsubDep = onSnapshot(
      query(collection(db, "deplacements"), where("statut", "==", "ENREGISTRE")),
      (snap) => setDepCount(snap.size)
    );

    const unsubFb = onSnapshot(
      query(collection(db, "fraisBouche"), where("statut", "==", "ENREGISTRE")),
      (snap) => setFbCount(snap.size)
    );

    const unsubAf = onSnapshot(
      query(collection(db, "autresFrais"), where("statut", "==", "ENREGISTRE")),
      (snap) => setAfCount(snap.size)
    );

    return () => {
      unsubDep();
      unsubFb();
      unsubAf();
    };
  }, []);

  useEffect(() => {
    navigation.setOptions({
      tabBarBadge:
        totalEnregistres > 0 ? (totalEnregistres > 99 ? "99+" : totalEnregistres) : undefined,
      tabBarBadgeStyle:
        totalEnregistres > 0
          ? {
              backgroundColor: "#FFE1D7",
              color: "#9A4500",
              fontSize: 11,
              fontWeight: "700",
            }
          : undefined,
    });
  }, [navigation, totalEnregistres]);

  // --- load rows when step LIST
  useEffect(() => {
    if (step === "LIST") loadRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  async function loadRows() {
    setLoading(true);
    try {
      const [deplacements, fraisBouche, autresFrais] = await Promise.all([
        fetchDeplacements(),
        fetchFraisBouche(),
        fetchAutresFrais(),
      ]);

      const rowsFromDeplacements: FraisRow[] = deplacements
        .filter((d: any) => d.statut === "ENREGISTRE")
        .map((d: any) => {
          const now = new Date();
          const motif =
            Array.isArray(d.trajetNoms) && d.trajetNoms.length > 0
              ? d.trajetNoms.join(" => ")
              : "Déplacement";

          const montant = d.montant ?? 0;

          return {
            id: `DEP_${d.id}`,
            sourceType: "DEPLACEMENT",
            sourceId: d.id,
            dateFrais: d.date ?? now,
            typeLibelle: "Déplacement",
            missionLibelle: d.missionLibelle ?? "Mission inconnue",
            motif,
            montantHt: montant,
            montantTva: 0,
            montantTtc: montant,
            statut: "ENREGISTRE",
            dateCreation: now,
            dateMaj: now,
            justificatifsUrls: [],
          };
        });

      const rowsFromFraisBouche: FraisRow[] = fraisBouche
        .filter((f: any) => f.statut === "ENREGISTRE")
        .map((f: any) => {
          const now = new Date();
          const justifs =
            Array.isArray(f.justificatifsUrls) && f.justificatifsUrls.length > 0
              ? f.justificatifsUrls
              : [f.rectoImageUri ?? null, f.versoImageUri ?? null].filter(Boolean);

          return {
            id: `FB_${f.id}`,
            sourceType: "FRAIS_BOUCHE",
            sourceId: f.id,
            dateFrais: f.date,
            typeLibelle: "Frais de bouche",
            missionLibelle: f.missionLibelle ?? "Mission inconnue",
            motif: "Frais de bouche",
            montantHt: f.montantHt ?? f.montantTtc ?? 0,
            montantTva: f.montantTva ?? 0,
            montantTtc: f.montantTtc ?? 0,
            statut: "ENREGISTRE",
            dateCreation: now,
            dateMaj: now,
            justificatifsUrls: justifs as string[],
          };
        });

      const rowsFromAutres: FraisRow[] = autresFrais
        .filter((a: any) => a.statut === "ENREGISTRE")
        .map((a: any) => {
          const now = new Date();
          const justifs =
            Array.isArray(a.justificatifsUrls) && a.justificatifsUrls.length > 0
              ? a.justificatifsUrls
              : Array.isArray(a.facturesImageUrls)
              ? a.facturesImageUrls
              : [];

          return {
            id: `AF_${a.id}`,
            sourceType: "AUTRE_FRAIS",
            sourceId: a.id,
            dateFrais: a.date,
            typeLibelle: "Autres frais",
            missionLibelle: a.missionLibelle ?? "Mission inconnue",
            motif: a.motif ?? "",
            montantHt: a.montantHt ?? 0,
            montantTva: a.montantTva ?? 0,
            montantTtc: a.montantTtc ?? 0,
            statut: "ENREGISTRE",
            dateCreation: now,
            dateMaj: now,
            justificatifsUrls: justifs as string[],
          };
        });

      const allRows = [...rowsFromDeplacements, ...rowsFromFraisBouche, ...rowsFromAutres];
      allRows.sort((a, b) => b.dateFrais.getTime() - a.dateFrais.getTime());
      setRows(allRows);
    } catch (e) {
      console.error("Erreur loadRows NDF", e);
      Alert.alert("Erreur", "Impossible de préparer la note de frais à soumettre.");
      router.replace("/(tabs)/ndf-soumettre");
    } finally {
      setLoading(false);
    }
  }

  async function getNextNoteNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `${year}-`;

    const colRef = collection(db, "notesDeFrais");
    const qNotes = query(colRef, orderBy("numero", "asc"));
    const snap = await getDocs(qNotes);

    let maxSeq = 0;
    snap.forEach((docSnap) => {
      const d = docSnap.data() as any;
      const num: string | undefined = d.numero;
      if (num && typeof num === "string" && num.startsWith(prefix)) {
        const suffix = num.substring(prefix.length);
        const n = parseInt(suffix, 10);
        if (!isNaN(n) && n > maxSeq) maxSeq = n;
      }
    });

    const nextSeq = maxSeq + 1;
    const suffix = nextSeq.toString().padStart(2, "0");
    return `${prefix}${suffix}`;
  }

  async function handleSubmit() {
    if (rows.length === 0) {
      Alert.alert("Aucun frais", "Il n'y a aucun frais 'enregistré' à soumettre.");
      return;
    }

    try {
      setLoading(true);

      const now = new Date();
      const totalHt = rows.reduce((sum, r) => sum + (r.montantHt || 0), 0);
      const totalTva = rows.reduce((sum, r) => sum + (r.montantTva || 0), 0);
      const totalTtc = rows.reduce((sum, r) => sum + (r.montantTtc || 0), 0);

      // ✅ IMPORTANT : plus de recalcul cumuls ici (V1)
      // (recalcul fait à la création/suppression des déplacements)

      // 1) Numéro
      const numero = await getNextNoteNumber();
      const libelle = `Note de frais ${numero}`;

      // 2) Note de frais
      const noteDocRef = await addDoc(collection(db, "notesDeFrais"), {
        numero,
        libelle,
        montantHt: totalHt,
        montantTva: totalTva,
        montantTtc: totalTtc,
        statut: "SOUMISE",
        dateSoumission: Timestamp.fromDate(now),
        dateCreation: Timestamp.fromDate(now),
        dateMaj: Timestamp.fromDate(now),
      });

      const noteId = noteDocRef.id;

      // 3) Ecriture "frais"
      const fraisCol = collection(db, "frais");

      for (const r of rows) {
        const justifs = Array.isArray(r.justificatifsUrls) ? r.justificatifsUrls.filter(Boolean) : [];

        await addDoc(fraisCol, {
          noteDeFraisId: noteId,
          sourceType: r.sourceType,
          sourceId: r.sourceId,

          dateFrais: Timestamp.fromDate(r.dateFrais),
          typeLibelle: r.typeLibelle,
          missionLibelle: r.missionLibelle ?? "",
          motif: r.motif ?? "",

          montantHt: r.montantHt ?? 0,
          montantTva: r.montantTva ?? 0,
          montantTtc: r.montantTtc ?? 0,

          justificatifsUrls: justifs,

          statut: "SOUMIS",
          dateCreation: Timestamp.fromDate(r.dateCreation),
          dateMaj: Timestamp.fromDate(r.dateMaj),
        });
      }

      // 4) Maj statuts originaux
      for (const r of rows.filter((x) => x.sourceType === "DEPLACEMENT")) {
        await updateDeplacementStatut(r.sourceId, "SOUMIS");
      }
      for (const r of rows.filter((x) => x.sourceType === "FRAIS_BOUCHE")) {
        await updateFraisBoucheStatut(r.sourceId, "SOUMIS");
      }
      for (const r of rows.filter((x) => x.sourceType === "AUTRE_FRAIS")) {
        await updateAutreFrais(r.sourceId, { statut: "SOUMIS" });
      }

      Alert.alert("Note de frais soumise", `Votre note de frais ${numero} a été soumise.`, [
        {
          text: "OK",
          onPress: () => {
            setRows([]);
            setStep("CONFIRM");
            setViewerVisible(false);
            setViewerImages([]);
            setViewerIndex(0);
            router.replace("/(tabs)/ndf-soumettre");
          },
        },
      ]);
    } catch (e) {
      console.error("Erreur soumission NDF", e);
      Alert.alert("Erreur", "Impossible de soumettre la note de frais pour le moment.");
    } finally {
      setLoading(false);
    }
  }

  function rowHasImages(row: FraisRow) {
    const urls = Array.isArray(row.justificatifsUrls) ? row.justificatifsUrls : [];
    return urls.length > 0;
  }

  function openViewerForRow(row: FraisRow) {
    const urls = Array.isArray(row.justificatifsUrls) ? row.justificatifsUrls.filter(Boolean) : [];
    if (urls.length === 0) return;

    setViewerImages(urls);
    setViewerIndex(0);
    setViewerVisible(true);
  }

  const renderRow = ({ item }: { item: FraisRow }) => (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>
        {item.typeLibelle} — {item.missionLibelle}
      </Text>
      <Text style={styles.cardLine}>Date du frais : {formatDateFR(item.dateFrais)}</Text>
      <Text style={styles.cardLine}>Motif : {item.motif}</Text>
      <Text style={styles.cardLine}>Montant HT : {formatAmount(item.montantHt)}</Text>
      <Text style={styles.cardLine}>TVA : {formatAmount(item.montantTva)}</Text>
      <Text style={styles.cardLine}>TTC : {formatAmount(item.montantTtc)}</Text>

      {rowHasImages(item) && (
        <View style={styles.cardActions}>
          <TouchableOpacity style={styles.iconButton} onPress={() => openViewerForRow(item)}>
            <AntDesign name="eye" size={18} color={COLORS.cardText} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  if (step === "CONFIRM") {
    return (
      <View style={styles.safe}>
        <View style={styles.root}>
          <NdfSoumettreHeader />

          <View style={styles.container}>
            <Text style={styles.screenTitle}>Notes de frais à soumettre</Text>
            <Text style={styles.screenSubtitle}>
              Voulez-vous soumettre tous les frais "enregistrés" pour approbation ?
            </Text>

            <View style={styles.confirmButtonsRow}>
              <TouchableOpacity style={[styles.confirmButton, styles.cancelButton]} onPress={() => setStep("CONFIRM")}>
                <Text style={styles.cancelButtonText}>Non</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.confirmButton, styles.okButton]} onPress={() => setStep("LIST")}>
                <Text style={styles.okButtonText}>Oui</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.safe}>
      <View style={styles.root}>
        <NdfSoumettreHeader />

        <View style={styles.container}>
          <Text style={styles.screenTitle}>Frais à soumettre</Text>
          <Text style={styles.screenSubtitle}>Vérifiez la liste puis soumettez la note de frais.</Text>

          {rows.length > 0 && (
            <View style={styles.totalCard}>
              <Text style={styles.totalTitle}>TOTAL</Text>
              <Text style={styles.totalLine}>Montant HT total : {formatAmount(totals.montantHt)}</Text>
              <Text style={styles.totalLine}>Montant TVA total : {formatAmount(totals.montantTva)}</Text>
              <Text style={styles.totalLine}>Montant TTC total : {formatAmount(totals.montantTtc)}</Text>
            </View>
          )}

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={COLORS.headerText} />
            </View>
          ) : rows.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>Aucun frais "enregistré" à soumettre.</Text>
            </View>
          ) : (
            <FlatList
              data={rows}
              keyExtractor={(item) => item.id}
              renderItem={renderRow}
              contentContainerStyle={styles.listContent}
            />
          )}
        </View>

        <View style={styles.bottomButtonsRow}>
          <TouchableOpacity style={[styles.bottomButton, styles.cancelButton]} onPress={() => setStep("CONFIRM")}>
            <Text style={styles.cancelButtonText}>Annuler</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.bottomButton, styles.okButton]}
            onPress={handleSubmit}
            disabled={loading || rows.length === 0}
          >
            <Text style={styles.okButtonText}>Soumettre</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Modal visible={viewerVisible} animationType="slide" onRequestClose={() => setViewerVisible(false)}>
        <SafeAreaView style={styles.safe}>
          <View style={styles.root}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>Justificatif</Text>
            </View>

            <View style={styles.viewerContainer}>
              {viewerImages.length > 0 && (
                <ScrollView
                  style={{ flex: 1 }}
                  contentContainerStyle={styles.viewerScrollContent}
                  maximumZoomScale={3}
                  minimumZoomScale={1}
                  centerContent
                >
                  <Image source={{ uri: viewerImages[viewerIndex] }} style={styles.viewerImage} resizeMode="contain" />
                </ScrollView>
              )}

              {viewerImages.length > 1 && (
                <View style={styles.viewerPagination}>
                  <TouchableOpacity
                    style={[styles.viewerNavButton, viewerIndex === 0 && { opacity: 0.5 }]}
                    onPress={() => setViewerIndex((prev) => (prev > 0 ? prev - 1 : prev))}
                    disabled={viewerIndex === 0}
                  >
                    <AntDesign name="left" size={16} color="#FFFFFF" />
                  </TouchableOpacity>

                  <Text style={styles.viewerPaginationText}>
                    {viewerIndex + 1} / {viewerImages.length}
                  </Text>

                  <TouchableOpacity
                    style={[styles.viewerNavButton, viewerIndex === viewerImages.length - 1 && { opacity: 0.5 }]}
                    onPress={() => setViewerIndex((prev) => (prev < viewerImages.length - 1 ? prev + 1 : prev))}
                    disabled={viewerIndex === viewerImages.length - 1}
                  >
                    <AntDesign name="right" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={styles.viewerBottomBar}>
              <TouchableOpacity style={[styles.bottomButton, styles.cancelButton]} onPress={() => setViewerVisible(false)}>
                <Text style={styles.cancelButtonText}>Fermer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.header },
  root: { flex: 1, backgroundColor: COLORS.background },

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
    color: "#FF6B35",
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

  header: { height: 56, backgroundColor: COLORS.header, justifyContent: "center", alignItems: "center" },
  headerTitle: { ...baseText, color: COLORS.headerText, fontSize: 18, fontWeight: "700" },

  container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },

  screenTitle: { ...baseText, fontSize: 22, fontWeight: "700", color: "#2D5F7E" },
  screenSubtitle: { ...baseText, fontSize: 14, color: "#2D5F7E", marginTop: 8, marginBottom: 16 },

  totalCard: {
    backgroundColor: "#F4F6F8",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  totalTitle: { ...baseText, fontSize: 15, fontWeight: "700", color: "#2D5F7E", marginBottom: 4 },
  totalLine: { ...baseText, fontSize: 13, color: "#2D5F7E", marginBottom: 2 },

  confirmButtonsRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 24 },
  confirmButton: { flex: 1, paddingVertical: 10, borderRadius: 999, alignItems: "center", marginHorizontal: 4 },

  cancelButton: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: COLORS.border },
  okButton: { backgroundColor: COLORS.submit },

  cancelButtonText: { ...baseText, color: COLORS.text, fontWeight: "600" },
  okButtonText: { ...baseText, color: COLORS.white, fontWeight: "600" },

  loadingContainer: { flex: 1, justifyContent: "center" },
  emptyContainer: { marginTop: 32 },
  emptyText: { ...baseText, textAlign: "center", color: COLORS.muted },

  listContent: { paddingBottom: 80 },

  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.cardText,
  },
  cardTitle: { ...baseText, fontSize: 15, fontWeight: "700", color: COLORS.cardText, marginBottom: 4 },
  cardLine: { ...baseText, fontSize: 13, color: COLORS.cardText, marginBottom: 2 },

  cardActions: { flexDirection: "row", justifyContent: "flex-end", marginTop: 8 },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.cardText,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },

  bottomButtonsRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  bottomButton: { flex: 1, paddingVertical: 10, borderRadius: 999, alignItems: "center", marginHorizontal: 4 },

  viewerContainer: { flex: 1, backgroundColor: "#000000" },
  viewerScrollContent: { flexGrow: 1, justifyContent: "center", alignItems: "center" },
  viewerImage: { width: "100%", height: "100%" },

  viewerPagination: {
    position: "absolute",
    bottom: 24,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  viewerPaginationText: { ...baseText, color: "#FFFFFF", fontSize: 13 },
  viewerNavButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.6)" },

  viewerBottomBar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
});
