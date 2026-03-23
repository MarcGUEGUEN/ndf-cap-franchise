// src/screens/AdressesScreen.tsx
import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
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
ScrollView,
Image,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
Adresse,
createAdresse,
deleteAdresse,
fetchAdresses,
updateAdresse,
} from "../adresses/adressesService";
import {
AdresseSuggestion,
searchAdresseBan,
} from "../adresses/adresseBanService";
import { Mission, fetchMissions } from "../missions/missionsService";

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
cardGeneric: "#F4F6F8",
cardMission: "#CEF3D7",
textGeneric: "#2D5F7E",
textMission: "#1E7D34",
};

type FilterMode = "ALL" | "GEN" | "MISSION" | "PERSO";

const baseText: any = { fontFamily: "Inter" };

function normalizeLibelle_(s: any): string {
return String(s ?? "")
.trim()
.toLowerCase()
.replace(/\s+/g, " ");
}

/* =======================
HEADER (IDENTIQUE MISSIONS)
======================= */
function AdressesHeader() {
const insets = useSafeAreaInsets();

return (
<View style={[styles.header]}>
<View style={styles.headerRow}>
<View>
<Text style={styles.headerTitle}>SASU – Notes de frais</Text>
<Text style={styles.headerSubtitle}>Gestion des adresses</Text>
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

export default function AdressesScreen() {
const [adresses, setAdresses] = useState<Adresse[]>([]);
const [missions, setMissions] = useState<Mission[]>([]);
const [loading, setLoading] = useState(true);

// ✅ refs propres (plus d’erreurs TS sur ref=...)
const createNomCourtRef = useRef<TextInput>(null);
const editingNomCourtRef = useRef<TextInput>(null);
const editingLibelleRef = useRef<TextInput>(null);

const blurCreateNomCourt = useCallback(() => {
createNomCourtRef.current?.blur();
Keyboard.dismiss();
}, []);

const blurEditInputs = useCallback(() => {
editingNomCourtRef.current?.blur();
editingLibelleRef.current?.blur();
Keyboard.dismiss();
}, []);

// Création
const [query, setQuery] = useState("");
const [suggestions, setSuggestions] = useState<AdresseSuggestion[]>([]);
const [loadingSuggestions, setLoadingSuggestions] = useState(false);
const [selectedSuggestion, setSelectedSuggestion] =
useState<AdresseSuggestion | null>(null);
const [createNomCourt, setCreateNomCourt] = useState("");
const [creating, setCreating] = useState(false);

// Affectation création
const [createAffectationType, setCreateAffectationType] = useState<
"GEN" | "MISSION" | "PERSO"
>("GEN");
const [createMissionId, setCreateMissionId] = useState<string | null>(null);
const [createMissionPickerOpen, setCreateMissionPickerOpen] = useState(false);

// Édition
const [editingId, setEditingId] = useState<string | null>(null);
const [editingLibelle, setEditingLibelle] = useState("");
const [editingNomCourt, setEditingNomCourt] = useState("");
const [editingAffectationType, setEditingAffectationType] = useState<
"GEN" | "MISSION"
>("GEN");
const [editingMissionId, setEditingMissionId] = useState<string | null>(null);
const [editMissionPickerOpen, setEditMissionPickerOpen] = useState(false);

// Filtres liste
const [filterMode, setFilterMode] = useState<FilterMode>("ALL");
const [filterMissionId, setFilterMissionId] = useState<string | null>(null);
const [filterMissionPickerOpen, setFilterMissionPickerOpen] = useState(false);

// ---------- Chargement ----------
const loadData = useCallback(async () => {
setLoading(true);
try {
const [missionsData, adressesData] = await Promise.all([
fetchMissions(),
fetchAdresses(),
]);
setMissions(missionsData);
setAdresses(adressesData);
} catch (e) {
console.error("Erreur chargement adresses/missions", e);
Alert.alert(
"Erreur",
"Impossible de charger les adresses ou les missions."
);
} finally {
setLoading(false);
}
}, []);

useEffect(() => {
loadData();
}, [loadData]);

// ---------- Map missions ----------
const missionById = useMemo(() => {
const map = new Map<string, Mission>();
missions.forEach((m) => map.set(m.id, m));
return map;
}, [missions]);

// ✅ Mission "Perso" (id)
const persoMissionId = useMemo(() => {
const perso = missions.find((m) => normalizeLibelle_(m.libelle) === "perso");
return perso?.id ?? null;
}, [missions]);

// 👉 Missions EN_COURS triées par dateCreation décroissante (création)
// ✅ sans "Perso"
const missionsEnCoursSorted = useMemo(() => {
return [...missions]
.filter((m) => m.statut === "EN_COURS")
.filter((m) => normalizeLibelle_(m.libelle) !== "perso")
.sort((a, b) => {
const ta = a.dateCreation ? a.dateCreation.getTime() : 0;
const tb = b.dateCreation ? b.dateCreation.getTime() : 0;
return tb - ta;
});
}, [missions]);

// ---------- Autocomplétion BAN ----------
useEffect(() => {
let cancelled = false;

async function run() {
const trimmed = query.trim();
if (!trimmed || trimmed.length < 3) {
setSuggestions([]);
setLoadingSuggestions(false);
return;
}

setLoadingSuggestions(true);
try {
const res = await searchAdresseBan(trimmed, 5);
if (!cancelled) setSuggestions(res);
} catch (e) {
console.error("Erreur searchAdresseBan", e);
if (!cancelled) setSuggestions([]);
} finally {
if (!cancelled) setLoadingSuggestions(false);
}
}

const timeout = setTimeout(run, 300);
return () => {
cancelled = true;
clearTimeout(timeout);
};
}, [query]);

function handleSelectSuggestion(s: AdresseSuggestion) {
setSelectedSuggestion(s);
setQuery(s.label);
setSuggestions([]);
Keyboard.dismiss();
}

// ---------- Création ----------
async function handleCreateAdresse() {
if (!selectedSuggestion) return;
if (!createNomCourt.trim()) {
Alert.alert("Nom court", "Veuillez saisir un nom court pour l'adresse.");
return;
}

if (createAffectationType === "MISSION" && !createMissionId) {
Alert.alert("Affectation", "Veuillez choisir une mission.");
return;
}

if (createAffectationType === "PERSO") {
if (!persoMissionId) {
Alert.alert(
"Mission Perso",
'La mission "Perso" est introuvable. Créez/activez une mission dont le libellé est exactement "Perso".'
);
return;
}
}

setCreating(true);
try {
const missionIdToSave =
createAffectationType === "MISSION"
? createMissionId
: createAffectationType === "PERSO"
? persoMissionId
: null;

await createAdresse({
libelle: selectedSuggestion.label,
nomCourt: createNomCourt.trim(),
missionId: missionIdToSave ?? null,
lat: selectedSuggestion.lat,
lon: selectedSuggestion.lon,
});

setQuery("");
setSelectedSuggestion(null);
setCreateNomCourt("");
setCreateAffectationType("GEN");
setCreateMissionId(null);
setCreateMissionPickerOpen(false);

await loadData();
Keyboard.dismiss();
} catch (e) {
console.error("Erreur createAdresse", e);
Alert.alert("Erreur", "Impossible de créer l'adresse.");
} finally {
setCreating(false);
}
}

// ---------- Édition ----------
function startEditAdresse(a: Adresse) {
setEditingId(a.id);
setEditingLibelle(a.libelle);
setEditingNomCourt(a.nomCourt ?? "");
if (a.missionId) {
setEditingAffectationType("MISSION");
setEditingMissionId(a.missionId);
} else {
setEditingAffectationType("GEN");
setEditingMissionId(null);
}
}

function cancelEditAdresse() {
setEditingId(null);
setEditingLibelle("");
setEditingNomCourt("");
setEditingAffectationType("GEN");
setEditingMissionId(null);
setEditMissionPickerOpen(false);
Keyboard.dismiss();
}

async function handleSaveEditAdresse() {
if (!editingId || !editingLibelle.trim()) {
cancelEditAdresse();
return;
}
if (!editingNomCourt.trim()) {
Alert.alert("Nom court", "Veuillez saisir un nom court pour l'adresse.");
return;
}
if (editingAffectationType === "MISSION" && !editingMissionId) {
Alert.alert("Affectation", "Veuillez choisir une mission.");
return;
}

try {
await updateAdresse(editingId, {
libelle: editingLibelle.trim(),
nomCourt: editingNomCourt.trim(),
missionId:
editingAffectationType === "MISSION" ? editingMissionId : null,
});
cancelEditAdresse();
await loadData();
} catch (e) {
console.error("Erreur updateAdresse", e);
Alert.alert("Erreur", "Impossible de mettre à jour l'adresse.");
}
}

async function handleDeleteAdresse(a: Adresse) {
Alert.alert(
"Supprimer l'adresse",
`Voulez-vous vraiment supprimer l'adresse "${
a.nomCourt || a.libelle
}" ?`,
[
{ text: "Annuler", style: "cancel" },
{
text: "Supprimer",
style: "destructive",
onPress: async () => {
try {
await deleteAdresse(a.id);
await loadData();
} catch (e) {
console.error("Erreur deleteAdresse", e);
Alert.alert("Erreur", "Impossible de supprimer l'adresse.");
}
},
},
]
);
}

// ---------- Tri & filtrage ----------
const filteredSortedAdresses = useMemo(() => {
let list = [...adresses];

// 1) garder : génériques + liées à mission EN_COURS
// ✅ exception : si mission = Perso -> on garde, même si statut diff (au cas où)
list = list.filter((a) => {
if (!a.missionId) return true;
if (persoMissionId && a.missionId === persoMissionId) return true;

const m = missionById.get(a.missionId);
if (!m) return false;
return m.statut === "EN_COURS";
});

// 2) Filtres
if (filterMode === "GEN") {
list = list.filter((a) => !a.missionId);
} else if (filterMode === "MISSION") {
list = list.filter((a) => a.missionId);
// ✅ exclure Perso du mode "Par mission"
if (persoMissionId) list = list.filter((a) => a.missionId !== persoMissionId);

if (filterMissionId) list = list.filter((a) => a.missionId === filterMissionId);
} else if (filterMode === "PERSO") {
if (persoMissionId) {
list = list.filter((a) => a.missionId === persoMissionId);
} else {
list = [];
}
}

// 3) Tri métier
return list.sort((a, b) => {
const aIsGen = !a.missionId;
const bIsGen = !b.missionId;

if (aIsGen && !bIsGen) return -1;
if (!aIsGen && bIsGen) return 1;

if (aIsGen && bIsGen) {
const ta = a.dateCreation ? a.dateCreation.getTime() : 0;
const tb = b.dateCreation ? b.dateCreation.getTime() : 0;
return tb - ta;
}

const ma = a.missionId ? missionById.get(a.missionId) : null;
const mb = b.missionId ? missionById.get(b.missionId) : null;

const mta = ma?.dateCreation ? ma.dateCreation.getTime() : 0;
const mtb = mb?.dateCreation ? mb.dateCreation.getTime() : 0;

if (mta !== mtb) return mtb - mta;

const ta = a.dateCreation ? a.dateCreation.getTime() : 0;
const tb = b.dateCreation ? b.dateCreation.getTime() : 0;
return tb - ta;
});
}, [adresses, missionById, filterMode, filterMissionId, persoMissionId]);

// ---------- Helpers UI ----------
function getCardBackground(a: Adresse): string {
return a.missionId ? COLORS.cardMission : COLORS.cardGeneric;
}
function getTextColor(a: Adresse): string {
return a.missionId ? COLORS.textMission : COLORS.textGeneric;
}
function getAffectationLabel(a: Adresse): string {
if (!a.missionId) return "Générique";
if (persoMissionId && a.missionId === persoMissionId) return "Perso";
const m = missionById.get(a.missionId);
return m ? `Mission : ${m.libelle}` : "Mission inconnue";
}

// ---------- Filtres UI ----------
function renderFilterButtons() {
return (
<View style={styles.filterRow}>
<TouchableOpacity
style={[
styles.filterChip,
filterMode === "ALL" ? styles.filterChipActive : null,
]}
onPress={() => {
setFilterMode("ALL");
setFilterMissionId(null);
setFilterMissionPickerOpen(false);
}}
>
<Text
style={[
styles.filterChipText,
filterMode === "ALL" ? styles.filterChipTextActive : null,
]}
>
Toutes
</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.filterChip,
filterMode === "GEN" ? styles.filterChipActive : null,
]}
onPress={() => {
setFilterMode("GEN");
setFilterMissionId(null);
setFilterMissionPickerOpen(false);
}}
>
<Text
style={[
styles.filterChipText,
filterMode === "GEN" ? styles.filterChipTextActive : null,
]}
>
Génériques
</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.filterChip,
filterMode === "MISSION" ? styles.filterChipActive : null,
]}
onPress={() => {
setFilterMode("MISSION");
// pas de reset missionId ici (comme avant), mais on ferme l'open
setFilterMissionPickerOpen(false);
}}
>
<Text
style={[
styles.filterChipText,
filterMode === "MISSION" ? styles.filterChipTextActive : null,
]}
>
Par mission
</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.filterChip,
filterMode === "PERSO" ? styles.filterChipActive : null,
]}
onPress={() => {
setFilterMode("PERSO");
setFilterMissionId(null);
setFilterMissionPickerOpen(false);
}}
>
<Text
style={[
styles.filterChipText,
filterMode === "PERSO" ? styles.filterChipTextActive : null,
]}
>
Perso
</Text>
</TouchableOpacity>
</View>
);
}

