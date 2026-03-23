//src/screens/ndfApprouverScreen.tsx

import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Image,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AntDesign from "@expo/vector-icons/AntDesign";

import {
  fetchNotesSoumises,
  fetchFraisByNoteId,
  approuverNoteDeFrais,
  rejeterNoteDeFrais,
  NoteDeFrais,
  Frais,
} from "../ndfApprouver/ndfApprouverService";

const COLORS = {
  header: "#1A3A52",
  accent: "#FF6B35",

  cardBg: "#FFE8D7",
  cardText: "#9A4500",

  border: "#D0D7E2",
  white: "#FFFFFF",
  muted: "#6B7B93",

  approve: "#FF6B35",
  reject: "#9A2900",
};

const baseText: any = { fontFamily: "Inter" };

/* =======================
   HEADER HYBRID (IDENTIQUE
   À FraisBoucheScreen)
======================= */
function NdfApprouverHeader() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.headerHybrid}>
      <View style={styles.headerRowHybrid}>
        <View>
          <Text style={styles.headerTitleHybrid}>
            SASU – Notes de frais
          </Text>
          <Text style={styles.headerSubtitleHybrid}>
            Approuver des notes de frais
          </Text>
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

function isDisplayableUri(uri?: string | null): uri is string {
  if (!uri || typeof uri !== "string") return false;

  return (
    uri.startsWith("http://") ||
    uri.startsWith("https://") ||
    uri.startsWith("file:") ||
    uri.startsWith("content:") ||
    uri.startsWith("ph://")
  );
}

