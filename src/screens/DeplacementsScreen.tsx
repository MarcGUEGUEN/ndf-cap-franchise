// src/screens/DeplacementsScreen.tsx
import React, { useEffect, useState, useMemo, useCallback } from "react";
import {
View,
Text,
StyleSheet,
ActivityIndicator,
FlatList,
TouchableOpacity,
Modal,
TextInput,
Alert,
KeyboardAvoidingView,
Platform,
ScrollView,
TouchableWithoutFeedback,
Keyboard,
Image,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useFocusEffect } from "@react-navigation/native";

import { db } from "../firebase/firebaseConfig";
import { collection, getDocs, query, where } from "firebase/firestore";

import {
Deplacement,
fetchDeplacements,
createDeplacement,
AdresseForTrajet,
deleteDeplacement,
recomputeCumulKmForVehiculeYear, // ✅ NEW
} from "../deplacements/deplacementsService";

import { Mission } from "../missions/missionsService";

type DeplacementFilter =
| "REGISTRE"
| "ENREGISTRE"
| "SOUMIS"
| "APPROUVE"
| "PAYE"
| "TOUS";

type Vehicule = {
id: string;
nom: string;
motorisation: string;
puissanceAdmin: string;
statut: string | null; // DEFAULT / null
proprietaire?: string | null; // ✅ nouveau champ
};

type AdresseDoc = {
id: string;
nomCourt: string;
latitude: number;
longitude: number;
missionId: string | null;
};