function renderFilterMissionPicker() {
if (filterMode !== "MISSION") return null;

// ✅ dropdown filtre mission sans "Perso"
const missionsForFilter = missions.filter(
(m) => normalizeLibelle_(m.libelle) !== "perso"
);

return (
<View style={styles.missionFilterContainer}>
<TouchableOpacity
style={styles.missionFilterButton}
onPress={() => setFilterMissionPickerOpen((prev) => !prev)}
>
<Text style={styles.missionFilterButtonText}>
{filterMissionId
? missionById.get(filterMissionId)?.libelle ?? "Mission inconnue"
: "Choisir une mission"}
</Text>
<Feather
name={filterMissionPickerOpen ? "chevron-up" : "chevron-down"}
size={16}
color={COLORS.text}
/>
</TouchableOpacity>

{filterMissionPickerOpen && (
<View style={styles.missionFilterDropdown}>
<ScrollView
style={{ maxHeight: 200 }}
keyboardShouldPersistTaps="handled"
>
{missionsForFilter.map((m) => (
<TouchableOpacity
key={m.id}
style={styles.missionFilterItem}
onPress={() => {
setFilterMissionId(m.id);
setFilterMissionPickerOpen(false);
}}
>
<Text style={styles.missionFilterItemText}>{m.libelle}</Text>
</TouchableOpacity>
))}
</ScrollView>
</View>
)}
</View>
);
}