export default function NdfApprouverScreen() {
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<NoteDeFrais[]>([]);

  const [selectedNote, setSelectedNote] = useState<NoteDeFrais | null>(null);
  const [frais, setFrais] = useState<Frais[]>([]);
  const [loadingFrais, setLoadingFrais] = useState(false);

  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerImages, setViewerImages] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [viewerLoadError, setViewerLoadError] = useState(false);

  async function loadNotes() {
    setLoading(true);
    try {
      const data = await fetchNotesSoumises();
      setNotes(data);
    } catch {
      Alert.alert("Erreur", "Impossible de charger les notes de frais.");
    } finally {
      setLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      // quand on revient sur l'onglet, on revient à la liste
      setSelectedNote(null);
      setFrais([]);
      loadNotes();
    }, [])
  );

  async function openNote(note: NoteDeFrais) {
    setSelectedNote(note);
    setLoadingFrais(true);
    try {
      const list = await fetchFraisByNoteId(note.id);
      setFrais(list);
    } catch {
      Alert.alert("Erreur", "Impossible de charger les frais.");
    } finally {
      setLoadingFrais(false);
    }
  }

  const totals = useMemo(() => {
    return {
      ht: frais.reduce((s, f) => s + f.montantHt, 0),
      tva: frais.reduce((s, f) => s + f.montantTva, 0),
      ttc: frais.reduce((s, f) => s + f.montantTtc, 0),
    };
  }, [frais]);

  const formatAmount = (n: number) =>
    `${n.toFixed(2).replace(".", ",")} €`;

  function openViewer(urls: string[]) {
    const safeUrls = (urls ?? []).filter(isDisplayableUri);

    if (!safeUrls.length) {
      Alert.alert("Justificatif", "Aucun justificatif affichable pour ce frais.");
      return;
    }

    setViewerLoadError(false);
    setViewerImages(safeUrls);
    setViewerIndex(0);
    setViewerVisible(true);
  }

  async function handleApprove() {
    if (!selectedNote) return;

    Alert.alert(
      "Approuver la note",
      `Approuver la note ${selectedNote.numero} ?`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Approuver",
          onPress: async () => {
            setLoading(true);
            try {
              await approuverNoteDeFrais(selectedNote.id);
              setSelectedNote(null);
              await loadNotes();
            } catch {
              Alert.alert("Erreur", "Impossible d’approuver la note.");
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  }

  async function handleReject() {
    if (!selectedNote) return;

    Alert.alert(
      "Rejeter la note",
      "La note sera supprimée et les frais remis en enregistré.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Rejeter",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              await rejeterNoteDeFrais(selectedNote.id);
              setSelectedNote(null);
              await loadNotes();
            } catch {
              Alert.alert("Erreur", "Impossible de rejeter la note.");
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  }

  function renderNote({ item }: { item: NoteDeFrais }) {
    return (
      <TouchableOpacity style={styles.card} onPress={() => openNote(item)}>
        <Text style={styles.cardTitle}>{item.numero}</Text>
        <Text style={styles.cardLine}>Date : {item.dateSoumission}</Text>
        <Text style={styles.cardLine}>
          Total TTC : {formatAmount(item.montantTtc)}
        </Text>
      </TouchableOpacity>
    );
  }

  function renderFrais({ item }: { item: Frais }) {
    const safeJustifs =
      Array.isArray(item.justificatifsUrls)
        ? item.justificatifsUrls.filter(isDisplayableUri)
        : [];

    const hasJustifs = safeJustifs.length > 0;

    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {item.typeLibelle} — {item.missionLibelle}
        </Text>
        <Text style={styles.cardLine}>Motif : {item.motif}</Text>
        <Text style={styles.cardLine}>
          TTC : {formatAmount(item.montantTtc)}
        </Text>

        {hasJustifs && (
          <View style={styles.cardActions}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => openViewer(safeJustifs)}
            >
              <AntDesign name="eye" size={18} color={COLORS.cardText} />
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <View style={styles.root}>
        {/* ✅ HEADER HYBRID */}
        <NdfApprouverHeader />

        <View style={styles.container}>
          {!selectedNote ? (
            <>
              <Text style={styles.screenTitle}>Notes de frais soumises</Text>
              <Text style={styles.screenSubtitle}>
                Vérifiez avant approbation
              </Text>

              {loading ? (
                <ActivityIndicator />
              ) : (
                <FlatList
                  data={notes}
                  keyExtractor={(i) => i.id}
                  renderItem={renderNote}
                />
              )}
            </>
          ) : (
            <>
              <View style={styles.totalCard}>
                <Text style={styles.totalTitle}>TOTAL</Text>
                <Text style={styles.totalLine}>
                  HT : {formatAmount(totals.ht)}
                </Text>
                <Text style={styles.totalLine}>
                  TVA : {formatAmount(totals.tva)}
                </Text>
                <Text style={styles.totalLine}>
                  TTC : {formatAmount(totals.ttc)}
                </Text>
              </View>

              {loadingFrais ? (
                <ActivityIndicator />
              ) : (
                <FlatList
                  data={frais}
                  keyExtractor={(i) => i.id}
                  renderItem={renderFrais}
                  contentContainerStyle={{ paddingBottom: 120 }}
                />
              )}
            </>
          )}
        </View>

        {selectedNote && (
          <View style={styles.bottomBar}>
            <TouchableOpacity
              style={styles.cancel}
              onPress={() => setSelectedNote(null)}
            >
              <Text style={styles.cancelText}>Annuler</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.approve} onPress={handleApprove}>
              <Text style={styles.actionText}>Approuver</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.reject} onPress={handleReject}>
              <Text style={styles.actionText}>Rejeter</Text>
            </TouchableOpacity>
          </View>
        )}

        <Modal
          visible={viewerVisible}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setViewerVisible(false)}
        >
          <SafeAreaView style={styles.viewerSafe}>
            <View style={styles.viewerHeader}>
              <Text style={styles.viewerHeaderTitle}>Justificatif</Text>
            </View>

            <View style={styles.viewerContainer}>
              {viewerLoadError ? (
                <View style={styles.viewerErrorContainer}>
                  <Text style={styles.viewerErrorText}>
                    Impossible de charger ce justificatif.
                  </Text>
                </View>
              ) : (
                <ScrollView
                  style={{ flex: 1 }}
                  contentContainerStyle={styles.viewerScrollContent}
                  maximumZoomScale={3}
                  minimumZoomScale={1}
                  centerContent
                >
                  {viewerImages.length > 0 && (
                    <Image
                      source={{ uri: viewerImages[viewerIndex] }}
                      style={styles.viewerImage}
                      resizeMode="contain"
                      onError={() => setViewerLoadError(true)}
                    />
                  )}
                </ScrollView>
              )}

              {viewerImages.length > 1 && !viewerLoadError && (
                <View style={styles.viewerPagination}>
                  <TouchableOpacity
                    style={[
                      styles.viewerNavButton,
                      viewerIndex === 0 && styles.viewerNavButtonDisabled,
                    ]}
                    onPress={() =>
                      setViewerIndex((prev) => (prev > 0 ? prev - 1 : prev))
                    }
                    disabled={viewerIndex === 0}
                  >
                    <AntDesign name="left" size={16} color="#FFFFFF" />
                  </TouchableOpacity>

                  <Text style={styles.viewerPaginationText}>
                    {viewerIndex + 1} / {viewerImages.length}
                  </Text>

                  <TouchableOpacity
                    style={[
                      styles.viewerNavButton,
                      viewerIndex === viewerImages.length - 1 &&
                        styles.viewerNavButtonDisabled,
                    ]}
                    onPress={() =>
                      setViewerIndex((prev) =>
                        prev < viewerImages.length - 1 ? prev + 1 : prev
                      )
                    }
                    disabled={viewerIndex === viewerImages.length - 1}
                  >
                    <AntDesign name="right" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={styles.viewerBottomBar}>
              <TouchableOpacity
                style={styles.viewerCloseButton}
                onPress={() => setViewerVisible(false)}
              >
                <Text style={styles.actionText}>Fermer</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

/* =======================
   STYLES (inchangés
   + sécurisation viewer)
======================= */
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.header },
  root: { flex: 1, backgroundColor: "#E8F1F5" },

  /* HEADER HYBRID */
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

  container: { flex: 1, padding: 16 },

  screenTitle: {
    ...baseText,
    fontSize: 22,
    fontWeight: "700",
    color: "#2D5F7E",
  },
  screenSubtitle: {
    ...baseText,
    fontSize: 14,
    color: COLORS.cardText,
    marginBottom: 16,
  },

  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.cardText,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },

  cardTitle: {
    ...baseText,
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.cardText,
  },
  cardLine: {
    ...baseText,
    fontSize: 13,
    color: COLORS.cardText,
  },

  cardActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 8,
  },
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

  totalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  totalTitle: { fontWeight: "700", color: "#2D5F7E" },
  totalLine: { color: "#2D5F7E" },

  bottomBar: {
    flexDirection: "row",
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: "#E8F1F5",
  },
  approve: {
    flex: 1,
    backgroundColor: COLORS.approve,
    borderRadius: 999,
    padding: 10,
    margin: 4,
  },
  reject: {
    flex: 1,
    backgroundColor: COLORS.reject,
    borderRadius: 999,
    padding: 10,
    margin: 4,
  },
  cancel: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    padding: 10,
    margin: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionText: {
    color: "#FFFFFF",
    fontWeight: "600",
    textAlign: "center",
  },
  cancelText: {
    color: COLORS.cardText,
    fontWeight: "600",
    textAlign: "center",
  },

  viewerSafe: {
    flex: 1,
    backgroundColor: COLORS.header,
  },
  viewerHeader: {
    backgroundColor: COLORS.header,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.12)",
  },
  viewerHeaderTitle: {
    ...baseText,
    fontSize: 20,
    fontWeight: "600",
    color: "#E8F1F5",
  },
  viewerContainer: {
    flex: 1,
    backgroundColor: "#000000",
  },
  viewerScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  viewerImage: {
    width: "100%",
    height: "100%",
  },
  viewerErrorContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  viewerErrorText: {
    ...baseText,
    color: "#FFFFFF",
    textAlign: "center",
    fontSize: 16,
  },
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
  viewerPaginationText: {
    ...baseText,
    color: "#FFFFFF",
    fontSize: 13,
  },
  viewerNavButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  viewerNavButtonDisabled: {
    opacity: 0.5,
  },
  viewerBottomBar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: "#E8F1F5",
  },
  viewerCloseButton: {
    backgroundColor: COLORS.approve,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 24,
    alignSelf: "center",
    minWidth: 140,
  },
});