const COLORS = {
background: "#E8F1F5",
primary: "#1A3A52",
accent: "#FF6B35",
muted: "#6B7B93",
border: "#D0D7E2",
text: "#102A43",

// ✅ REGISTRE
registre_bg: "#F9F6FE",
registre_text: "#67768E",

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

type FinTrajetChoice = "RETOUR" | "TERMINER";

// ✅ ordre métier demandé
const STATUT_ORDER: Record<string, number> = {
REGISTRE: 0,
ENREGISTRE: 1,
SOUMIS: 2,
APPROUVE: 3,
PAYE: 4,
};

function sortDeplacements(list: Deplacement[]) {
return [...list].sort((a, b) => {
const oa = STATUT_ORDER[a.statut] ?? 999;
const ob = STATUT_ORDER[b.statut] ?? 999;
if (oa !== ob) return oa - ob;

const da = a.date ? a.date.getTime() : 0;
const db = b.date ? b.date.getTime() : 0;
return db - da; // ✅ décroissant dans la catégorie
});
}

/* =======================
HEADER (IDENTIQUE MISSIONS)
(dédié pour ne pas impacter le header de la modale)
======================= */
function DeplacementsHeader() {
const insets = useSafeAreaInsets();

return (
<View style={[styles.headerHybrid]}>
<View style={styles.headerRowHybrid}>
<View>
<Text style={styles.headerTitleHybrid}>SASU – Notes de frais</Text>
<Text style={styles.headerSubtitleHybrid}>Gestion des déplacements</Text>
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

export default function DeplacementsScreen() {

  const [loading, setLoading] = useState(true);
const [deplacements, setDeplacements] = useState<Deplacement[]>([]);

const [missionsEnCours, setMissionsEnCours] = useState<Mission[]>([]);
const [adressesMission, setAdressesMission] = useState<AdresseDoc[]>([]);
const [adressesGeneriques, setAdressesGeneriques] = useState<AdresseDoc[]>([]);
const [vehiculeDefaut, setVehiculeDefaut] = useState<Vehicule | null>(null);

const [isModalVisible, setIsModalVisible] = useState(false);
const [filter, setFilter] = useState<DeplacementFilter>("ENREGISTRE");

// --- Formulaire création ---
const [dateDeplacement, setDateDeplacement] = useState<Date>(new Date());
const [showDatePicker, setShowDatePicker] = useState(false);
const [tempDate, setTempDate] = useState<Date>(new Date());

const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
const [trajetStart, setTrajetStart] = useState<AdresseDoc | null>(null);
const [trajetEtapes, setTrajetEtapes] = useState<AdresseDoc[]>([]);
const [kmManuel, setKmManuel] = useState<string>("");

const [finTrajetChoice, setFinTrajetChoice] = useState<FinTrajetChoice>("RETOUR");

// -------------------------------- LOAD DATA ------------------------------

const loadDeplacements = useCallback(async () => {
setLoading(true);
try {
const data = await fetchDeplacements();
setDeplacements(sortDeplacements(data));
} catch (e) {
console.error("Erreur fetchDeplacements", e);
Alert.alert("Erreur", "Impossible de charger les déplacements.");
} finally {
setLoading(false);
}
}, []);

async function loadMissionsEnCours() {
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
}

async function loadVehiculeDefaut() {
const ref = collection(db, "vehicules");
const snap = await getDocs(ref);
const list: Vehicule[] = [];

snap.forEach((docSnap) => {
const d = docSnap.data() as any;

list.push({
id: docSnap.id,
nom: d.nom ?? "",
motorisation: d.motorisation ?? "",
puissanceAdmin: d.puissanceAdmin ?? d.puissance ?? "",
statut: d.statut ?? null,
proprietaire: d.proprietaire ?? null, // ✅ on lit bien le champ Firebase
});
});

// ✅ Véhicule par défaut via statut === DEFAULT
const defaut =
list.find((v) => String(v.statut ?? "").toUpperCase().trim() === "DEFAULT") ??
null;

setVehiculeDefaut(defaut);

// ✅ Filtre par défaut en fonction du proprietaire du véhicule DEFAULT
const owner =
String(defaut?.proprietaire ?? "PERSONNEL").toUpperCase().trim();

if (owner === "ENTREPRISE") {
setFilter("REGISTRE");
} else {
setFilter("ENREGISTRE");
}
}

async function loadAdressesForMission(missionId: string | null) {
const ref = collection(db, "adresses");
const snap = await getDocs(ref);

const generiques: AdresseDoc[] = [];
const mission: AdresseDoc[] = [];

snap.forEach((docSnap) => {
const d = docSnap.data() as any;
const a: AdresseDoc = {
id: docSnap.id,
nomCourt: d.nomCourt ?? d.libelle ?? "Adresse",
latitude: d.lat ?? 0,
longitude: d.lon ?? 0,
missionId: d.missionId ?? null,
};

if (!a.latitude || !a.longitude) return;

if (!d.missionId) generiques.push(a);
else if (missionId && d.missionId === missionId) mission.push(a);
});

setAdressesGeneriques(generiques);
setAdressesMission(mission);
}

useEffect(() => {
loadDeplacements();
loadMissionsEnCours();
loadVehiculeDefaut();
}, [loadDeplacements]);

useFocusEffect(
useCallback(() => {
loadDeplacements();
}, [loadDeplacements])
);

useEffect(() => {
if (selectedMissionId) {
loadAdressesForMission(selectedMissionId);
} else {
setAdressesGeneriques([]);
setAdressesMission([]);
}
setTrajetStart(null);
setTrajetEtapes([]);
}, [selectedMissionId]);

// -------------------------------- FILTERS -----------------------------------

const adressesDisponibles = useMemo(() => {
return [...adressesGeneriques, ...adressesMission].sort((a, b) =>
a.nomCourt.localeCompare(b.nomCourt, "fr")
);
}, [adressesGeneriques, adressesMission]);

const deplacementsFiltres = useMemo(() => {
const base = sortDeplacements(deplacements);
if (filter === "TOUS") return base;
return base.filter((d) => d.statut === filter);
}, [deplacements, filter]);

// ----------------------- FORM RESET / DATE HELPERS -----------------------

function resetForm() {
const now = new Date();
setDateDeplacement(now);
setTempDate(now);
setShowDatePicker(false);
setTrajetStart(null);
setTrajetEtapes([]);
setKmManuel("");
setFinTrajetChoice("RETOUR");

if (missionsEnCours.length > 0) {
const m = missionsEnCours[0];
setSelectedMissionId(m.id);
} else {
setSelectedMissionId(null);
}
}

function openCreateModal() {
resetForm();
setIsModalVisible(true);
}

function formatDate(d: Date) {
return d.toLocaleDateString("fr-FR");
}

function setDateAujourdHui() {
const d = new Date();
setDateDeplacement(d);
setTempDate(d);
setShowDatePicker(false);
}

function setDateHier() {
const d = new Date();
d.setDate(d.getDate() - 1);
setDateDeplacement(d);
setTempDate(d);
setShowDatePicker(false);
}

// ------------------------- FORM SAVE ---------------------------------------

function buildTrajet(retourDepart: boolean): AdresseForTrajet[] {
if (!trajetStart) return [];

const full: AdresseDoc[] = [trajetStart, ...trajetEtapes];
if (retourDepart) full.push(trajetStart);

return full.map((a) => ({
id: a.id,
nomCourt: a.nomCourt,
latitude: a.latitude,
longitude: a.longitude,
missionId: a.missionId,
}));
}

async function handleValider() {
try {
if (!selectedMissionId) {
Alert.alert("Mission manquante", "Choisis une mission.");
return;
}
const mission = missionsEnCours.find((m) => m.id === selectedMissionId);
if (!mission) {
Alert.alert("Mission", "Mission introuvable.");
return;
}

if (!trajetStart) {
Alert.alert("Point de départ", "Tu dois choisir un point de départ.");
return;
}

const retourDepart = finTrajetChoice === "RETOUR";
const trajets = buildTrajet(retourDepart);

if (trajets.length < 2) {
Alert.alert("Trajet incomplet", "Ajoute au moins une étape avant de valider.");
return;
}

const kmValue = kmManuel ? Number(kmManuel.replace(",", ".")) : undefined;

await createDeplacement({
date: dateDeplacement,
missionId: mission.id,
missionLibelle: mission.libelle,
vehiculeId: vehiculeDefaut?.id ?? null,
vehiculeNom: vehiculeDefaut?.nom ?? null,
puissanceAdmin: vehiculeDefaut?.puissanceAdmin ?? "4 CV",
motorisation: vehiculeDefaut?.motorisation ?? "Thermique",
trajets,
kmManuel: kmValue,
});

// ✅ NEW : recalcul cumuls immédiatement après création
if (vehiculeDefaut?.id) {
await recomputeCumulKmForVehiculeYear({
vehiculeId: vehiculeDefaut.id,
year: dateDeplacement.getFullYear(),
});
}

Alert.alert("Succès", "Déplacement enregistré !");
setIsModalVisible(false);
await loadDeplacements();
} catch (e) {
console.error("Erreur createDeplacement", e);
Alert.alert("Erreur", "Impossible d'enregistrer ce déplacement.");
}
}

async function handleDelete(item: Deplacement) {
Alert.alert("Supprimer", "Supprimer ce déplacement ?", [
{ text: "Annuler", style: "cancel" },
{
text: "Supprimer",
style: "destructive",
onPress: async () => {
try {
await deleteDeplacement(item.id);

// ✅ NEW : recalcul cumuls immédiatement après suppression
if (item.vehiculeId) {
await recomputeCumulKmForVehiculeYear({
vehiculeId: item.vehiculeId,
year: item.date?.getFullYear?.() ?? new Date().getFullYear(),
});
}

await loadDeplacements();
} catch (e) {
console.error("Erreur deleteDeplacement", e);
Alert.alert("Erreur", "Impossible de supprimer ce déplacement.");
}
},
},
]);
}

// -------------------------------- CARD RENDER ------------------------------

const renderDeplacement = ({ item }: { item: Deplacement }) => {
const isDeletable = item.statut === "ENREGISTRE" || item.statut === "REGISTRE";

let bgColor = COLORS.enregistre_bg;
let textColor = COLORS.enregistre_text;
let label = "Enregistré";

switch (item.statut) {
case "REGISTRE":
bgColor = COLORS.registre_bg;
textColor = COLORS.registre_text;
label = "Registre";
break;
case "ENREGISTRE":
bgColor = COLORS.enregistre_bg;
textColor = COLORS.enregistre_text;
label = "Enregistré";
break;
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
}

return (
<View
style={[
styles.card,
{
backgroundColor: bgColor,
borderColor: textColor, // ✅ contour = couleur du texte
},
]}
>
<View style={styles.cardHeader}>
<Text style={[styles.cardTitle, { color: textColor }]}>
{item.missionLibelle}
</Text>

<View
style={[
styles.statusBadge,
{ borderColor: textColor, backgroundColor: "#FFFFFF" },
]}
>
<Text style={[styles.statusBadgeText, { color: textColor }]}>
{label}
</Text>
</View>
</View>

<Text style={[styles.cardLine, { color: textColor }]}>
Date : {formatDate(item.date)}
</Text>

<Text style={[styles.cardLine, { color: textColor }]}>
Trajet : {item.trajetNoms.join(" ⇒ ")}
</Text>

<Text style={[styles.cardLine, { color: textColor }]}>
Km : {item.km.toFixed(1).replace(".", ",")} km
</Text>

{item.statut !== "REGISTRE" && (
<Text style={[styles.cardLine, { color: textColor }]}>
Montant : {item.montant.toFixed(2).replace(".", ",")} €
</Text>
)}

{item.statut === "REGISTRE" ? (
<Text style={[styles.cardLine, { color: textColor }]}>
Véhicule société : {item.vehiculeNom ?? "—"}
</Text>
) : item.vehiculeNom ? (
<Text style={[styles.cardLine, { color: textColor }]}>
Véhicule : {item.vehiculeNom}
</Text>
) : null}

{isDeletable && (
<View style={styles.cardActions}>
<TouchableOpacity
style={[
styles.iconButton,
{
backgroundColor: textColor,
borderColor: textColor,
},
]}
onPress={() => handleDelete(item)}
>
<Feather name="trash-2" size={18} color="#FFFFFF" />
</TouchableOpacity>
</View>
)}
</View>
);
};

// -------------------------------- RENDER ----------------------------------

return (
<View style={styles.safeArea}>
<View style={styles.root}>
{/* ✅ Header harmonisé (sans modifier le reste) */}
<DeplacementsHeader />

<KeyboardAvoidingView
style={styles.container}
behavior={Platform.OS === "ios" ? "padding" : undefined}
keyboardVerticalOffset={80}
>
<Text style={styles.screenTitle}>Déplacements</Text>

<Text style={styles.screenSubtitle}>
Créez, mettez à jour et gérez vos frais kilométriques.
</Text>

<TouchableOpacity style={styles.createButton} onPress={openCreateModal}>
<Text style={styles.createButtonText}>Créer un nouveau déplacement</Text>
</TouchableOpacity>

{/* FILTRE */}
<View style={styles.filterRow}>
<TouchableOpacity
style={[
styles.filterChip,
filter === "REGISTRE" && styles.filterChipSelected,
]}
onPress={() => setFilter("REGISTRE")}
>
<Text
style={[
styles.filterChipText,
filter === "REGISTRE" && styles.filterChipTextSelected,
]}
>
Registre
</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.filterChip,
filter === "ENREGISTRE" && styles.filterChipSelected,
]}
onPress={() => setFilter("ENREGISTRE")}
>
<Text
style={[
styles.filterChipText,
filter === "ENREGISTRE" && styles.filterChipTextSelected,
]}
>
Enregistrés
</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.filterChip,
filter === "SOUMIS" && styles.filterChipSelected,
]}
onPress={() => setFilter("SOUMIS")}
>
<Text
style={[
styles.filterChipText,
filter === "SOUMIS" && styles.filterChipTextSelected,
]}
>
Soumis
</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.filterChip,
filter === "PAYE" && styles.filterChipSelected,
]}
onPress={() => setFilter("PAYE")}
>
<Text
style={[
styles.filterChipText,
filter === "PAYE" && styles.filterChipTextSelected,
]}
>
Payés
</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.filterChip,
filter === "TOUS" && styles.filterChipSelected,
]}
onPress={() => setFilter("TOUS")}
>
<Text
style={[
styles.filterChipText,
filter === "TOUS" && styles.filterChipTextSelected,
]}
>
Tous
</Text>
</TouchableOpacity>
</View>

