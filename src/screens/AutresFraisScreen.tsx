// src/screens/AutresFraisScreen.tsx
import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
  Image,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { AntDesign, Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useNavigation } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AutreFrais,
  AutreFraisStatus,
  createAutreFrais,
  deleteAutreFrais,
  fetchAutresFrais,
  updateAutreFrais,
} from "../autresFrais/autresFraisService";
import { Mission, fetchMissions } from "../missions/missionsService";

const COLORS = {
  background: "#E8F1F5",
  header: "#1A3A52",
  headerText: "#FF6B35",
  titleText: "#2D5F7E",

  cardEnregistreBg: "#FFE1D7",
  cardEnregistreText: "#9A2900",

  cardSoumisBg: "#FFE8D7",
  cardSoumisText: "#9A4500",

  cardApprouveBg: "#F3F3CE",
  cardApprouveText: "#6B7D00",

  cardPayeBg: "#CEF3D7",
  cardPayeText: "#1E7D34",

  border: "#D0D7E2",
  muted: "#6B7B93",
  white: "#FFFFFF",
};

type FilterType = "ENREGISTRE" | "SOUMIS" | "APPROUVE" | "PAYE" | "TOUS";

const baseText: any = { fontFamily: "Inter" };

function sortFrais(list: AutreFrais[]): AutreFrais[] {
  const statusOrder: Record<AutreFraisStatus, number> = {
    ENREGISTRE: 1,
    SOUMIS: 2,
    APPROUVE: 3,
    PAYE: 4,
  };

  return [...list].sort((a, b) => {
    const sa = statusOrder[a.statut] ?? 999;
    const sb = statusOrder[b.statut] ?? 999;
    if (sa !== sb) return sa - sb;

    const ta = a.date?.getTime?.() ?? 0;
    const tb = b.date?.getTime?.() ?? 0;
    return tb - ta;
  });
}

/* =======================
   HEADER HYBRID (copié EXACTEMENT de FraisBoucheScreen)
   (dédié pour ne pas impacter le header de la modale)
======================= */
function AutresFraisHeader() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.headerHybrid]}>
      <View style={styles.headerRowHybrid}>
        <View>
          <Text style={styles.headerTitleHybrid}>SASU – Notes de frais</Text>
          <Text style={styles.headerSubtitleHybrid}>Gestion des autres frais</Text>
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

