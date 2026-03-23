// src/screens/FraisBoucheScreen.tsx
import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  Alert,
  Image,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "@react-navigation/native";

import { db } from "../firebase/firebaseConfig";
import { collection, getDocs, query, where } from "firebase/firestore";

import {
  FraisBouche,
  fetchFraisBouche,
  createFraisBouche,
  deleteFraisBouche,
  updateFraisBouche,
} from "../fraisBouche/fraisBoucheService";
import { Mission } from "../missions/missionsService";

type FilterType = "ENREGISTRE" | "SOUMIS" | "APPROUVE" | "PAYE" | "TOUS";

const COLORS = {
  background: "#E8F1F5",
  primary: "#1A3A52",
  accent: "#FF6B35",
  muted: "#6B7B93",
  border: "#D0D7E2",
  text: "#102A43",

  enregistre_bg: "#FFE1D7",
  enregistre_text: "#9A2900",

  soumis_bg: "#FFE8D7",
  soumis_text: "#9A4500",

  approuve_bg: "#F3F3CE",
  approuve_text: "#6B7D00",

  paye_bg: "#CEF3D7",
  paye_text: "#1E7D34",
};

const baseText: any = { fontFamily: "Inter" };

function isDisplayableUri(uri?: string | null): uri is string {
  if (!uri) return false;
  return (
    uri.startsWith("file:") ||
    uri.startsWith("content:") ||
    uri.startsWith("ph://") ||
    uri.startsWith("http://") ||
    uri.startsWith("https://")
  );
}

function parseNumber(value: string): number {
  if (!value) return 0;
  const v = value.replace(",", ".").replace(/\s/g, "");
  const n = Number(v);
  return isNaN(n) ? 0 : n;
}

/* =======================
   HEADER (IDENTIQUE DEPLACEMENTS)
   (dédié pour ne pas impacter le header de la modale)
======================= */
function FraisBoucheHeader() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.headerHybrid]}>
      <View style={styles.headerRowHybrid}>
        <View>
          <Text style={styles.headerTitleHybrid}>SASU – Notes de frais</Text>
          <Text style={styles.headerSubtitleHybrid}>Gestion des frais de bouche</Text>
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