// ---------- Rendu carte ----------
const renderAdresseItem = ({ item }: { item: Adresse }) => {
const isEditing = editingId === item.id;
const textColor = getTextColor(item);
const chipColor = textColor;
const title = item.nomCourt || item.libelle;

// ✅ dropdown édition sans "Perso"
const missionsForEdit = missions.filter(
(m) => normalizeLibelle_(m.libelle) !== "perso"
);

return (
<View
style={[
styles.card,
{
backgroundColor: getCardBackground(item),
borderColor: getTextColor(item),
},
]}
>
<View style={styles.cardHeader}>
<View style={{ flex: 1, marginRight: 8 }}>
{isEditing ? (
<>
<TextInput
ref={editingNomCourtRef}
value={editingNomCourt}
onChangeText={setEditingNomCourt}
placeholder="Nom court"
placeholderTextColor={COLORS.muted}
style={[styles.cardTitleInput, { color: textColor }]}
/>
<TextInput
ref={editingLibelleRef}
value={editingLibelle}
onChangeText={setEditingLibelle}
placeholder="Libellé complet"
placeholderTextColor={COLORS.muted}
style={[styles.cardSubtitleInput, { color: textColor }]}
/>
</>
) : (
<>
<Text style={[styles.cardTitle, { color: textColor }]}>
{title}
</Text>
{item.nomCourt ? (
<Text style={[styles.cardSubtitle, { color: textColor }]}>
{item.libelle}
</Text>
) : null}
</>
)}
</View>

<View
style={[
styles.affectationBadge,
{ borderColor: chipColor, backgroundColor: "#FFF" },
]}
>
<Text
style={[styles.affectationBadgeText, { color: chipColor }]}
numberOfLines={2}
>
{getAffectationLabel(item)}
</Text>
</View>
</View>

{isEditing && (
<View style={styles.editAffectationRow}>
<View style={styles.segmentedContainer}>
<TouchableOpacity
style={[
styles.segmentedItem,
editingAffectationType === "GEN"
? styles.segmentedItemActive
: null,
]}
onPress={() => {
blurEditInputs();
setEditingAffectationType("GEN");
setEditingMissionId(null);
setEditMissionPickerOpen(false);
}}
>
<Text
style={[
styles.segmentedItemText,
editingAffectationType === "GEN"
? styles.segmentedItemTextActive
: null,
]}
>
Générique
</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.segmentedItem,
editingAffectationType === "MISSION"
? styles.segmentedItemActive
: null,
]}
onPress={() => {
blurEditInputs();
setEditingAffectationType("MISSION");
}}
>
<Text
style={[
styles.segmentedItemText,
editingAffectationType === "MISSION"
? styles.segmentedItemTextActive
: null,
]}
>
Mission
</Text>
</TouchableOpacity>
</View>

{editingAffectationType === "MISSION" && (
<View style={styles.missionPickerContainer}>
<TouchableOpacity
style={styles.missionPickerButton}
onPress={() => {
blurEditInputs();
requestAnimationFrame(() => {
setEditMissionPickerOpen((prev) => !prev);
});
}}
>
<Text style={styles.missionPickerButtonText}>
{editingMissionId
? missionById.get(editingMissionId)?.libelle ??
"Mission inconnue"
: "Choisir une mission"}
</Text>
<Feather
name={editMissionPickerOpen ? "chevron-up" : "chevron-down"}
size={16}
color={COLORS.text}
/>
</TouchableOpacity>

{editMissionPickerOpen && (
<View style={styles.missionPickerDropdown}>
<ScrollView
style={{ maxHeight: 180 }}
keyboardShouldPersistTaps="handled"
>
{missionsForEdit.map((m) => (
<TouchableOpacity
key={m.id}
style={styles.missionPickerItem}
onPress={() => {
setEditingMissionId(m.id);
setEditMissionPickerOpen(false);
}}
>
<Text style={styles.missionPickerItemText}>
{m.libelle}
</Text>
</TouchableOpacity>
))}
</ScrollView>
</View>
)}
</View>
)}
</View>
)}

