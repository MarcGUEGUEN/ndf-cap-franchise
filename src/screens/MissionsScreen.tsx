// src/screens/MissionsScreen.tsx
import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  ActivityIndicator,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  TouchableWithoutFeedback,
  Image,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  fetchMissions,
  createMission,
  updateMissionLibelle,
  updateMissionStatut,
  deleteMission,
  Mission,
  MissionStatus,
} from "../missions/missionsService";
import { Feather } from "@expo/vector-icons";

const COLORS = {
  background: "#E8F1F5",
  primary: "#1A3A52",
  addButton: "#FF6B35",
  titleText: "#2D5F7E",
  text: "#102A43",
  muted: "#6B7B93",
  border: "#D0D7E2",
  danger: "#9A2900",
  success: "#1E7D34",
  cardOpen: "#CEF3D7",
  cardClosed: "#FFE1D7",
  white: "#FFFFFF",
};

const baseText: any = {
  fontFamily: "Inter",
};

type MissionFilter = "EN_COURS" | "CLOTUREE" | "TOUS";

/* =======================
   HEADER MISSIONS (COMPACT)
======================= */

function MissionsHeader() {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.header
      ]}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.headerTitle}>SASU – Notes de frais</Text>
          <Text style={styles.headerSubtitle}>Gestion des missions</Text>
        </View>

        <View style={styles.logoWrapper}>
          <Image
            source={require("../../assets/logo-cap-monochrome.png")}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>
      </View>
    </View>
  );
}

/* =======================
   SCREEN
======================= */

export default function MissionsScreen() {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loading, setLoading] = useState(true);

  const [libelle, setLibelle] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLibelle, setEditingLibelle] = useState("");

  const [filter, setFilter] = useState<MissionFilter>("EN_COURS");

  function sortMissions(list: Mission[]): Mission[] {
    return [...list].sort((a, b) => {
      if (a.statut !== b.statut) return a.statut === "EN_COURS" ? -1 : 1;
      const ta = a.dateCreation ? a.dateCreation.getTime() : 0;
      const tb = b.dateCreation ? b.dateCreation.getTime() : 0;
      return tb - ta;
    });
  }

  async function loadMissions() {
    setLoading(true);
    try {
      const data = await fetchMissions();
      setMissions(sortMissions(data));
    } catch (e) {
      console.error("Erreur fetchMissions", e);
      Alert.alert("Erreur", "Impossible de charger les missions.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMissions();
  }, []);

  const missionsFiltrees = useMemo(() => {
    if (filter === "TOUS") return missions;
    return missions.filter((m) => m.statut === filter);
  }, [missions, filter]);

  async function handleCreate() {
    if (!libelle.trim()) return;
    setCreating(true);
    try {
      await createMission(libelle.trim());
      setLibelle("");
      await loadMissions();
      Keyboard.dismiss();
    } catch (e) {
      console.error("Erreur createMission", e);
      Alert.alert("Erreur", "Impossible de créer la mission.");
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveEdit() {
    if (!editingId || !editingLibelle.trim()) {
      cancelEdit();
      return;
    }
    try {
      await updateMissionLibelle(editingId, editingLibelle.trim());
      cancelEdit();
      await loadMissions();
    } catch (e) {
      console.error("Erreur updateMissionLibelle", e);
      Alert.alert("Erreur", "Impossible de mettre à jour la mission.");
    }
  }

  function startEdit(mission: Mission) {
    setEditingId(mission.id);
    setEditingLibelle(mission.libelle);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditingLibelle("");
    Keyboard.dismiss();
  }

  function getNextStatus(status: MissionStatus): MissionStatus {
    return status === "EN_COURS" ? "CLOTUREE" : "EN_COURS";
  }

  async function handleToggleStatus(mission: Mission) {
    try {
      await updateMissionStatut(mission.id, getNextStatus(mission.statut));
      await loadMissions();
    } catch (e) {
      console.error("Erreur updateMissionStatut", e);
      Alert.alert("Erreur", "Impossible de changer le statut.");
    }
  }

  async function handleDelete(mission: Mission) {
    Alert.alert("Supprimer la mission", `Supprimer "${mission.libelle}" ?`, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteMission(mission.id);
            await loadMissions();
          } catch (e) {
            console.error("Erreur deleteMission", e);
            Alert.alert("Erreur", "Impossible de supprimer la mission.");
          }
        },
      },
    ]);
  }

  const renderMission = ({ item }: { item: Mission }) => {
    const isEditing = editingId === item.id;
    const textColor = item.statut === "EN_COURS" ? COLORS.success : COLORS.danger;

    return (
      <View
        style={[
          styles.card,
          {
            backgroundColor:
              item.statut === "EN_COURS"
                ? COLORS.cardOpen
                : COLORS.cardClosed,
            borderColor: textColor,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          {isEditing ? (
            <TextInput
              value={editingLibelle}
              onChangeText={setEditingLibelle}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleSaveEdit}
              style={[styles.cardTitleInput, { color: textColor }]}
            />
          ) : (
            <Text style={[styles.cardTitle, { color: textColor }]}>
              {item.libelle}
            </Text>
          )}

          <View style={[styles.statusBadge, { borderColor: textColor }]}>
            <Text style={[styles.statusBadgeText, { color: textColor }]}>
              {item.statut === "EN_COURS" ? "En cours" : "Clôturée"}
            </Text>
          </View>
        </View>

        <View style={styles.cardActions}>
          {isEditing ? (
            <>
              <TouchableOpacity
                style={[styles.actionButton, styles.saveButton]}
                onPress={handleSaveEdit}
              >
                <Text style={styles.actionButtonTextPrimary}>Enregistrer</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionButton, styles.secondaryButton]}
                onPress={cancelEdit}
              >
                <Text style={styles.actionButtonTextSecondary}>Annuler</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity
                style={[styles.iconButton, { borderColor: textColor }]}
                onPress={() => startEdit(item)}
              >
                <Feather name="edit-3" size={18} color={textColor} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.iconButton, { borderColor: textColor }]}
                onPress={() => handleToggleStatus(item)}
              >
                <Feather name="refresh-cw" size={18} color={textColor} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.iconButton, styles.deleteButton]}
                onPress={() => handleDelete(item)}
              >
                <Feather name="trash-2" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.safeRoot}>
      <MissionsHeader />

      <View style={styles.root}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View>
              <Text style={styles.screenTitle}>Missions</Text>
              <Text style={styles.screenSubtitle}>
                Créez, mettez à jour et suivez vos missions en cours.
              </Text>

              <View style={styles.createRow}>
                <TextInput
                  style={styles.createInput}
                  placeholder="Nouvelle mission"
                  placeholderTextColor={COLORS.muted}
                  value={libelle}
                  onChangeText={setLibelle}
                  returnKeyType="done"
                  onSubmitEditing={handleCreate}
                />

                <TouchableOpacity
                  disabled={creating || !libelle.trim()}
                  onPress={handleCreate}
                  style={[
                    styles.createButton,
                    creating || !libelle.trim()
                      ? styles.createButtonDisabled
                      : null,
                  ]}
                >
                  <Text style={styles.createButtonText}>
                    {creating ? "..." : "Ajouter"}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.filterRow}>
                {["EN_COURS", "CLOTUREE", "TOUS"].map((f) => (
                  <TouchableOpacity
                    key={f}
                    style={[
                      styles.filterChip,
                      filter === f && styles.filterChipActive,
                    ]}
                    onPress={() => setFilter(f as MissionFilter)}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filter === f && styles.filterChipTextActive,
                      ]}
                    >
                      {f === "EN_COURS"
                        ? "En cours"
                        : f === "CLOTUREE"
                        ? "Terminées"
                        : "Toutes"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </TouchableWithoutFeedback>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={COLORS.primary} />
            </View>
          ) : (
            <FlatList
              data={missionsFiltrees}
              keyExtractor={(item) => item.id}
              renderItem={renderMission}
              contentContainerStyle={styles.listContent}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
            />
          )}
        </KeyboardAvoidingView>
      </View>
    </View>
  );
}