export default function FraisBoucheScreen() {
  const [loading, setLoading] = useState(true);
  const [frais, setFrais] = useState<FraisBouche[]>([]);
  const [filter, setFilter] = useState<FilterType>("ENREGISTRE");

  const [missionsEnCours, setMissionsEnCours] = useState<Mission[]>([]);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingFrais, setEditingFrais] = useState<FraisBouche | null>(null);

  // ✅ Overlay “upload/save”
  const [saving, setSaving] = useState(false);
  const savingLabel = editingFrais ? "Mise à jour en cours…" : "Enregistrement en cours…";

  // --- Formulaire ---
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [dateFrais, setDateFrais] = useState<Date>(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDate, setTempDate] = useState<Date | null>(null);

  // ✅ nouveau modèle : 2 justificatifs max (recto/verso) stockés en URLs https
  // On garde en state des URIs “affichables” (local ou https). Le service upload si local.
  const [rectoUri, setRectoUri] = useState<string | null>(null);
  const [versoUri, setVersoUri] = useState<string | null>(null);

  const [montantHt, setMontantHt] = useState<string>("");
  const [montantTva, setMontantTva] = useState<string>("");
  const [montantTtc, setMontantTtc] = useState<string>("");

  const [participantsRaw, setParticipantsRaw] = useState<string>("");

  // 👁️ Modale preview justificatifs
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewUris, setPreviewUris] = useState<string[]>([]);
  const [previewIndex, setPreviewIndex] = useState(0);

  const loadFrais = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchFraisBouche();
      setFrais(data);
    } catch (e) {
      console.error("Erreur fetchFraisBouche", e);
      Alert.alert("Erreur", "Impossible de charger les frais de bouche.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMissionsEnCours = useCallback(async () => {
    try {
      const ref = collection(db, "missions");
      const q = query(ref, where("statut", "==", "EN_COURS"));
      const snap = await getDocs(q);

      const list: Mission[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as any;
        list.push({
          id: docSnap.id,
          libelle: d.libelle ?? "",
          statut: d.statut ?? "EN_COURS",
          dateCreation: d.dateCreation?.toDate?.() ?? null,
          dateMaj: d.dateMaj?.toDate?.() ?? null,
        });
      });

      list.sort((a, b) => {
        const ta = a.dateCreation ? a.dateCreation.getTime() : 0;
        const tb = b.dateCreation ? b.dateCreation.getTime() : 0;
        return tb - ta;
      });

      setMissionsEnCours(list);
    } catch (e) {
      console.error("Erreur loadMissionsEnCours", e);
      setMissionsEnCours([]);
    }
  }, []);

  useEffect(() => {
    loadFrais();
    loadMissionsEnCours();
  }, [loadFrais, loadMissionsEnCours]);

  useFocusEffect(
    useCallback(() => {
      loadFrais();
    }, [loadFrais])
  );

  const fraisFiltres = useMemo(() => {
    if (filter === "TOUS") return frais;
    return frais.filter((f) => f.statut === filter);
  }, [frais, filter]);

  function formatDate(d: Date) {
    return d.toLocaleDateString("fr-FR");
  }

  function openDatePicker() {
    setTempDate(dateFrais);
    setShowDatePicker(true);
  }

  function setDateAujourdHui() {
    const d = new Date();
    setDateFrais(d);
    setTempDate(d);
    setShowDatePicker(false);
  }

  function setDateHier() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    setDateFrais(d);
    setTempDate(d);
    setShowDatePicker(false);
  }

  async function askCameraPermissions() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission refusée", "La caméra est nécessaire.");
      return false;
    }
    return true;
  }

  async function takePhoto(setter: (uri: string) => void) {
    const ok = await askCameraPermissions();
    if (!ok) return;

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 0.7,
    });

    if (!result.canceled && result.assets?.length > 0) {
      setter(result.assets[0].uri);
    }
  }

  function resetForm() {
    setSelectedMissionId(null);
    const now = new Date();
    setDateFrais(now);
    setRectoUri(null);
    setVersoUri(null);
    setMontantHt("");
    setMontantTva("");
    setMontantTtc("");
    setParticipantsRaw("");
    setTempDate(now);
    setShowDatePicker(false);
    setEditingFrais(null);
  }

  function openCreateModal() {
    resetForm();
    setModalVisible(true);
  }

  function openEditModal(item: FraisBouche) {
    setEditingFrais(item);
    setSelectedMissionId(item.missionId);
    setDateFrais(item.date);

    // ✅ nouveau champ
    const justifs = Array.isArray(item.justificatifsUrls) ? item.justificatifsUrls : [];
    setRectoUri(justifs[0] ?? null);
    setVersoUri(justifs[1] ?? null);

    setMontantHt(item.montantHt > 0 ? item.montantHt.toFixed(2).replace(".", ",") : "");
    setMontantTva(item.montantTva > 0 ? item.montantTva.toFixed(2).replace(".", ",") : "");
    setMontantTtc(item.montantTtc > 0 ? item.montantTtc.toFixed(2).replace(".", ",") : "");

    setParticipantsRaw((item.participants ?? []).join("\n"));
    setTempDate(item.date);
    setShowDatePicker(false);
    setModalVisible(true);
  }

  function closeModal() {
    if (saving) return; // évite de fermer pendant upload
    setModalVisible(false);
    setEditingFrais(null);
    setShowDatePicker(false);
  }

  async function handleSave() {
    if (saving) return;

    try {
      if (!selectedMissionId) {
        Alert.alert("Mission", "Sélectionne une mission.");
        return;
      }
      const mission = missionsEnCours.find((m) => m.id === selectedMissionId);
      if (!mission) {
        Alert.alert("Mission", "Mission introuvable.");
        return;
      }

      const ht = parseNumber(montantHt);
      const tva = parseNumber(montantTva);
      let ttc = parseNumber(montantTtc);

      if (ttc <= 0 && (ht > 0 || tva > 0)) ttc = ht + tva;
      if (ttc <= 0) {
        Alert.alert("Montant", "Le montant TTC doit être renseigné (directement ou via HT + TVA).");
        return;
      }

      const participantsList = participantsRaw
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      // ✅ contrôle participants non vide
      if (participantsList.length === 0) {
        Alert.alert("Participants", "Vous devez indiquer les participants pour pouvoir valider");
        return;
      }

      const justificatifsUris = [rectoUri, versoUri].filter((u): u is string => !!u);

      const payload = {
        date: dateFrais,
        missionId: mission.id,
        missionLibelle: mission.libelle,
        montantHt: ht,
        montantTva: tva,
        montantTtc: ttc,
        nbParticipants: participantsList.length,
        participants: participantsList,
        justificatifsUris, // <= local ou https, le service gère l’upload si besoin
      };

      setSaving(true);

      if (!editingFrais) {
        await createFraisBouche(payload);
      } else {
        await updateFraisBouche(editingFrais.id, payload);
      }

      closeModal();
      await loadFrais();

      Alert.alert("Succès", editingFrais ? "Frais de bouche mis à jour." : "Frais de bouche enregistré.");
    } catch (e) {
      console.error("Erreur create/update FraisBouche", e);
      Alert.alert("Erreur", "Impossible d'enregistrer ce frais de bouche pour le moment.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: FraisBouche) {
    if (saving) return;
    Alert.alert("Supprimer", "Supprimer ce frais de bouche ?", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteFraisBouche(item.id);
            await loadFrais();
          } catch (e) {
            console.error("Erreur deleteFraisBouche", e);
            Alert.alert("Erreur", "Impossible de supprimer ce frais de bouche.");
          }
        },
      },
    ]);
  }

  function openPreview(item: FraisBouche) {
    const urls = (item.justificatifsUrls ?? []).filter(isDisplayableUri);
    if (urls.length === 0) {
      Alert.alert("Aucun justificatif", "Aucune image affichable pour ce frais.");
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

  const renderFrais = ({ item }: { item: FraisBouche }) => {
    let bgColor = COLORS.enregistre_bg;
    let textColor = COLORS.enregistre_text;
    let label = "Enregistré";

    switch (item.statut) {
      case "SOUMIS":
        bgColor = COLORS.soumis_bg;
        textColor = COLORS.soumis_text;
        label = "Soumis";
        break;
      case "APPROUVE":
        bgColor = COLORS.approuve_bg;
        textColor = COLORS.approuve_text;
        label = "Approuvé";
        break;
      case "PAYE":
        bgColor = COLORS.paye_bg;
        textColor = COLORS.paye_text;
        label = "Payé";
        break;
      default:
        break;
    }

    const isEnregistre = item.statut === "ENREGISTRE";
    const hasJustifs = (item.justificatifsUrls ?? []).some((u) => isDisplayableUri(u));

    return (
      <View style={[styles.card, { backgroundColor: bgColor, borderColor: textColor}]}>
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: textColor }]}>{item.missionLibelle}</Text>
          <View style={[styles.statusBadge, { borderColor: textColor, backgroundColor: "#FFFFFF" }]}>
            <Text style={[styles.statusBadgeText, { color: textColor }]}>{label}</Text>
          </View>
        </View>

        <Text style={[styles.cardLine, { color: textColor }]}>Date : {formatDate(item.date)}</Text>
        <Text style={[styles.cardLine, { color: textColor }]}>
          Montant TTC : {item.montantTtc.toFixed(2).replace(".", ",")} €
        </Text>

        {item.montantHt > 0 && (
          <Text style={[styles.cardLine, { color: textColor }]}>
            HT : {item.montantHt.toFixed(2).replace(".", ",")} € – TVA :{" "}
            {item.montantTva.toFixed(2).replace(".", ",")} €
          </Text>
        )}

        <Text style={[styles.cardLine, { color: textColor }]}>Participants : {item.nbParticipants}</Text>
        {item.participants.length > 0 && (
          <Text style={[styles.cardLine, { color: textColor }]}>{item.participants.join(", ")}</Text>
        )}

        {(hasJustifs || isEnregistre) && (
          <View style={styles.cardActions}>
            {hasJustifs && (
              <TouchableOpacity
                style={[styles.iconButton, { borderColor: textColor, backgroundColor: "#FFFFFF" }]}
                onPress={() => openPreview(item)}
              >
                <Feather name="eye" size={18} color={textColor} />
              </TouchableOpacity>
            )}

            {isEnregistre && (
              <>
                <TouchableOpacity
                  style={[styles.iconButton, { borderColor: textColor, backgroundColor: "#FFFFFF" }]}
                  onPress={() => openEditModal(item)}
                >
                  <Feather name="edit-3" size={18} color={textColor} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.iconButton, { borderColor: textColor, backgroundColor: textColor }]}
                  onPress={() => handleDelete(item)}
                >
                  <Feather name="trash-2" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.safeArea}>
      <View style={styles.root}>
        {/* ✅ Header harmonisé (comme Deplacements) */}
        <FraisBoucheHeader />

        <View style={styles.container}>
          <Text style={styles.screenTitle}>Frais de bouche</Text>
          <Text style={styles.screenSubtitle}>Gérez vos tickets de restaurant et invitations.</Text>

          <TouchableOpacity style={styles.createButton} onPress={openCreateModal}>
            <Text style={styles.createButtonText}>Créer un nouveau frais de bouche</Text>
          </TouchableOpacity>

          <View style={styles.filterRow}>
            {(["ENREGISTRE", "SOUMIS", "APPROUVE", "PAYE", "TOUS"] as FilterType[]).map((k) => (
              <TouchableOpacity
                key={k}
                style={[styles.filterChip, filter === k && styles.filterChipSelected]}
                onPress={() => setFilter(k)}
              >
                <Text style={[styles.filterChipText, filter === k && styles.filterChipTextSelected]}>
                  {k === "ENREGISTRE"
                    ? "Enregistrés"
                    : k === "SOUMIS"
                    ? "Soumis"
                    : k === "APPROUVE"
                    ? "Approuvés"
                    : k === "PAYE"
                    ? "Payés"
                    : "Tous"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={COLORS.primary} />
            </View>
          ) : (
            <FlatList
              data={fraisFiltres}
              keyExtractor={(item) => item.id}
              renderItem={renderFrais}
              contentContainerStyle={fraisFiltres.length === 0 ? styles.emptyList : styles.listContent}
              ListEmptyComponent={<Text style={styles.emptyText}>Aucun frais de bouche pour ce filtre.</Text>}
            />
          )}
        </View>
      </View>

      {/* PREVIEW JUSTIFICATIFS */}
      <Modal visible={previewVisible} animationType="slide" onRequestClose={closePreview}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.root}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>Justificatif</Text>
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
                    <View style={styles.previewToggleRow}>
                      {previewUris.map((_, idx) => (
                        <TouchableOpacity
                          key={idx}
                          style={[styles.previewToggleButton, previewIndex === idx && styles.previewToggleButtonActive]}
                          onPress={() => setPreviewIndex(idx)}
                        >
                          <Text
                            style={[
                              styles.previewToggleButtonText,
                              previewIndex === idx && styles.previewToggleButtonTextActive,
                            ]}
                          >
                            {idx === 0 ? "Recto" : idx === 1 ? "Verso" : `Justif ${idx + 1}`}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </>
              )}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.modalButton, styles.modalValidateButton]} onPress={closePreview}>
                <Text style={styles.modalValidateText}>Fermer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </Modal>

      {/* MODAL CREATION / EDITION */}
      <Modal visible={modalVisible} animationType="slide" onRequestClose={closeModal}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.root}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>
                {editingFrais ? "Modifier le frais de bouche" : "Nouveau frais de bouche"}
              </Text>
            </View>

            <KeyboardAvoidingView
              style={styles.container}
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              keyboardVerticalOffset={80}
            >
              <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
                <Text style={styles.sectionLabel}>Date du frais</Text>
                <View style={styles.row}>
                  <TouchableOpacity style={styles.chip} onPress={setDateAujourdHui} disabled={saving}>
                    <Text style={styles.chipText}>Aujourd&apos;hui</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.chip} onPress={setDateHier} disabled={saving}>
                    <Text style={styles.chipText}>Hier</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.chip} onPress={openDatePicker} disabled={saving}>
                    <Text style={styles.chipText}>Autre date…</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.currentValue}>Date sélectionnée : {formatDate(dateFrais)}</Text>

                {showDatePicker && (
                  <View style={styles.datePickerInline}>
                    {/* @ts-ignore iOS-only props */}
                    <DateTimePicker
                      value={tempDate ?? dateFrais}
                      mode="date"
                      display={Platform.OS === "ios" ? "inline" : "default"}
                      themeVariant="light"
                      textColor="#000000"
                      style={Platform.OS === "ios" ? { height: 320, alignSelf: "stretch" } : undefined}
                      onChange={(event: any, date?: Date) => {
                        if (Platform.OS === "android") {
                          setShowDatePicker(false);
                          if (date) {
                            setDateFrais(date);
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
                          disabled={saving}
                        >
                          <Text style={styles.modalCancelText}>Annuler</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.modalButtonSmall, styles.modalValidateButton]}
                          onPress={() => {
                            if (tempDate) setDateFrais(tempDate);
                            setShowDatePicker(false);
                          }}
                          disabled={saving}
                        >
                          <Text style={styles.modalValidateText}>Valider</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}

                <Text style={styles.sectionLabel}>Mission</Text>

                {/* ✅ missions sur une seule ligne + scroll horizontal */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.missionChipsRow}
                  keyboardShouldPersistTaps="handled"
                >
                  {missionsEnCours.map((m) => (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.chip, selectedMissionId === m.id && styles.chipSelected]}
                      onPress={() => setSelectedMissionId(m.id)}
                      disabled={saving}
                    >
                      <Text style={[styles.chipText, selectedMissionId === m.id && styles.chipTextSelected]}>
                        {m.libelle}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {missionsEnCours.length === 0 && <Text style={styles.mutedText}>Aucune mission en cours.</Text>}
                </ScrollView>

                {/* ✅ montants sur une seule ligne */}
                <Text style={styles.sectionLabel}>Montants</Text>
                <View style={styles.amountRow}>
                  <View style={styles.amountCol}>
                    <Text style={styles.labelInline}>Montant HT</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={montantHt}
                      onChangeText={setMontantHt}
                      placeholder="45,60"
                      placeholderTextColor={COLORS.muted}
                      editable={!saving}
                    />
                  </View>

                  <View style={styles.amountCol}>
                    <Text style={styles.labelInline}>TVA</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={montantTva}
                      onChangeText={setMontantTva}
                      placeholder="9,12"
                      placeholderTextColor={COLORS.muted}
                      editable={!saving}
                    />
                  </View>

                  <View style={styles.amountCol}>
                    <Text style={styles.labelInline}>Montant TTC</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={montantTtc}
                      onChangeText={setMontantTtc}
                      placeholder="54,72"
                      placeholderTextColor={COLORS.muted}
                      editable={!saving}
                    />
                  </View>
                </View>

                <Text style={styles.sectionLabel}>Participants</Text>
                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  multiline
                  textAlignVertical="top"
                  value={participantsRaw}
                  onChangeText={setParticipantsRaw}
                  placeholder={"Liste séparée par virgules ou retours à la ligne.\nEx : Marc, Julie, Paul"}
                  placeholderTextColor={COLORS.muted}
                  editable={!saving}
                />

                {/* ✅ justificatifs déplacés après participants + boutons sur une ligne */}
                <Text style={styles.sectionLabel}>Justificatifs (recto/verso)</Text>

                <View style={styles.photoRow}>
                  <TouchableOpacity
                    style={[styles.photoButton, styles.photoButtonHalf]}
                    onPress={() => takePhoto((u) => setRectoUri(u))}
                    disabled={saving}
                  >
                    <Feather name="camera" size={18} color="#FFFFFF" />
                    <Text style={styles.photoButtonText}>Prendre recto ticket</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.photoButton, styles.photoButtonHalf]}
                    onPress={() => takePhoto((u) => setVersoUri(u))}
                    disabled={saving}
                  >
                    <Feather name="camera" size={18} color="#FFFFFF" />
                    <Text style={styles.photoButtonText}>Prendre verso ticket</Text>
                  </TouchableOpacity>
                </View>

                {rectoUri && <Image source={{ uri: rectoUri }} style={styles.ticketImage} resizeMode="contain" />}
                {versoUri && <Image source={{ uri: versoUri }} style={styles.ticketImage} resizeMode="contain" />}
              </ScrollView>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.modalCancelButton, saving && { opacity: 0.6 }]}
                  onPress={closeModal}
                  disabled={saving}
                >
                  <Text style={styles.modalCancelText}>Annuler</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalButton, styles.modalValidateButton, saving && { opacity: 0.7 }]}
                  onPress={handleSave}
                  disabled={saving}
                >
                  <Text style={styles.modalValidateText}>Valider</Text>
                </TouchableOpacity>
              </View>
            </KeyboardAvoidingView>

            {/* ✅ OVERLAY “UPLOAD / SAVE” */}
            {saving && (
              <View style={styles.savingOverlay} pointerEvents="auto">
                <View style={styles.savingCard}>
                  <ActivityIndicator />
                  <Text style={styles.savingText}>{savingLabel}</Text>
                  <Text style={styles.savingSubText}>Upload des justificatifs…</Text>
                </View>
              </View>
            )}
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.primary },
  root: { flex: 1, backgroundColor: COLORS.background },

  /* ✅ Header harmonisé (écran principal) */
  headerHybrid: {
    backgroundColor: COLORS.primary,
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

  /* ⚠️ Header existant (modales) : INCHANGÉ */
  header: {
    height: 56,
    backgroundColor: COLORS.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: { ...baseText, color: COLORS.accent, fontSize: 18, fontWeight: "700" },

  container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  screenTitle: { ...baseText, fontSize: 22, fontWeight: "700", color: "#2D5F7E" },
  screenSubtitle: { ...baseText, fontSize: 14, color: "#2D5F7E", marginBottom: 16 },

  createButton: {
    backgroundColor: COLORS.accent,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignSelf: "stretch",
    marginBottom: 12,
  },
  createButtonText: { ...baseText, color: "#FFFFFF", fontWeight: "600", textAlign: "center" },

  loadingContainer: { flex: 1, justifyContent: "center" },
  listContent: { paddingBottom: 24 },
  emptyList: { paddingTop: 32, paddingBottom: 24 },
  emptyText: { ...baseText, textAlign: "center", color: COLORS.muted },

  filterRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  filterChip: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#FFFFFF",
  },
  filterChipSelected: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterChipText: { ...baseText, color: COLORS.text, fontSize: 11 },
  filterChipTextSelected: { color: "#FFFFFF", fontWeight: "700" },

  card: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E0E7F1",
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8, },
  cardTitle: { ...baseText, fontSize: 16, fontWeight: "700", flex: 1, marginRight: 8 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderRadius: 6 },
  statusBadgeText: { ...baseText, fontSize: 12, fontWeight: "600" },
  cardLine: { ...baseText, fontSize: 14, marginBottom: 2 },
  cardActions: { flexDirection: "row", justifyContent: "flex-end", marginTop: 8, gap: 8 },
  iconButton: { width: 38, height: 38, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },

  sectionLabel: { ...baseText, marginTop: 16, marginBottom: 8, fontSize: 14, fontWeight: "600", color: COLORS.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  chipRowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: "#FFFFFF" },
  chipSelected: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { ...baseText, fontSize: 13, color: COLORS.text },
  chipTextSelected: { color: "#FFFFFF", fontWeight: "600" },
  mutedText: { ...baseText, fontSize: 13, color: COLORS.muted, marginTop: 4 },
  currentValue: { ...baseText, fontSize: 13, color: COLORS.text, marginTop: 4 },

  // ✅ missions sur 1 ligne (scroll horizontal)
  missionChipsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 2,
  },

  // ✅ montants sur 1 ligne
  amountRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
  },
  amountCol: {
    flex: 1,
  },

  rowVertical: { marginTop: 8 },
  labelInline: { ...baseText, fontSize: 13, marginBottom: 4, color: COLORS.text },
  input: { ...baseText, borderWidth: 1, borderColor: COLORS.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: "#FFFFFF" },
  inputMultiline: { borderRadius: 12, minHeight: 80 },

  photoButton: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: COLORS.primary, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, alignSelf: "flex-start" },
  photoButtonText: { ...baseText, color: "#FFFFFF", fontWeight: "600" },
  ticketImage: { marginTop: 8, width: "100%", height: 160, borderRadius: 8 },

  // ✅ recto/verso sur une ligne
  photoRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  photoButtonHalf: {
    flex: 1,
    justifyContent: "center",
  },

  datePickerInline: { marginTop: 8, marginBottom: 4, backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 4 },
  datePickerButtonsRow: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8, marginTop: 4 },

  modalActions: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: COLORS.border, flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  modalButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, alignItems: "center" },
  modalButtonSmall: { flex: 1, paddingVertical: 6, borderRadius: 999, alignItems: "center", borderWidth: 1, marginHorizontal: 4 },
  modalCancelButton: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: COLORS.border },
  modalValidateButton: { backgroundColor: COLORS.accent, borderWidth: 1, borderColor: COLORS.accent },
  modalCancelText: { ...baseText, color: COLORS.text },
  modalValidateText: { ...baseText, color: "#FFFFFF", fontWeight: "600" },

  previewModalContent: { flex: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },
  previewZoomScroll: { flex: 1 },
  previewZoomContent: { flexGrow: 1, justifyContent: "center", alignItems: "center" },
  previewImage: { width: "100%", height: 400, borderRadius: 12, backgroundColor: "#000000" },
  previewToggleRow: { flexDirection: "row", marginTop: 12, gap: 8, justifyContent: "center", flexWrap: "wrap" },
  previewToggleButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: "#FFFFFF" },
  previewToggleButtonActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  previewToggleButtonText: { ...baseText, fontSize: 13, color: COLORS.text },
  previewToggleButtonTextActive: { color: "#FFFFFF", fontWeight: "600" },

  // ✅ OVERLAY SAVE
  savingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.25)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  savingCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  savingText: {
    ...baseText,
    marginTop: 10,
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.text,
    textAlign: "center",
  },
  savingSubText: {
    ...baseText,
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.muted,
    textAlign: "center",
  },
});