<View style={styles.cardActions}>
{isEditing ? (
<>
<TouchableOpacity
delayPressIn={0}
style={[styles.actionButton, styles.saveButton]}
onPress={handleSaveEditAdresse}
>
<Text style={styles.actionButtonTextPrimary}>Enregistrer</Text>
</TouchableOpacity>

<TouchableOpacity
delayPressIn={0}
style={[styles.actionButton, styles.secondaryButton]}
onPress={cancelEditAdresse}
>
<Text style={styles.actionButtonTextSecondary}>Annuler</Text>
</TouchableOpacity>
</>
) : (
<>
<TouchableOpacity
delayPressIn={0}
style={[styles.iconButton, styles.secondaryButton]}
onPress={() => startEditAdresse(item)}
>
<Feather name="edit-3" size={18} color={COLORS.text} />
</TouchableOpacity>

<TouchableOpacity
delayPressIn={0}
style={[styles.iconButton, styles.deleteButton]}
onPress={() => handleDeleteAdresse(item)}
>
<Feather name="trash-2" size={18} color="#FFFFFF" />
</TouchableOpacity>
</>
)}
</View>
</View>
);
};

// ---------- RENDER GLOBAL ----------
return (
<View style={styles.safeRoot}>
<AdressesHeader />

<View style={styles.root}>
<KeyboardAvoidingView
style={{ flex: 1 }}
behavior={Platform.OS === "ios" ? "padding" : undefined}
keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
>
<View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 16 }}>
<Text style={styles.screenTitle}>Adresses</Text>
<Text style={styles.screenSubtitle}>
Créez, affectez et gérez vos adresses génériques ou liées à une
mission.
</Text>