{loading ? (
<ActivityIndicator size="large" color={COLORS.primary} />
) : (
<FlatList
data={deplacementsFiltres}
keyExtractor={(item) => item.id}
renderItem={renderDeplacement}
contentContainerStyle={styles.listContent}
keyboardDismissMode="on-drag"
keyboardShouldPersistTaps="handled"
/>
)}
</KeyboardAvoidingView>
</View>

{/* MODAL CREATION */}
<Modal
visible={isModalVisible}
animationType="slide"
onRequestClose={() => setIsModalVisible(false)}
>
<SafeAreaView style={styles.safeArea}>
<View style={styles.root}>
<View style={styles.header}>
<Text style={styles.headerTitle}>Nouveau déplacement</Text>
</View>

<KeyboardAvoidingView
style={styles.modalContainer}
behavior={Platform.OS === "ios" ? "padding" : undefined}
>
<TouchableWithoutFeedback onPress={Keyboard.dismiss}>
<ScrollView
contentContainerStyle={styles.modalContent}
keyboardShouldPersistTaps="handled"
>
{/* DATE */}
<Text style={styles.modalSectionTitle}>Date du déplacement</Text>
<View style={styles.dateButtonsRow}>
<TouchableOpacity style={styles.dateChip} onPress={setDateAujourdHui}>
<Text style={styles.dateChipText}>Aujourd&apos;hui</Text>
</TouchableOpacity>
<TouchableOpacity style={styles.dateChip} onPress={setDateHier}>
<Text style={styles.dateChipText}>Hier</Text>
</TouchableOpacity>
<TouchableOpacity
style={styles.dateChip}
onPress={() => {
setTempDate(dateDeplacement);
setShowDatePicker(true);
}}
>
<Text style={styles.dateChipText}>Autre date…</Text>
</TouchableOpacity>
</View>
<Text style={styles.selectedDateText}>
Date sélectionnée : {formatDate(dateDeplacement)}
</Text>

