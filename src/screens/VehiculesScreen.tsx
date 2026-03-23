// src/screens/VehiculesScreen.tsx
import React, { useEffect, useState } from "react";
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
TouchableWithoutFeedback,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
Vehicule,
fetchVehicules,
createVehicule,
updateVehicule,
deleteVehiculeById,
setVehiculeParDefaut,
MotorisationType,
PuissanceType,
VehiculeProprietaire, // ✅ ajouté (dans vehiculesService.ts)
} from "../vehicules/vehiculesService";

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
cardDefault: "#CEF3D7", // véhicule par défaut
cardOther: "#FFE1D7", // autres véhicules
};

const MOTORISATIONS: { value: MotorisationType; label: string }[] = [
{ value: "ELECTRIQUE", label: "Électrique" },
{ value: "HYBRIDE", label: "Hybride" },
{ value: "THERMIQUE", label: "Thermique" },
{ value: "HYDROGENE", label: "Hydrogène" },
];

const PUISSANCES: { value: PuissanceType; label: string }[] = [
{ value: "3CV_ET_MOINS", label: "3 CV et moins" },
{ value: "4CV", label: "4 CV" },
{ value: "5CV", label: "5 CV" },
{ value: "6CV", label: "6 CV" },
{ value: "7CV_ET_PLUS", label: "7 CV et plus" },
];

const PROPRIETAIRES: { value: VehiculeProprietaire; label: string }[] = [
{ value: "PERSONNEL", label: "Personnel" },
{ value: "ENTREPRISE", label: "Entreprise" },
];

const baseText: any = {
fontFamily: "Inter",
};