export default function AutresFraisScreen() {
  const navigation = useNavigation();

  const [frais, setFrais] = useState<AutreFrais[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterType>("ENREGISTRE");

  const [missions, setMissions] = useState<Mission[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // ✅ overlay "upload/saving"
  const [isSaving, setIsSaving] = useState(false);

  // champs formulaire
  const [formDate, setFormDate] = useState<Date>(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDate, setTempDate] = useState<Date>(new Date());

  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [selectedMissionLabel, setSelectedMissionLabel] = useState("");

  const [motif, setMotif] = useState("");
  const [montantHt, setMontantHt] = useState("");
  const [montantTva, setMontantTva] = useState("");
  const [montantTtc, setMontantTtc] = useState("");

  // Justificatifs : URLs déjà en base + nouvelles URIs locales (ImagePicker)
  const [justifRemoteUrls, setJustifRemoteUrls] = useState<string[]>([]);
  const [justifLocalUris, setJustifLocalUris] = useState<string[]>([]);

  // Modale preview (zoom + navigation)
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewUris, setPreviewUris] = useState<string[]>([]);
  const [previewIndex, setPreviewIndex] = useState(0);

  useEffect(() => {
    loadData();
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  async function loadData() {
    setLoading(true);
    try {
      const [fraisList, missionsAll] = await Promise.all([fetchAutresFrais(), fetchMissions()]);

      setFrais(sortFrais(fraisList));

      const missionsEnCours = missionsAll.filter((m) => m.statut === "EN_COURS");
      const sortedMissions = [...missionsEnCours].sort((a, b) => {
        const ta = a.dateCreation ? a.dateCreation.getTime() : 0;
        const tb = b.dateCreation ? b.dateCreation.getTime() : 0;
        return tb - ta;
      });

      setMissions(sortedMissions);

      if (sortedMissions.length > 0) {
        setSelectedMissionId(sortedMissions[0].id);
        setSelectedMissionLabel(sortedMissions[0].libelle);
      } else {
        setSelectedMissionId(null);
        setSelectedMissionLabel("");
      }
    } catch (e) {
      console.error("Erreur loadData autres frais", e);
      Alert.alert("Erreur", "Impossible de charger les autres frais.");
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    const now = new Date();
    setFormDate(now);
    setTempDate(now);
    setMotif("");
    setMontantHt("");
    setMontantTva("");
    setMontantTtc("");
    setEditingId(null);
    setJustifRemoteUrls([]);
    setJustifLocalUris([]);

    if (missions.length > 0) {
      setSelectedMissionId(missions[0].id);
      setSelectedMissionLabel(missions[0].libelle);
    } else {
      setSelectedMissionId(null);
      setSelectedMissionLabel("");
    }
  }

  function openCreateModal() {
    resetForm();
    setIsCreating(true);
  }

  function openEditModal(item: AutreFrais) {
    setEditingId(item.id);
    setFormDate(item.date);
    setTempDate(item.date);
    setMotif(item.motif);
    setMontantHt(String(item.montantHt ?? 0).replace(".", ","));
    setMontantTva(String(item.montantTva ?? 0).replace(".", ","));
    setMontantTtc(String(item.montantTtc ?? 0).replace(".", ","));
    setSelectedMissionId(item.missionId);
    setSelectedMissionLabel(item.missionLibelle);

    setJustifRemoteUrls(item.justificatifsUrls ?? []);
    setJustifLocalUris([]);
    setIsCreating(true);
  }

  function closeModal() {
    if (isSaving) return;

    setIsCreating(false);
    setEditingId(null);
    setShowDatePicker(false);
    setJustifRemoteUrls([]);
    setJustifLocalUris([]);
  }

  function parseMontant(value: string): number {
    const normalized = value.replace(/\s/g, "").replace(",", ".");
    const n = parseFloat(normalized);
    return isNaN(n) ? 0 : n;
  }

  async function handleSave() {
    if (!selectedMissionId || !selectedMissionLabel) {
      Alert.alert("Mission", "Veuillez choisir une mission.");
      return;
    }
    if (!motif.trim()) {
      Alert.alert("Motif", "Veuillez saisir un motif.");
      return;
    }

    const ht = parseMontant(montantHt);
    const tva = parseMontant(montantTva);
    const ttcInput = montantTtc.trim() ? parseMontant(montantTtc) : 0;
    const ttc = ttcInput > 0 ? ttcInput : +(ht + tva).toFixed(2);

    // si on a pris de nouvelles photos, on remplace les justificatifs en base
    const justificatifsUrisForUpdate = justifLocalUris.length > 0 ? justifLocalUris : undefined;

    try {
      setIsSaving(true);

      if (editingId) {
        await updateAutreFrais(editingId, {
          date: formDate,
          missionId: selectedMissionId,
          missionLibelle: selectedMissionLabel,
          motif: motif.trim(),
          montantHt: ht,
          montantTva: tva,
          montantTtc: ttc,
          justificatifsUris: justificatifsUrisForUpdate,
        });
      } else {
        await createAutreFrais({
          date: formDate,
          missionId: selectedMissionId,
          missionLibelle: selectedMissionLabel,
          motif: motif.trim(),
          montantHt: ht,
          montantTva: tva,
          montantTtc: ttc,
          justificatifsUris: justifLocalUris,
        });
      }

      setIsCreating(false);
      setEditingId(null);
      setShowDatePicker(false);
      setJustifRemoteUrls([]);
      setJustifLocalUris([]);

      await loadData();
    } catch (e) {
      console.error("Erreur save autre frais", e);
      Alert.alert("Erreur", "Impossible d'enregistrer ce frais.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(item: AutreFrais) {
    Alert.alert("Supprimer ce frais", `Voulez-vous supprimer le frais "${item.motif}" ?`, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteAutreFrais(item.id);
            await loadData();
          } catch (e) {
            console.error("Erreur delete autre frais", e);
            Alert.alert("Erreur", "Impossible de supprimer ce frais.");
          }
        },
      },
    ]);
  }

  function formatDate(d: Date) {
    return d.toLocaleDateString("fr-FR");
  }

  function formatAmount(n: number) {
    return `${n.toFixed(2).replace(".", ",")} €`;
  }

  const filteredFrais = useMemo(() => {
    return frais.filter((f) => (filter === "TOUS" ? true : f.statut === filter));
  }, [frais, filter]);

  // ---------- Justificatifs (photo) ----------
  async function askCameraPermissions() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission refusée",
        "La permission d'accéder à la caméra est nécessaire pour prendre le justificatif en photo."
      );
      return false;
    }
    return true;
  }

  async function handleTakeJustifPhoto() {
    const ok = await askCameraPermissions();
    if (!ok) return;

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 0.7,
    });

    if (!result.canceled && result.assets?.length > 0) {
      const uri = result.assets[0].uri;
      setJustifLocalUris((prev) => [...prev, uri]);
    }
  }

  // ---------- Preview justificatifs ----------
  function openPreview(item: AutreFrais) {
    const urls = item.justificatifsUrls ?? [];
    if (!urls.length) {
      Alert.alert("Aucun justificatif", "Aucune image enregistrée.");
      return;
    }
    setPreviewUris(urls);
    setPreviewIndex(0);
    setPreviewVisible(true);
  }

  function closePreview() {
    setPreviewVisible(false);
    setPreviewUris([]);
    setPreviewIndex(0);
  }

  const renderItem = ({ item }: { item: AutreFrais }) => {
    let bgColor = COLORS.cardEnregistreBg;
    let textColor = COLORS.cardEnregistreText;

    switch (item.statut) {
      case "SOUMIS":
        bgColor = COLORS.cardSoumisBg;
        textColor = COLORS.cardSoumisText;
        break;
      case "APPROUVE":
        bgColor = COLORS.cardApprouveBg;
        textColor = COLORS.cardApprouveText;
        break;
      case "PAYE":
        bgColor = COLORS.cardPayeBg;
        textColor = COLORS.cardPayeText;
        break;
      default:
        bgColor = COLORS.cardEnregistreBg;
        textColor = COLORS.cardEnregistreText;
    }

    const hasImages = (item.justificatifsUrls ?? []).length > 0;

    const statutLabel =
      item.statut === "ENREGISTRE"
        ? "Enregistré"
        : item.statut === "SOUMIS"
        ? "Soumis"
        : item.statut === "APPROUVE"
        ? "Approuvé"
        : "Payé";

    const isEnregistre = item.statut === "ENREGISTRE";

    return (
      <View style={[styles.card, { backgroundColor: bgColor, borderColor: textColor }]}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: textColor }]}>
              {item.missionLibelle || "Mission inconnue"}
            </Text>
            <Text style={[styles.cardSubtitle, { color: textColor }]}>
              {formatDate(item.date)} • {item.motif}
            </Text>
          </View>

          <View style={[styles.statusBadge, { borderColor: textColor }]}>
            <Text style={[styles.statusBadgeText, { color: textColor }]}>{statutLabel}</Text>
          </View>
        </View>

        <View style={styles.cardRow}>
          <Text style={[styles.cardLabel, { color: textColor }]}>Montant HT :</Text>
          <Text style={[styles.cardValue, { color: textColor }]}>{formatAmount(item.montantHt)}</Text>
        </View>
        <View style={styles.cardRow}>
          <Text style={[styles.cardLabel, { color: textColor }]}>TVA :</Text>
          <Text style={[styles.cardValue, { color: textColor }]}>{formatAmount(item.montantTva)}</Text>
        </View>
        <View style={styles.cardRow}>
          <Text style={[styles.cardLabel, { color: textColor }]}>Total TTC :</Text>
          <Text style={[styles.cardValue, { color: textColor }]}>{formatAmount(item.montantTtc)}</Text>
        </View>

        <View style={styles.cardActions}>
          {hasImages && (
            <TouchableOpacity
              style={[
                styles.iconButton,
                styles.secondaryButton,
                { borderColor: textColor, backgroundColor: "#FFFFFF" },
              ]}
              onPress={() => openPreview(item)}
            >
              <Feather name="eye" size={18} color={textColor} />
            </TouchableOpacity>
          )}

          {isEnregistre && (
            <>
              <TouchableOpacity
                style={[
                  styles.iconButton,
                  styles.secondaryButton,
                  { borderColor: textColor, backgroundColor: "#FFFFFF" },
                ]}
                onPress={() => openEditModal(item)}
              >
                <AntDesign name="edit" size={18} color={textColor} />
              </TouchableOpacity>

              <TouchableOpacity style={[styles.iconButton, styles.deleteButton]} onPress={() => handleDelete(item)}>
                <AntDesign name="delete" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  };

  const totalJustifPages = justifRemoteUrls.length + justifLocalUris.length;
  const previewJustifUris = [...justifRemoteUrls, ...justifLocalUris];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.root}>
        {/* ✅ HEADER HYBRID (copié de FraisBoucheScreen) */}
        <AutresFraisHeader />

        <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Text style={styles.screenTitle}>Autres frais</Text>
          <Text style={styles.screenSubtitle}>Créez, mettez à jour et suivez vos autres frais.</Text>

          <TouchableOpacity style={styles.createButton} onPress={openCreateModal}>
            <Text style={styles.createButtonText}>Créer un nouveau autre frais</Text>
          </TouchableOpacity>

          <View style={styles.filterRow}>
            {(["ENREGISTRE", "SOUMIS", "APPROUVE", "PAYE", "TOUS"] as FilterType[]).map((f) => {
              const isActive = filter === f;
              const label =
                f === "ENREGISTRE"
                  ? "Enregistrés"
                  : f === "SOUMIS"
                  ? "Soumis"
                  : f === "APPROUVE"
                  ? "Approuvés"
                  : f === "PAYE"
                  ? "Payés"
                  : "Tous";

              return (
                <TouchableOpacity
                  key={f}
                  style={[styles.filterChip, isActive && styles.filterChipActive]}
                  onPress={() => setFilter(f)}
                >
                  <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={COLORS.header} />
            </View>
          ) : (
            <FlatList
              data={filteredFrais}
              keyExtractor={(item) => item.id}
              renderItem={renderItem}
              contentContainerStyle={filteredFrais.length === 0 ? styles.emptyList : styles.listContent}
              ListEmptyComponent={<Text style={styles.emptyText}>Aucun autre frais pour le moment.</Text>}
            />
          )}
        </KeyboardAvoidingView>
      </View>

      {/* MODALE PREVIEW (zoom + navigation) */}
      <Modal visible={previewVisible} animationType="slide" onRequestClose={closePreview}>
        <SafeAreaView style={styles.safe}>
          <View style={styles.root}>
            <View style={styles.header}>
              <View style={styles.headerIconBtn} />
              <Text style={styles.headerTitle}>Justificatif</Text>
              <View style={styles.headerIconBtn} />
            </View>

            <View style={styles.previewModalContent}>
              {previewUris.length === 0 ? (
                <Text style={styles.emptyText}>Aucune image à afficher.</Text>
              ) : (
                <>
                  <ScrollView
                    style={styles.previewZoomScroll}
                    contentContainerStyle={styles.previewZoomContent}
                    minimumZoomScale={1}
                    maximumZoomScale={4}
                    centerContent
                  >
                    <Image source={{ uri: previewUris[previewIndex] }} style={styles.previewImage} resizeMode="contain" />
                  </ScrollView>

                  {previewUris.length > 1 && (
                    <View style={styles.previewPagerRow}>
                      <TouchableOpacity
                        style={[styles.previewPagerButton, previewIndex === 0 && styles.previewPagerButtonDisabled]}
                        disabled={previewIndex === 0}
                        onPress={() => setPreviewIndex((idx) => (idx > 0 ? idx - 1 : idx))}
                      >
                        <Text
                          style={[
                            styles.previewPagerButtonText,
                            previewIndex === 0 && styles.previewPagerButtonTextDisabled,
                          ]}
                        >
                          ← Précédente
                        </Text>
                      </TouchableOpacity>

                      <Text style={styles.previewPagerLabel}>
                        Page {previewIndex + 1} / {previewUris.length}
                      </Text>

                      <TouchableOpacity
                        style={[
                          styles.previewPagerButton,
                          previewIndex === previewUris.length - 1 && styles.previewPagerButtonDisabled,
                        ]}
                        disabled={previewIndex === previewUris.length - 1}
                        onPress={() => setPreviewIndex((idx) => (idx < previewUris.length - 1 ? idx + 1 : idx))}
                      >
                        <Text
                          style={[
                            styles.previewPagerButtonText,
                            previewIndex === previewUris.length - 1 && styles.previewPagerButtonTextDisabled,
                          ]}
                        >
                          Suivante →
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              )}
            </View>

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity style={[styles.modalButton, styles.modalSaveButton]} onPress={closePreview}>
                <Text style={styles.modalSaveText}>Fermer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </Modal>

      {/* MODAL CREATION / EDITION */}
      <Modal visible={isCreating} animationType="slide" onRequestClose={closeModal} presentationStyle="fullScreen">
        <SafeAreaView style={styles.safe}>
          <View style={styles.root}>
            <View style={styles.header}>
              <View style={styles.headerIconBtn} />
              <Text style={styles.headerTitle}>{editingId ? "Modifier un autre frais" : "Nouvel autre frais"}</Text>
              <View style={styles.headerIconBtn} />
            </View>

            <KeyboardAvoidingView style={styles.modalContainer} behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <ScrollView contentContainerStyle={styles.modalContent}>
                  <Text style={styles.modalSectionTitle}>Date du frais</Text>
                  <View style={styles.dateButtonsRow}>
                    <TouchableOpacity
                      style={styles.dateChip}
                      onPress={() => {
                        const d = new Date();
                        setFormDate(d);
                        setTempDate(d);
                        setShowDatePicker(false);
                      }}
                      disabled={isSaving}
                    >
                      <Text style={styles.dateChipText}>Aujourd&apos;hui</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.dateChip}
                      onPress={() => {
                        const d = new Date();
                        d.setDate(d.getDate() - 1);
                        setFormDate(d);
                        setTempDate(d);
                        setShowDatePicker(false);
                      }}
                      disabled={isSaving}
                    >
                      <Text style={styles.dateChipText}>Hier</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.dateChip}
                      onPress={() => {
                        setTempDate(formDate);
                        setShowDatePicker(true);
                      }}
                      disabled={isSaving}
                    >
                      <Text style={styles.dateChipText}>Autre date…</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.selectedDateText}>Date sélectionnée : {formatDate(formDate)}</Text>

                  {showDatePicker && (
                    <View style={styles.datePickerInline}>
                      {/* @ts-ignore iOS-only props */}
                      <DateTimePicker
                        value={tempDate}
                        mode="date"
                        display={Platform.OS === "ios" ? "inline" : "default"}
                        themeVariant="light"
                        style={Platform.OS === "ios" ? { height: 320, alignSelf: "stretch" } : undefined}
                        onChange={(event, date) => {
                          if (Platform.OS === "android") {
                            setShowDatePicker(false);
                            if (date) {
                              setFormDate(date);
                              setTempDate(date);
                            }
                          } else {
                            if (date) setTempDate(date);
                          }
                        }}
                      />

                      {Platform.OS === "ios" && (
                        <View style={styles.datePickerButtonsRow}>
                          <TouchableOpacity
                            style={[styles.modalButtonSmall, styles.modalCancelButton]}
                            onPress={() => setShowDatePicker(false)}
                            disabled={isSaving}
                          >
                            <Text style={styles.modalCancelText}>Annuler</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.modalButtonSmall, styles.modalSaveButton]}
                            onPress={() => {
                              setFormDate(tempDate);
                              setShowDatePicker(false);
                            }}
                            disabled={isSaving}
                          >
                            <Text style={styles.modalSaveText}>Valider</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  )}

                  <Text style={styles.modalSectionTitle}>Mission</Text>

                  {/* ✅ une seule ligne + scroll horizontal */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.missionsRowH}>
                    {missions.map((m) => {
                      const isSelected = selectedMissionId === m.id;
                      return (
                        <TouchableOpacity
                          key={m.id}
                          style={[styles.missionChip, isSelected && styles.missionChipActive]}
                          onPress={() => {
                            setSelectedMissionId(m.id);
                            setSelectedMissionLabel(m.libelle);
                          }}
                          disabled={isSaving}
                        >
                          <Text style={[styles.missionChipText, isSelected && styles.missionChipTextActive]}>
                            {m.libelle}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    {missions.length === 0 && <Text style={styles.emptyText}>Aucune mission en cours.</Text>}
                  </ScrollView>

                  <Text style={styles.modalSectionTitle}>Motif</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Ex : péage, parking, fournitures…"
                    placeholderTextColor={COLORS.muted}
                    value={motif}
                    onChangeText={setMotif}
                    editable={!isSaving}
                  />

                  <Text style={styles.modalSectionTitle}>Montants</Text>

                  {/* ✅ HT + TVA + TTC sur une seule ligne */}
                  <View style={styles.amountRow3}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.amountLabel}>HT</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="decimal-pad"
                        placeholder="40,00"
                        placeholderTextColor={COLORS.muted}
                        value={montantHt}
                        onChangeText={setMontantHt}
                        editable={!isSaving}
                      />
                    </View>

                    <View style={{ flex: 1, marginHorizontal: 4 }}>
                      <Text style={styles.amountLabel}>TVA</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="decimal-pad"
                        placeholder="8,00"
                        placeholderTextColor={COLORS.muted}
                        value={montantTva}
                        onChangeText={setMontantTva}
                        editable={!isSaving}
                      />
                    </View>

                    <View style={{ flex: 1, marginLeft: 8 }}>
                      <Text style={styles.amountLabel}>TTC</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="decimal-pad"
                        placeholder="HT+TVA"
                        placeholderTextColor={COLORS.muted}
                        value={montantTtc}
                        onChangeText={setMontantTtc}
                        editable={!isSaving}
                      />
                    </View>
                  </View>

                  <Text style={styles.modalSectionTitle}>Justificatifs</Text>
                  <Text style={styles.helperText}>Prenez les justificatifs en photo (1 page = 1 photo).</Text>

                  <TouchableOpacity
                    style={[
                      styles.factureButton,
                      totalJustifPages === 0 ? { backgroundColor: COLORS.header } : null,
                    ]}
                    onPress={handleTakeJustifPhoto}
                    disabled={isSaving}
                  >
                    <AntDesign name="camera" size={18} color="#FFFFFF" />
                    <Text style={styles.factureButtonText}>
                      {totalJustifPages === 0 ? "Prendre la première page" : "Prendre la page suivante"}
                    </Text>
                  </TouchableOpacity>

                  {previewJustifUris.length > 0 && (
                    <View style={styles.facturePreviewContainer}>
                      <Text style={styles.helperText}>Pages enregistrées :</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                        {previewJustifUris.map((uri, index) => (
                          <View key={`${uri}-${index}`} style={styles.factureThumbWrapper}>
                            <Image source={{ uri }} style={styles.factureThumb} resizeMode="cover" />
                            <Text style={styles.factureThumbLabel}>Page {index + 1}</Text>
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                  )}
                </ScrollView>
              </TouchableWithoutFeedback>

              <View style={styles.modalButtonsRow}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.modalCancelButton, isSaving && { opacity: 0.6 }]}
                  onPress={closeModal}
                  disabled={isSaving}
                >
                  <Text style={styles.modalCancelText}>Annuler</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, styles.modalSaveButton, isSaving && { opacity: 0.6 }]}
                  onPress={handleSave}
                  disabled={isSaving}
                >
                  <Text style={styles.modalSaveText}>Terminé</Text>
                </TouchableOpacity>
              </View>

              {/* ✅ OVERLAY "UPLOAD" */}
              {isSaving && (
                <View style={styles.savingOverlay} pointerEvents="auto">
                  <View style={styles.savingCard}>
                    <ActivityIndicator size="large" color={COLORS.headerText} />
                    <Text style={styles.savingText}>Envoi des justificatifs…</Text>
                  </View>
                </View>
              )}
            </KeyboardAvoidingView>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.header },
  root: { flex: 1, backgroundColor: COLORS.background },

  /* ✅ Header harmonisé (copié de FraisBoucheScreen) */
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

  // ✅ Header “comme FraisBouche” (pour les modales : INCHANGÉ)
  header: {
    height: 56,
    backgroundColor: COLORS.header,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  headerTitle: { ...baseText, color: COLORS.headerText, fontSize: 18, fontWeight: "700" },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  screenTitle: { ...baseText, fontSize: 22, fontWeight: "700", color: COLORS.titleText },
  screenSubtitle: { ...baseText, fontSize: 14, color: COLORS.titleText, marginBottom: 12 },

  createButton: {
    backgroundColor: "#FF6B35",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: "center",
    alignSelf: "stretch",
    marginBottom: 12,
  },
  createButtonText: { ...baseText, color: COLORS.white, fontWeight: "600" },

  filterRow: { flexDirection: "row", marginBottom: 12 },
  filterChip: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 6,
    backgroundColor: COLORS.white,
  },
  filterChipActive: { backgroundColor: COLORS.header, borderColor: COLORS.header },
  filterChipText: { ...baseText, fontSize: 12, color: COLORS.titleText },
  filterChipTextActive: { color: COLORS.white, fontWeight: "600" },

  loadingContainer: { flex: 1, justifyContent: "center" },
  listContent: { paddingBottom: 24 },
  emptyList: { paddingTop: 32, paddingBottom: 24 },
  emptyText: { ...baseText, textAlign: "center", color: COLORS.muted },

  card: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  cardTitle: { ...baseText, fontSize: 16, fontWeight: "600" },
  cardSubtitle: { ...baseText, fontSize: 13 },

  statusBadge: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  statusBadgeText: { ...baseText, fontSize: 12, fontWeight: "600" },

  cardRow: { flexDirection: "row", justifyContent: "space-between" },
  cardLabel: { ...baseText, fontSize: 13 },
  cardValue: { ...baseText, fontSize: 13, fontWeight: "600" },

  cardActions: { flexDirection: "row", justifyContent: "flex-end", marginTop: 8, gap: 8 },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    marginLeft: 8,
  },
  secondaryButton: { backgroundColor: COLORS.white, borderColor: COLORS.border },
  deleteButton: { backgroundColor: COLORS.cardEnregistreText, borderColor: COLORS.cardEnregistreText },

  modalContainer: { flex: 1, backgroundColor: COLORS.background },
  modalContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 },
  modalSectionTitle: {
    ...baseText,
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.titleText,
    marginBottom: 6,
    marginTop: 12,
  },

  dateButtonsRow: { flexDirection: "row", marginBottom: 6 },
  dateChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  dateChipText: { ...baseText, fontSize: 13 },
  selectedDateText: { ...baseText, fontSize: 13, color: COLORS.muted },

  datePickerInline: {
    marginTop: 8,
    marginBottom: 4,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 4,
  },
  datePickerButtonsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 8,
    marginTop: 4,
  },

  // ✅ missions en une ligne horizontale
  missionsRowH: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 2,
    paddingRight: 10,
  },
  missionChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    marginRight: 8,
  },
  missionChipActive: { backgroundColor: COLORS.header, borderColor: COLORS.header },
  missionChipText: { ...baseText, fontSize: 13, color: COLORS.titleText },
  missionChipTextActive: { color: COLORS.white, fontWeight: "600" },

  input: {
    ...baseText,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: COLORS.white,
  },

  // ✅ 3 montants sur une ligne
  amountRow3: { flexDirection: "row" },
  amountLabel: { ...baseText, fontSize: 13, color: COLORS.titleText, marginBottom: 4 },
  helperText: { ...baseText, fontSize: 12, color: COLORS.muted },

  modalButtonsRow: { flexDirection: "row", padding: 16, justifyContent: "space-between" },
  modalButton: { flex: 1, paddingVertical: 10, borderRadius: 999, alignItems: "center", borderWidth: 1 },
  modalButtonSmall: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: "center",
    borderWidth: 1,
    marginHorizontal: 4,
  },
  modalCancelButton: { borderColor: COLORS.border, backgroundColor: COLORS.white },
  modalSaveButton: { borderColor: "#FF6B35", backgroundColor: "#FF6B35" },
  modalCancelText: { ...baseText, color: COLORS.titleText },
  modalSaveText: { ...baseText, color: COLORS.white, fontWeight: "600" },

  factureButton: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FF6B35",
  },
  factureButtonText: { ...baseText, color: "#FFFFFF", fontWeight: "600", marginLeft: 8, fontSize: 13 },

  facturePreviewContainer: { marginTop: 8 },
  factureThumbWrapper: { marginRight: 8, alignItems: "center" },
  factureThumb: { width: 80, height: 80, borderRadius: 8, backgroundColor: "#DDD" },
  factureThumbLabel: { ...baseText, fontSize: 11, color: COLORS.muted, marginTop: 4 },

  previewModalContent: { flex: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },
  previewZoomScroll: { flex: 1 },
  previewZoomContent: { flexGrow: 1, justifyContent: "center", alignItems: "center" },
  previewImage: { width: "100%", height: 400, borderRadius: 12, backgroundColor: "#000000" },

  previewPagerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12 },
  previewPagerButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  previewPagerButtonDisabled: { backgroundColor: "#F3F4F6", borderColor: "#E5E7EB" },
  previewPagerButtonText: { ...baseText, fontSize: 13, color: COLORS.titleText },
  previewPagerButtonTextDisabled: { color: COLORS.muted },
  previewPagerLabel: { ...baseText, fontSize: 13, color: COLORS.titleText },

  // ✅ Saving overlay (moderne, non destructif)
  savingOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.25)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  savingCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E7EDF5",

    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  savingText: {
    ...baseText,
    marginTop: 12,
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.titleText,
    textAlign: "center",
  },
});