<View style={styles.createBlock}>
<Text style={styles.createLabel}>Adresse</Text>
<TextInput
style={styles.createInput}
placeholder="Saisissez une adresse (min. 3 caractères)"
placeholderTextColor={COLORS.muted}
value={query}
onChangeText={(text) => {
setQuery(text);
setSelectedSuggestion(null);
}}
returnKeyType="done"
/>

{loadingSuggestions && (
<View style={styles.suggestionsLoading}>
<ActivityIndicator size="small" color={COLORS.primary} />
</View>
)}

{suggestions.length > 0 && (
<View style={styles.suggestionsContainer}>
<ScrollView
style={{ maxHeight: 200 }}
keyboardShouldPersistTaps="handled"
>
{suggestions.map((s) => (
<TouchableOpacity
key={s.id}
style={styles.suggestionItem}
onPress={() => handleSelectSuggestion(s)}
>
<Text style={styles.suggestionText}>{s.label}</Text>
</TouchableOpacity>
))}
</ScrollView>
</View>
)}

{selectedSuggestion && (
<View style={styles.selectedSuggestionBlock}>
<Text style={styles.selectedSuggestionLabel}>
Adresse sélectionnée :
</Text>
<Text style={styles.selectedSuggestionText}>
{selectedSuggestion.label}
</Text>

<Text style={styles.createLabel}>Nom court</Text>
<TextInput
ref={createNomCourtRef}
style={styles.createInput}
placeholder="Nom court (ex : Siège, Magasin A...)"
placeholderTextColor={COLORS.muted}
value={createNomCourt}
onChangeText={setCreateNomCourt}
/>

{/* Affectation */}
<View style={styles.createAffectationRow}>
<View style={styles.segmentedContainer}>
<TouchableOpacity
style={[
styles.segmentedItem,
createAffectationType === "GEN"
? styles.segmentedItemActive
: null,
]}
onPress={() => {
blurCreateNomCourt();
setCreateAffectationType("GEN");
setCreateMissionId(null);
setCreateMissionPickerOpen(false);
}}
>
<Text
style={[
styles.segmentedItemText,
createAffectationType === "GEN"
? styles.segmentedItemTextActive
: null,
]}
>
Générique
</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.segmentedItem,
createAffectationType === "MISSION"
? styles.segmentedItemActive
: null,
]}
onPress={() => {
blurCreateNomCourt();
setCreateAffectationType("MISSION");
}}
>
<Text
style={[
styles.segmentedItemText,
createAffectationType === "MISSION"
? styles.segmentedItemTextActive
: null,
]}
>
Mission
</Text>
</TouchableOpacity>