{showDatePicker && (
<View style={styles.datePickerInline}>
{/* @ts-ignore iOS-only props */}
<DateTimePicker
value={tempDate}
mode="date"
display={Platform.OS === "ios" ? "inline" : "default"}
themeVariant="light"
textColor="#000000"
style={Platform.OS === "ios" ? { height: 320, alignSelf: "stretch" } : undefined}
onChange={(event, date) => {
if (Platform.OS === "android") {
setShowDatePicker(false);
if (date) {
setDateDeplacement(date);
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
>
<Text style={styles.modalCancelText}>Annuler</Text>
</TouchableOpacity>
<TouchableOpacity
style={[styles.modalButtonSmall, styles.modalSaveButton]}
onPress={() => {
setDateDeplacement(tempDate);
setShowDatePicker(false);
}}
>
<Text style={styles.modalSaveText}>Valider</Text>
</TouchableOpacity>
</View>
)}
</View>
)}

{/* MISSION */}
<Text style={styles.modalSectionTitle}>Mission</Text>
<View style={styles.missionsRow}>
{missionsEnCours.map((m) => {
const isSelected = selectedMissionId === m.id;
return (
<TouchableOpacity
key={m.id}
style={[styles.missionChip, isSelected && styles.missionChipActive]}
onPress={() => setSelectedMissionId(m.id)}
>
<Text style={[styles.missionChipText, isSelected && styles.missionChipTextActive]}>
{m.libelle}
</Text>
</TouchableOpacity>
);
})}
{missionsEnCours.length === 0 && (
<Text style={styles.helperText}>Aucune mission en cours.</Text>
)}
</View>

{/* POINT DE DÉPART */}
<Text style={styles.modalSectionTitle}>Point de départ</Text>
<View style={styles.chipsWrap}>
{adressesDisponibles.map((a) => {
const isSelected = trajetStart?.id === a.id;
return (
<TouchableOpacity
key={a.id}
style={[styles.addressChip, isSelected && styles.addressChipActive]}
onPress={() => setTrajetStart(a)}
>
<Text style={[styles.addressChipText, isSelected && styles.addressChipTextActive]}>
{a.nomCourt}
</Text>
</TouchableOpacity>
);
})}
{adressesDisponibles.length === 0 && (
<Text style={styles.helperText}>
Aucune adresse générique ou liée à cette mission n&apos;a de coordonnées GPS.
</Text>
)}
</View>

{/* ÉTAPES */}
<Text style={styles.modalSectionTitle}>Étapes du trajet</Text>
<Text style={styles.helperText}>
Touchez les adresses pour les ajouter/enlever comme étapes.
</Text>
<View style={styles.chipsWrap}>
{adressesDisponibles
.filter((a) => !trajetStart || a.id !== trajetStart.id)
.map((a) => {
const exists = trajetEtapes.some((e) => e.id === a.id);
return (
<TouchableOpacity
key={a.id}
style={[styles.addressChip, exists && styles.addressChipActive]}
onPress={() => {
if (exists) {
setTrajetEtapes((prev) => prev.filter((p) => p.id !== a.id));
} else {
setTrajetEtapes((prev) => [...prev, a]);
}
}}
>
<Text style={[styles.addressChipText, exists && styles.addressChipTextActive]}>
{a.nomCourt}
</Text>
</TouchableOpacity>
);
})}
</View>

{trajetEtapes.length > 0 && (
<Text style={styles.selectedStepsText}>
Étapes sélectionnées : {trajetEtapes.map((e) => e.nomCourt).join(" ⇒ ")}
</Text>
)}

{/* FIN DU TRAJET */}
<Text style={styles.modalSectionTitle}>Fin du trajet</Text>
<View style={styles.dateButtonsRow}>
<TouchableOpacity
style={[styles.dateChip, finTrajetChoice === "RETOUR" && styles.missionChipActive]}
onPress={() => setFinTrajetChoice("RETOUR")}
>
<Text style={[styles.dateChipText, finTrajetChoice === "RETOUR" && styles.missionChipTextActive]}>
Retour au point de départ
</Text>
</TouchableOpacity>
<TouchableOpacity
style={[styles.dateChip, finTrajetChoice === "TERMINER" && styles.missionChipActive]}
onPress={() => setFinTrajetChoice("TERMINER")}
>
<Text style={[styles.dateChipText, finTrajetChoice === "TERMINER" && styles.missionChipTextActive]}>
Terminer à la dernière étape
</Text>
</TouchableOpacity>
</View>

{/* KM MANUEL */}
<Text style={styles.modalSectionTitle}>Kilométrage (optionnel)</Text>
<Text style={styles.helperText}>
L&apos;application calcule le trajet, mais vous pouvez saisir un kilométrage manuel si besoin.
</Text>
<TextInput
style={styles.input}
keyboardType="decimal-pad"
placeholder="Ex : 123,4"
placeholderTextColor={COLORS.muted}
value={kmManuel}
onChangeText={setKmManuel}
/>

{/* VÉHICULE */}
<Text style={styles.modalSectionTitle}>Véhicule utilisé</Text>
{vehiculeDefaut ? (
<Text style={styles.helperText}>
{vehiculeDefaut.nom} – {vehiculeDefaut.motorisation} – {vehiculeDefaut.puissanceAdmin}
</Text>
) : (
<Text style={styles.helperText}>
Aucun véhicule par défaut configuré. Barème par défaut (4 CV thermique).
</Text>
)}
</ScrollView>
</TouchableWithoutFeedback>

<View style={styles.modalButtonsRow}>
<TouchableOpacity
style={[styles.modalButton, styles.modalCancelButton]}
onPress={() => setIsModalVisible(false)}
>
<Text style={styles.modalCancelText}>Annuler</Text>
</TouchableOpacity>
<TouchableOpacity
style={[styles.modalButton, styles.modalSaveButton]}
onPress={handleValider}
>
<Text style={styles.modalSaveText}>Valider</Text>
</TouchableOpacity>
</View>
</KeyboardAvoidingView>
</View>
</SafeAreaView>
</Modal>
</View>
);
}