/* =======================
   STYLES
======================= */

const styles = StyleSheet.create({
  safeRoot: { flex: 1, backgroundColor: COLORS.primary },
  root: { flex: 1, backgroundColor: COLORS.background },

  /* Header */
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    ...baseText,
    fontSize: 26,
    fontWeight: "600",
    color: "#FF6B35",
  },
  headerSubtitle: {
    ...baseText,
    fontSize: 18,
    fontWeight: "600",
    color: "#E8F1F5",
    marginTop: 6,
  },
  logoWrapper: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  logo: {
    width: 30,
    height: 30,
    tintColor: "#E8F1F5",
  },

  /* Content */
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  screenTitle: {
    ...baseText,
    fontSize: 22,
    fontWeight: "700",
    color: COLORS.titleText,
  },
  screenSubtitle: {
    ...baseText,
    fontSize: 14,
    color: COLORS.titleText,
    marginBottom: 16,
  },

  /* Create */
  createRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  createInput: {
    ...baseText,
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: "#fff",
    marginRight: 8,
  },
  createButton: {
    backgroundColor: COLORS.addButton,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  createButtonDisabled: {
    backgroundColor: "#FFB896",
  },
  createButtonText: {
    ...baseText,
    color: "#fff",
    fontWeight: "600",
  },

  /* Filters */
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#FFFFFF",
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterChipText: {
    ...baseText,
    fontSize: 12,
    color: COLORS.text,
  },
  filterChipTextActive: {
    color: "#FFFFFF",
    fontWeight: "600",
  },

  /* List */
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
  },
  listContent: {
    paddingBottom: 32,
  },

  /* Card */
  card: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  cardTitle: {
    ...baseText,
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    marginRight: 8,
  },
  cardTitleInput: {
    ...baseText,
    flex: 1,
    fontSize: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 2,
    marginRight: 8,
  },
  statusBadge: {
    width: 120,
    height: 28,
    borderRadius: 6,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFF",
  },
  statusBadgeText: {
    ...baseText,
    fontSize: 12,
    fontWeight: "600",
  },
  cardActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    flexWrap: "wrap",
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  deleteButton: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.danger,
  },
  actionButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  secondaryButton: {
    backgroundColor: "#FFFFFF",
    borderColor: COLORS.border,
  },
  saveButton: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary + "10",
  },
  actionButtonTextSecondary: {
    ...baseText,
    fontSize: 12,
    color: COLORS.text,
  },
  actionButtonTextPrimary: {
    ...baseText,
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: "600",
  },
});