{/* ✅ NOUVEAU : Perso */}
<TouchableOpacity
style={[
styles.segmentedItem,
createAffectationType === "PERSO"
? styles.segmentedItemActive
: null,
]}
onPress={() => {
blurCreateNomCourt();
setCreateAffectationType("PERSO");
// pas de picker mission, on forcera missionId à Perso au save
setCreateMissionId(null);
setCreateMissionPickerOpen(false);
}}
>
<Text
style={[
styles.segmentedItemText,
createAffectationType === "PERSO"
? styles.segmentedItemTextActive
: null,
]}
>
Perso
</Text>
</TouchableOpacity>
</View>

{createAffectationType === "MISSION" && (
<View style={styles.missionPickerContainer}>
<TouchableOpacity
style={styles.missionPickerButton}
onPress={() => {
blurCreateNomCourt();
requestAnimationFrame(() => {
setCreateMissionPickerOpen((prev) => !prev);
});
}}
>
<Text style={styles.missionPickerButtonText}>
{createMissionId
? missionById.get(createMissionId)?.libelle ??
"Mission inconnue"
: "Choisir une mission"}
</Text>
<Feather
name={
createMissionPickerOpen
? "chevron-up"
: "chevron-down"
}
size={16}
color={COLORS.text}
/>
</TouchableOpacity>

{createMissionPickerOpen && (
<View style={styles.missionPickerDropdown}>
<ScrollView
style={{ maxHeight: 180 }}
keyboardShouldPersistTaps="handled"
>
{missionsEnCoursSorted.map((m) => (
<TouchableOpacity
key={m.id}
style={styles.missionPickerItem}
onPress={() => {
setCreateMissionId(m.id);
setCreateMissionPickerOpen(false);
}}
>
<Text style={styles.missionPickerItemText}>
{m.libelle}
</Text>
</TouchableOpacity>
))}
</ScrollView>
</View>
)}
</View>
)}
</View>