// -------------------------------- STYLES ------------------------------------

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

/* ⚠️ Header existant (modale) : INCHANGÉ */
header: {
height: 56,
backgroundColor: COLORS.primary,
justifyContent: "center",
alignItems: "center",
},
headerTitle: { ...baseText, color: COLORS.accent, fontSize: 18, fontWeight: "700" },

container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },

screenTitle: { ...baseText, fontSize: 22, fontWeight: "700", color: "#2D5F7E", marginBottom: 6 },
screenSubtitle: { ...baseText, fontSize: 14, color: "#2D5F7E", marginBottom: 16 },

createButton: {
backgroundColor: COLORS.accent,
paddingVertical: 10,
paddingHorizontal: 16,
borderRadius: 999,
marginBottom: 8,
alignSelf: "stretch",
},
createButtonText: { ...baseText, color: "#FFFFFF", fontWeight: "600", textAlign: "center" },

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

listContent: { paddingBottom: 24 },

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
elevation: 4,
},
cardHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
cardTitle: { ...baseText, fontSize: 16, fontWeight: "700" },

statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderRadius: 6 },
statusBadgeText: { ...baseText, fontSize: 12, fontWeight: "600" },

cardLine: { ...baseText, fontSize: 14, marginBottom: 2 },

cardActions: { flexDirection: "row", justifyContent: "flex-end", marginTop: 8, gap: 8 },
iconButton: {
width: 38,
height: 38,
borderRadius: 8,
borderWidth: 1,
alignItems: "center",
justifyContent: "center",
backgroundColor: "#FFFFFF",
},