/* =======================
HEADER (IDENTIQUE MISSIONS)
======================= */
function VehiculesHeader() {
const insets = useSafeAreaInsets();

return (
<View style={[styles.header]}>
<View style={styles.headerRow}>
<View>
<Text style={styles.headerTitle}>SASU – Notes de frais</Text>
<Text style={styles.headerSubtitle}>Gestion des véhicules</Text>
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

export default function VehiculesScreen() {
const [vehicules, setVehicules] = useState<Vehicule[]>([]);
const [loading, setLoading] = useState(true);

// Création
const [nom, setNom] = useState("");
const [plaque, setPlaque] = useState("");
const [motorisation, setMotorisation] =
useState<MotorisationType>("THERMIQUE");
const [puissance, setPuissance] = useState<PuissanceType>("5CV");
const [proprietaire, setProprietaire] =
useState<VehiculeProprietaire>("PERSONNEL"); // ✅ ajouté
const [createIsDefault, setCreateIsDefault] = useState(false);
const [creating, setCreating] = useState(false);

// Édition
const [editingId, setEditingId] = useState<string | null>(null);
const [editingNom, setEditingNom] = useState("");
const [editingPlaque, setEditingPlaque] = useState("");
const [editingMotorisation, setEditingMotorisation] =
useState<MotorisationType>("THERMIQUE");
const [editingPuissance, setEditingPuissance] =
useState<PuissanceType>("5CV");
const [editingProprietaire, setEditingProprietaire] =
useState<VehiculeProprietaire>("PERSONNEL"); // ✅ ajouté
const [editingIsDefault, setEditingIsDefault] = useState(false);

async function loadVehicules() {
setLoading(true);
try {
const data = await fetchVehicules();
setVehicules(data);
} catch (e) {
console.error("Erreur fetchVehicules", e);
Alert.alert("Erreur", "Impossible de charger les véhicules.");
} finally {
setLoading(false);
}
}

useEffect(() => {
loadVehicules();
}, []);

function resetCreateForm() {
setNom("");
setPlaque("");
setMotorisation("THERMIQUE");
setPuissance("5CV");
setProprietaire("PERSONNEL"); // ✅ ajouté
setCreateIsDefault(false);
}

async function handleCreateVehicule() {
if (!nom.trim()) {
Alert.alert("Nom du véhicule", "Veuillez saisir un nom de véhicule.");
return;
}
if (!plaque.trim()) {
Alert.alert("Plaque d'immatriculation", "Veuillez saisir la plaque.");
return;
}

setCreating(true);
try {
const id = await createVehicule({
nom: nom.trim(),
plaque: plaque.trim(),
motorisation,
puissance,
proprietaire, // ✅ ajouté
isDefault: createIsDefault,
});

if (createIsDefault) {
await setVehiculeParDefaut(id);
}

resetCreateForm();
await loadVehicules();
Keyboard.dismiss();
} catch (e) {
console.error("Erreur createVehicule", e);
Alert.alert("Erreur", "Impossible de créer le véhicule.");
} finally {
setCreating(false);
}
}

function startEdit(v: Vehicule) {
setEditingId(v.id);
setEditingNom(v.nom);
setEditingPlaque(v.plaque);
setEditingMotorisation(v.motorisation);
setEditingPuissance(v.puissance);
setEditingProprietaire(v.proprietaire ?? "PERSONNEL"); // ✅ ajouté
setEditingIsDefault(v.statut === "DEFAULT");
}

function cancelEdit() {
setEditingId(null);
setEditingNom("");
setEditingPlaque("");
setEditingMotorisation("THERMIQUE");
setEditingPuissance("5CV");
setEditingProprietaire("PERSONNEL"); // ✅ ajouté
setEditingIsDefault(false);
Keyboard.dismiss();
}

async function handleSaveEdit() {
if (!editingId) return;
if (!editingNom.trim()) {
Alert.alert("Nom du véhicule", "Veuillez saisir un nom de véhicule.");
return;
}
if (!editingPlaque.trim()) {
Alert.alert("Plaque d'immatriculation", "Veuillez saisir la plaque.");
return;
}

try {
await updateVehicule(editingId, {
nom: editingNom.trim(),
plaque: editingPlaque.trim(),
motorisation: editingMotorisation,
puissance: editingPuissance,
proprietaire: editingProprietaire, // ✅ ajouté
statut: editingIsDefault ? "DEFAULT" : null,
});

if (editingIsDefault) {
await setVehiculeParDefaut(editingId);
}

cancelEdit();
await loadVehicules();
} catch (e) {
console.error("Erreur updateVehicule", e);
Alert.alert("Erreur", "Impossible de mettre à jour le véhicule.");
}
}

async function handleDelete(v: Vehicule) {
Alert.alert(
"Supprimer le véhicule",
`Voulez-vous vraiment supprimer le véhicule "${v.nom}" ?`,
[
{ text: "Annuler", style: "cancel" },
{
text: "Supprimer",
style: "destructive",
onPress: async () => {
try {
await deleteVehiculeById(v.id);
await loadVehicules();
} catch (e) {
console.error("Erreur deleteVehicule", e);
Alert.alert("Erreur", "Impossible de supprimer le véhicule.");
}
},
},
]
);
}

function isDefault(v: Vehicule): boolean {
return v.statut === "DEFAULT";
}

function getCardBackground(v: Vehicule): string {
return isDefault(v) ? COLORS.cardDefault : COLORS.cardOther;
}

function getTextColor(v: Vehicule): string {
return isDefault(v) ? COLORS.success : COLORS.danger;
}

const renderVehicule = ({ item }: { item: Vehicule }) => {
const editing = editingId === item.id;
const textColor = getTextColor(item);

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
{editing ? (
<>
<TextInput
value={editingNom}
onChangeText={setEditingNom}
placeholder="Nom du véhicule"
placeholderTextColor={COLORS.muted}
style={[styles.cardTitleInput, { color: textColor }]}
/>
<TextInput
value={editingPlaque}
onChangeText={setEditingPlaque}
placeholder="Plaque d'immatriculation"
placeholderTextColor={COLORS.muted}
style={[styles.cardSubtitleInput, { color: textColor }]}
/>
</>
) : (
<>
<Text style={[styles.cardTitle, { color: textColor }]}>
{item.nom}
</Text>
<Text style={[styles.cardSubtitle, { color: textColor }]}>
Plaque : {item.plaque}
</Text>
</>
)}
</View>

<View
style={[
styles.statusBadge,
{ borderColor: textColor, backgroundColor: "#FFFFFF" },
]}
>
<Text style={[styles.statusBadgeText, { color: textColor }]}>
{isDefault(item) ? "Véhicule par défaut" : "Véhicule secondaire"}
</Text>
</View>
</View>

<View style={styles.cardMetaBlock}>
{editing ? (
<>
{/* ✅ Sélecteur propriétaire */}
<View style={{ marginBottom: 6 }}>
<Text style={[styles.metaLabel, { color: textColor }]}>
Propriétaire
</Text>
<View style={styles.chipScrollContainer}>
<ScrollView
horizontal
showsHorizontalScrollIndicator={false}
contentContainerStyle={styles.chipGroup}
>
{PROPRIETAIRES.map((p) => {
const active = editingProprietaire === p.value;
return (
<TouchableOpacity
key={p.value}
style={[styles.chip, active ? styles.chipActive : null]}
onPress={() => setEditingProprietaire(p.value)}
>
<Text
style={[
styles.chipText,
active ? styles.chipTextActive : null,
]}
>
{p.label}
</Text>
</TouchableOpacity>
);
})}
</ScrollView>
</View>
</View>

<View style={{ marginBottom: 6 }}>
<Text style={[styles.metaLabel, { color: textColor }]}>
Motorisation
</Text>
<View style={styles.chipScrollContainer}>
<ScrollView
horizontal
showsHorizontalScrollIndicator={false}
contentContainerStyle={styles.chipGroup}
>
{MOTORISATIONS.map((m) => {
const active = editingMotorisation === m.value;
return (
<TouchableOpacity
key={m.value}
style={[styles.chip, active ? styles.chipActive : null]}
onPress={() => setEditingMotorisation(m.value)}
>
<Text
style={[
styles.chipText,
active ? styles.chipTextActive : null,
]}
>
{m.label}
</Text>
</TouchableOpacity>
);
})}
</ScrollView>
</View>
</View>

<View>
<Text style={[styles.metaLabel, { color: textColor }]}>
Puissance
</Text>
<View style={styles.chipScrollContainer}>
<ScrollView
horizontal
showsHorizontalScrollIndicator={false}
contentContainerStyle={styles.chipGroup}
>
{PUISSANCES.map((p) => {
const active = editingPuissance === p.value;
return (
<TouchableOpacity
key={p.value}
style={[styles.chip, active ? styles.chipActive : null]}
onPress={() => setEditingPuissance(p.value)}
>
<Text
style={[
styles.chipText,
active ? styles.chipTextActive : null,
]}
>
{p.label}
</Text>
</TouchableOpacity>
);
})}
</ScrollView>
</View>
</View>
</>
) : (
<View style={{ flexDirection: "row" }}>
<View style={{ flex: 1, marginRight: 8 }}>
<Text style={[styles.metaLabel, { color: textColor }]}>
Propriétaire
</Text>
<Text style={[styles.metaText, { color: textColor }]}>
{item.proprietaire === "ENTREPRISE" ? "Entreprise" : "Personnel"}
</Text>

<Text style={[styles.metaLabel, { color: textColor, marginTop: 8 }]}>
Motorisation
</Text>
<Text style={[styles.metaText, { color: textColor }]}>
{MOTORISATIONS.find((m) => m.value === item.motorisation)?.label}
</Text>
</View>
<View style={{ flex: 1 }}>
<Text style={[styles.metaLabel, { color: textColor }]}>
Puissance
</Text>
<Text style={[styles.metaText, { color: textColor }]}>
{PUISSANCES.find((p) => p.value === item.puissance)?.label}
</Text>
</View>
</View>
)}
</View>

{editing && (
<View style={styles.defaultRow}>
<TouchableOpacity
style={styles.defaultToggle}
onPress={() => setEditingIsDefault((prev) => !prev)}
>
<View
style={[
styles.defaultToggleIcon,
editingIsDefault
? styles.defaultToggleIconActive
: styles.defaultToggleIconInactive,
]}
>
{editingIsDefault && (
<Feather name="check" size={14} color="#FFFFFF" />
)}
</View>
<Text style={[styles.defaultToggleText, { color: textColor }]}>
Véhicule par défaut
</Text>
</TouchableOpacity>
</View>
)}

<View style={styles.cardActions}>
{editing ? (
<>
<TouchableOpacity
delayPressIn={0}
style={[styles.actionButton, styles.saveButton]}
onPress={handleSaveEdit}
>
<Text style={styles.actionButtonTextPrimary}>Enregistrer</Text>
</TouchableOpacity>

<TouchableOpacity
delayPressIn={0}
style={[styles.actionButton, styles.secondaryButton]}
onPress={cancelEdit}
>
<Text style={styles.actionButtonTextSecondary}>Annuler</Text>
</TouchableOpacity>
</>
) : (
<>
<TouchableOpacity
delayPressIn={0}
style={[styles.iconButton, styles.secondaryButton]}
onPress={() => startEdit(item)}
>
<Feather name="edit-3" size={18} color={COLORS.text} />
</TouchableOpacity>

<TouchableOpacity
delayPressIn={0}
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
<VehiculesHeader />

<View style={styles.root}>
<KeyboardAvoidingView
style={styles.container}
behavior={Platform.OS === "ios" ? "padding" : undefined}
keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
>
<View style={{ flex: 1 }}>
<Text style={styles.screenTitle}>Véhicules</Text>
<Text style={styles.screenSubtitle}>
Créez, mettez à jour vos véhicules et définissez celui par défaut.
</Text>

{/* ✅ Dismiss clavier uniquement sur la zone "formulaire" (ne bloque pas le scroll liste) */}
<TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
<View style={styles.createBlock}>
<Text style={styles.createLabel}>Nom du véhicule</Text>
<TextInput
style={styles.createInput}
placeholder="Ex : Tesla Model 3"
placeholderTextColor={COLORS.muted}
value={nom}
onChangeText={setNom}
/>

<Text style={styles.createLabel}>Plaque d'immatriculation</Text>
<TextInput
style={styles.createInput}
placeholder="Ex : AB-123-CD"
placeholderTextColor={COLORS.muted}
value={plaque}
onChangeText={setPlaque}
autoCapitalize="characters"
/>

{/* ✅ Sélecteur propriétaire */}
<View style={{ marginTop: 6 }}>
<Text style={styles.createLabel}>Propriétaire</Text>
<View style={styles.chipScrollContainer}>
<ScrollView
horizontal
showsHorizontalScrollIndicator={false}
contentContainerStyle={styles.chipGroup}
keyboardShouldPersistTaps="handled"
>
{PROPRIETAIRES.map((p) => {
const active = proprietaire === p.value;
return (
<TouchableOpacity
key={p.value}
style={[styles.chip, active ? styles.chipActive : null]}
onPress={() => setProprietaire(p.value)}
>
<Text
style={[
styles.chipText,
active ? styles.chipTextActive : null,
]}
>
{p.label}
</Text>
</TouchableOpacity>
);
})}
</ScrollView>
</View>
</View>

<View style={{ marginTop: 6 }}>
<Text style={styles.createLabel}>Motorisation</Text>
<View style={styles.chipScrollContainer}>
<ScrollView
horizontal
showsHorizontalScrollIndicator={false}
contentContainerStyle={styles.chipGroup}
keyboardShouldPersistTaps="handled"
>
{MOTORISATIONS.map((m) => {
const active = motorisation === m.value;
return (
<TouchableOpacity
key={m.value}
style={[styles.chip, active ? styles.chipActive : null]}
onPress={() => setMotorisation(m.value)}
>
<Text
style={[
styles.chipText,
active ? styles.chipTextActive : null,
]}
>
{m.label}
</Text>
</TouchableOpacity>
);
})}
</ScrollView>
</View>
</View>

<View style={{ marginTop: 4 }}>
<Text style={styles.createLabel}>Puissance administrative</Text>
<View style={styles.chipScrollContainer}>
<ScrollView
horizontal
showsHorizontalScrollIndicator={false}
contentContainerStyle={styles.chipGroup}
keyboardShouldPersistTaps="handled"
>
{PUISSANCES.map((p) => {
const active = puissance === p.value;
return (
<TouchableOpacity
key={p.value}
style={[styles.chip, active ? styles.chipActive : null]}
onPress={() => setPuissance(p.value)}
>
<Text
style={[
styles.chipText,
active ? styles.chipTextActive : null,
]}
>
{p.label}
</Text>
</TouchableOpacity>
);
})}
</ScrollView>
</View>
</View>

<View style={styles.defaultRow}>
<TouchableOpacity
style={styles.defaultToggle}
onPress={() => setCreateIsDefault((prev) => !prev)}
>
<View
style={[
styles.defaultToggleIcon,
createIsDefault
? styles.defaultToggleIconActive
: styles.defaultToggleIconInactive,
]}
>
{createIsDefault && (
<Feather name="check" size={14} color="#FFFFFF" />
)}
</View>
<Text style={styles.defaultToggleText}>
Définir comme véhicule par défaut
</Text>
</TouchableOpacity>
</View>

<View style={styles.createActionsRow}>
<TouchableOpacity
delayPressIn={0}
style={[
styles.createButton,
(!nom.trim() || !plaque.trim() || creating) &&
styles.createButtonDisabled,
]}
disabled={creating || !nom.trim() || !plaque.trim()}
onPress={handleCreateVehicule}
>
<Text style={styles.createButtonText}>
{creating ? "..." : "Ajouter le véhicule"}
</Text>
</TouchableOpacity>
</View>
</View>
</TouchableWithoutFeedback>

{loading ? (
<View style={styles.loadingContainer}>
<ActivityIndicator color={COLORS.primary} />
</View>
) : vehicules.length === 0 ? (
<View style={styles.emptyContainer}>
<Text style={styles.emptyText}>
Aucun véhicule pour le moment. Utilisez le formulaire ci-dessus
pour créer votre premier véhicule.
</Text>
</View>
) : (
<FlatList
data={vehicules}
keyExtractor={(item) => item.id}
renderItem={renderVehicule}
contentContainerStyle={styles.listContent}
keyboardDismissMode="on-drag"
keyboardShouldPersistTaps="handled"
onScrollBeginDrag={Keyboard.dismiss} // ✅ important : dismiss sans bloquer le scroll
/>
)}
</View>
</KeyboardAvoidingView>
</View>
</View>
);
}

const styles = StyleSheet.create({
safeRoot: { flex: 1, backgroundColor: COLORS.primary },
root: { flex: 1, backgroundColor: COLORS.background },

/* ✅ Header identique Missions */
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
marginBottom: 12,
},

createBlock: {
marginBottom: 12,
paddingHorizontal: 12,
paddingVertical: 10,
backgroundColor: "#FFFFFF",
borderRadius: 12,
borderWidth: 1,
borderColor: "#102A43",
shadowColor: "#000",
shadowOpacity: 0.14,
shadowRadius: 4,
shadowOffset: { width: 0, height: 4 },
elevation: 4,
},
createLabel: {
...baseText,
fontSize: 13,
marginTop: 4,
marginBottom: 2,
color: COLORS.text,
fontWeight: "600",
},
createInput: {
...baseText,
borderWidth: 1,
borderColor: COLORS.border,
borderRadius: 999,
paddingHorizontal: 14,
paddingVertical: 7,
backgroundColor: "#fff",
},
createActionsRow: {
marginTop: 8,
flexDirection: "row",
justifyContent: "flex-end",
},
createButton: {
backgroundColor: COLORS.addButton,
paddingHorizontal: 16,
paddingVertical: 9,
borderRadius: 999,
},
createButtonDisabled: { backgroundColor: "#FFB896" },
createButtonText: {
...baseText,
color: "#FFFFFF",
fontWeight: "600",
fontSize: 14,
},

chipScrollContainer: { marginTop: 2 },
chipGroup: { flexDirection: "row", alignItems: "center" },
chip: {
paddingHorizontal: 10,
paddingVertical: 5,
borderRadius: 999,
borderWidth: 1,
borderColor: COLORS.border,
backgroundColor: "#FFFFFF",
marginRight: 8,
},
chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
chipText: { ...baseText, fontSize: 12, color: COLORS.text },
chipTextActive: { color: "#FFFFFF", fontWeight: "600" },

defaultRow: { marginTop: 8 },
defaultToggle: { flexDirection: "row", alignItems: "center" },
defaultToggleIcon: {
width: 20,
height: 20,
borderRadius: 999,
justifyContent: "center",
alignItems: "center",
marginRight: 8,
borderWidth: 1,
},
defaultToggleIconActive: {
backgroundColor: COLORS.success,
borderColor: COLORS.success,
},
defaultToggleIconInactive: {
backgroundColor: "#FFFFFF",
borderColor: COLORS.border,
},
defaultToggleText: { ...baseText, fontSize: 13, color: COLORS.text },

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
marginBottom: 6,
},
cardTitle: { ...baseText, fontSize: 16, fontWeight: "600" },
cardSubtitle: { ...baseText, fontSize: 13, marginTop: 1 },
cardTitleInput: {
...baseText,
fontSize: 16,
borderBottomWidth: 1,
borderBottomColor: COLORS.border,
paddingVertical: 2,
marginBottom: 3,
},
cardSubtitleInput: {
...baseText,
fontSize: 13,
borderBottomWidth: 1,
borderBottomColor: COLORS.border,
paddingVertical: 2,
},
statusBadge: {
width: 140,
height: 30,
borderRadius: 10,
borderWidth: 1,
justifyContent: "center",
alignItems: "center",
paddingHorizontal: 4,
},
statusBadgeText: {
...baseText,
fontSize: 11,
fontWeight: "600",
textAlign: "center",
},

cardMetaBlock: { marginBottom: 6 },
metaLabel: { ...baseText, fontSize: 12, fontWeight: "600" },
metaText: { ...baseText, fontSize: 13 },

cardActions: {
flexDirection: "row",
justifyContent: "flex-end",
gap: 8,
flexWrap: "wrap",
},
iconButton: {
width: 36,
height: 36,
borderRadius: 8,
alignItems: "center",
justifyContent: "center",
borderWidth: 1,
borderColor: COLORS.border,
backgroundColor: "#FFFFFF",
},
actionButton: {
paddingHorizontal: 12,
paddingVertical: 7,
borderRadius: 999,
borderWidth: 1,
},
secondaryButton: { backgroundColor: "#FFFFFF", borderColor: COLORS.border },
saveButton: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + "10" },
deleteButton: { borderColor: COLORS.danger, backgroundColor: COLORS.danger },
actionButtonTextSecondary: { ...baseText, fontSize: 12, color: COLORS.text },
actionButtonTextPrimary: {
...baseText,
fontSize: 12,
color: COLORS.primary,
fontWeight: "600",
},

loadingContainer: { flex: 1, justifyContent: "center" },
emptyContainer: { paddingTop: 24, paddingBottom: 20 },
emptyText: { ...baseText, textAlign: "center", color: COLORS.muted, fontSize: 14 },
});