<View style={styles.createActionsRow}>
<TouchableOpacity
delayPressIn={0}
style={[
styles.createButton,
(!selectedSuggestion ||
!createNomCourt.trim() ||
(createAffectationType === "MISSION" &&
!createMissionId) ||
(createAffectationType === "PERSO" && !persoMissionId) ||
creating) &&
styles.createButtonDisabled,
]}
disabled={
creating ||
!selectedSuggestion ||
!createNomCourt.trim() ||
(createAffectationType === "MISSION" && !createMissionId) ||
(createAffectationType === "PERSO" && !persoMissionId)
}
onPress={handleCreateAdresse}
>
<Text style={styles.createButtonText}>
{creating ? "..." : "Ajouter l'adresse"}
</Text>
</TouchableOpacity>
</View>
</View>
)}
</View>

{renderFilterButtons()}
{renderFilterMissionPicker()}

<View style={{ flex: 1 }}>
{loading ? (
<View style={styles.loadingContainer}>
<ActivityIndicator color={COLORS.primary} />
</View>
) : filteredSortedAdresses.length === 0 ? (
<View style={styles.emptyContainer}>
<Text style={styles.emptyText}>
Aucune adresse pour le moment. Utilisez le formulaire
ci-dessus pour créer votre première adresse.
</Text>
</View>
) : (
<FlatList
style={{ flex: 1 }}
data={filteredSortedAdresses}
keyExtractor={(item) => item.id}
renderItem={renderAdresseItem}
contentContainerStyle={styles.listContent}
keyboardDismissMode="on-drag"
keyboardShouldPersistTaps="handled"
/>
)}
</View>
</View>
</KeyboardAvoidingView>
</View>
</View>
);
}