modalContainer: { flex: 1, backgroundColor: COLORS.background },
modalContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 },
modalSectionTitle: { ...baseText, fontSize: 16, fontWeight: "600", color: "#2D5F7E", marginBottom: 6, marginTop: 12 },

dateButtonsRow: { flexDirection: "row", marginBottom: 6 },
dateChip: {
paddingHorizontal: 12,
paddingVertical: 6,
borderRadius: 999,
backgroundColor: "#FFFFFF",
borderWidth: 1,
borderColor: COLORS.border,
marginRight: 8,
},
dateChipText: { ...baseText, fontSize: 13 },
selectedDateText: { ...baseText, fontSize: 13, color: COLORS.muted },

datePickerInline: { marginTop: 8, marginBottom: 4, backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 4 },
datePickerButtonsRow: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8, marginTop: 4 },

missionsRow: { flexDirection: "row", flexWrap: "wrap" },
missionChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: "#FFFFFF", marginRight: 8, marginBottom: 8 },
missionChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
missionChipText: { ...baseText, fontSize: 13, color: "#2D5F7E" },
missionChipTextActive: { color: "#FFFFFF", fontWeight: "600" },

chipsWrap: { flexDirection: "row", flexWrap: "wrap", marginTop: 4 },
addressChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: "#FFFFFF", marginRight: 8, marginBottom: 8 },
addressChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
addressChipText: { ...baseText, fontSize: 13, color: COLORS.text },
addressChipTextActive: { color: "#FFFFFF", fontWeight: "600" },

selectedStepsText: { ...baseText, fontSize: 13, color: COLORS.muted, marginTop: 4 },

input: { ...baseText, borderWidth: 1, borderColor: COLORS.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: "#FFFFFF", marginTop: 4, marginBottom: 8 },
helperText: { ...baseText, fontSize: 12, color: COLORS.muted },

modalButtonsRow: { flexDirection: "row", padding: 16, justifyContent: "space-between" },
modalButton: { flex: 1, paddingVertical: 10, borderRadius: 999, alignItems: "center", borderWidth: 1 },
modalButtonSmall: { flex: 1, paddingVertical: 6, borderRadius: 999, alignItems: "center", borderWidth: 1, marginHorizontal: 4 },
modalCancelButton: { borderColor: COLORS.border, backgroundColor: "#FFFFFF", marginRight: 8 },
modalSaveButton: { borderColor: COLORS.accent, backgroundColor: COLORS.accent, marginLeft: 8 },
modalCancelText: { ...baseText, color: "#2D5F7E" },
modalSaveText: { ...baseText, color: "#FFFFFF", fontWeight: "600" },
});