const styles = StyleSheet.create({
safeRoot: { flex: 1, backgroundColor: COLORS.primary },
root: { flex: 1, backgroundColor: COLORS.background },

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

container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },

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

createBlock: {
marginBottom: 16,
padding: 12,
backgroundColor: "#FFFFFF",
borderRadius: 12,
borderWidth: 1,
borderColor: COLORS.border,
},
createLabel: {
...baseText,
fontSize: 14,
marginTop: 8,
marginBottom: 4,
color: COLORS.text,
fontWeight: "600",
},
createInput: {
...baseText,
borderWidth: 1,
borderColor: COLORS.border,
borderRadius: 999,
paddingHorizontal: 14,
paddingVertical: 8,
backgroundColor: "#fff",
},
suggestionsLoading: { marginTop: 8 },
suggestionsContainer: {
marginTop: 8,
borderWidth: 1,
borderColor: COLORS.border,
borderRadius: 12,
backgroundColor: "#FFFFFF",
overflow: "hidden",
},
suggestionItem: {
paddingHorizontal: 12,
paddingVertical: 10,
borderBottomWidth: 1,
borderBottomColor: "#F0F4FA",
},
suggestionText: { ...baseText, fontSize: 14, color: COLORS.text },
selectedSuggestionBlock: { marginTop: 12 },
selectedSuggestionLabel: {
...baseText,
fontSize: 13,
color: COLORS.muted,
marginBottom: 4,
},
selectedSuggestionText: {
...baseText,
fontSize: 14,
color: COLORS.text,
marginBottom: 8,
},

createAffectationRow: { marginTop: 8 },
createActionsRow: {
marginTop: 12,
flexDirection: "row",
justifyContent: "flex-end",
},
createButton: {
backgroundColor: COLORS.addButton,
paddingHorizontal: 16,
paddingVertical: 10,
borderRadius: 999,
},
createButtonDisabled: { backgroundColor: "#FFB896" },
createButtonText: { ...baseText, color: "#FFFFFF", fontWeight: "600" },

segmentedContainer: {
flexDirection: "row",
backgroundColor: "#E5EDF5",
borderRadius: 999,
padding: 2,
alignSelf: "flex-start",
},
segmentedItem: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
segmentedItemActive: { backgroundColor: "#FFFFFF" },
segmentedItemText: { ...baseText, fontSize: 12, color: COLORS.text },
segmentedItemTextActive: { fontWeight: "600", color: COLORS.primary },

missionPickerContainer: { marginTop: 8 },
missionPickerButton: {
flexDirection: "row",
alignItems: "center",
justifyContent: "space-between",
borderWidth: 1,
borderColor: COLORS.border,
borderRadius: 999,
paddingHorizontal: 12,
paddingVertical: 8,
backgroundColor: "#FFFFFF",
},
missionPickerButtonText: { ...baseText, fontSize: 13, color: COLORS.text },
missionPickerDropdown: {
marginTop: 4,
borderWidth: 1,
borderColor: COLORS.border,
borderRadius: 12,
backgroundColor: "#FFFFFF",
overflow: "hidden",
},
missionPickerItem: {
paddingHorizontal: 12,
paddingVertical: 10,
borderBottomWidth: 1,
borderBottomColor: "#F0F4FA",
},
missionPickerItemText: { ...baseText, fontSize: 14, color: COLORS.text },

filterRow: {
flexDirection: "row",
alignItems: "center",
marginBottom: 8,
gap: 8,
flexWrap: "wrap",
},
filterChip: {
paddingHorizontal: 12,
paddingVertical: 6,
borderRadius: 999,
borderWidth: 1,
borderColor: COLORS.border,
backgroundColor: "#FFFFFF",
},
filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
filterChipText: { ...baseText, fontSize: 12, color: COLORS.text },
filterChipTextActive: { color: "#FFFFFF", fontWeight: "600" },

missionFilterContainer: { marginBottom: 8 },
missionFilterButton: {
flexDirection: "row",
alignItems: "center",
justifyContent: "space-between",
borderWidth: 1,
borderColor: COLORS.border,
borderRadius: 999,
paddingHorizontal: 12,
paddingVertical: 8,
backgroundColor: "#FFFFFF",
},
missionFilterButtonText: { ...baseText, fontSize: 13, color: COLORS.text },
missionFilterDropdown: {
marginTop: 4,
borderWidth: 1,
borderColor: COLORS.border,
borderRadius: 12,
backgroundColor: "#FFFFFF",
overflow: "hidden",
},
missionFilterItem: {
paddingHorizontal: 12,
paddingVertical: 10,
borderBottomWidth: 1,
borderBottomColor: "#F0F4FA",
},
missionFilterItemText: { ...baseText, fontSize: 14, color: COLORS.text },

listContent: { paddingBottom: 32 },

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
cardHeader: {
flexDirection: "row",
justifyContent: "space-between",
marginBottom: 8,
},
cardTitle: { ...baseText, fontSize: 16, fontWeight: "600" },
cardSubtitle: { ...baseText, fontSize: 13, marginTop: 2 },
cardTitleInput: {
...baseText,
fontSize: 16,
borderBottomWidth: 1,
borderBottomColor: COLORS.border,
paddingVertical: 2,
marginBottom: 4,
},
cardSubtitleInput: {
...baseText,
fontSize: 13,
borderBottomWidth: 1,
borderBottomColor: COLORS.border,
paddingVertical: 2,
},

affectationBadge: {
width: 130,
height: 36,
borderRadius: 10,
borderWidth: 1,
justifyContent: "center",
alignItems: "center",
paddingHorizontal: 4,
},
affectationBadgeText: {
...baseText,
fontSize: 11,
fontWeight: "600",
textAlign: "center",
},

editAffectationRow: { marginBottom: 8 },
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
borderColor: COLORS.border,
backgroundColor: "#FFFFFF",
},
secondaryButton: { backgroundColor: "#FFFFFF", borderColor: COLORS.border },
deleteButton: { borderColor: COLORS.danger, backgroundColor: COLORS.danger },

actionButton: {
paddingHorizontal: 12,
paddingVertical: 8,
borderRadius: 999,
borderWidth: 1,
},
saveButton: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + "10" },
actionButtonTextSecondary: { ...baseText, fontSize: 12, color: COLORS.text },
actionButtonTextPrimary: {
...baseText,
fontSize: 12,
color: COLORS.primary,
fontWeight: "600",
},

loadingContainer: { flex: 1, justifyContent: "center" },
emptyContainer: { paddingTop: 16, paddingBottom: 24 },
emptyText: {
...baseText,
textAlign: "center",
color: COLORS.muted,
fontSize: 14,
},
});
