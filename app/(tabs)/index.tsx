// app/(tabs)/index.tsx
import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  Pressable,
  Platform,
  Alert,
  Image,
  Dimensions,
} from "react-native";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";
import { AntDesign, Entypo } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";

import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../src/firebase/firebaseConfig";

const COLORS = {
  background: "#E8F1F5",
  primary: "#1A3A52",
  titleText: "#2D5F7E",
  text: "#102A43",
  muted: "#6B7B93",
  border: "#D0D7E2",

  // cartes rondes
  c1bg: "#9A2900",
  c1text: "#FFE1D7",

  c2bg: "#9A4500",
  c2text: "#FFE8D7",

  c3bg: "#6B7D00",
  c3text: "#F3F3CE",

  c4bg: "#1E7D34",
  c4text: "#CEF3D7",

  // histogramme
  dep: "#1A3A52",
  bouche: "#FF6B35",
  autres: "#6B7B93",

  white: "#FFFFFF",
};

const baseText: any = { fontFamily: "Inter" };
const { height: SCREEN_HEIGHT } = Dimensions.get("window"); // (tu peux le garder même si non utilisé)

type MonthKey = string;
type Serie = { dep: number; bouche: number; autres: number; total: number };

type PaidPdfItem = {
  id: string;
  libelle: string;
  recuPdfUrl: string | null;
};

type ExcelItem = {
  id: string;
  libelle: string;
  excelUrl: string; // CSV URL stocké dans notesDeFrais.excelUrl
};

const pad2 = (n: number) => String(n).padStart(2, "0");
const monthKey = (d: Date): MonthKey => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
const monthLabelFR = (d: Date) => `${pad2(d.getMonth() + 1)}-${String(d.getFullYear()).slice(-2)}`;

function buildLast12MonthsAsc(): Date[] {
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), 1);
  const arr: Date[] = [];
  for (let i = 11; i >= 0; i--) arr.push(new Date(base.getFullYear(), base.getMonth() - i, 1));
  return arr;
}

function roundEuro(n: number) {
  return `${Math.round(n).toLocaleString("fr-FR")} €`;
}

function toDate(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v?.toDate === "function") {
    const d = v.toDate();
    return d instanceof Date ? d : null;
  }
  return null;
}

/* =======================
   HEADER HYBRIDE
======================= */

function HybridHeader() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.hybridHeader]}>
      <View style={styles.headerTopRow}>
        <View>
          <Text style={styles.hybridTitle}>SASU – Notes de frais</Text>
          <Text style={styles.hybridSubtitle}>Quelques chiffres</Text>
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

const stylesVars = { barMaxWidth: 220 };

// VSC peut râler sur documentDirectory/cacheDirectory selon types → on force via any.
// Runtime (dev build) : ça existe normalement.
function tryGetBaseDir(): string | null {
  const fsAny: any = FileSystem;
  const base = fsAny.documentDirectory ?? fsAny.cacheDirectory ?? null;
  return typeof base === "string" ? base : null;
}

function localNameFromLibelle(libelle: string, ext: string) {
  const safe = String(libelle ?? "fichier")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${safe || "fichier"}.${ext}`;
}

export default function AccueilScreen() {
  // Compteurs cartes
  const [nbNotesSoumises, setNbNotesSoumises] = useState(0);
  const [nbNotesApprouvees, setNbNotesApprouvees] = useState(0);
  const [nbNotesPayees, setNbNotesPayees] = useState(0);
  const [nbFraisEnregistres, setNbFraisEnregistres] = useState(0);

  // Modales listes
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  // Listes
  const [paidPdfs, setPaidPdfs] = useState<PaidPdfItem[]>([]);
  const [excelNotes, setExcelNotes] = useState<ExcelItem[]>([]);

  // Histogramme
  const [depByMonth, setDepByMonth] = useState<Record<MonthKey, number>>({});
  const [boucheByMonth, setBoucheByMonth] = useState<Record<MonthKey, number>>({});
  const [autresByMonth, setAutresByMonth] = useState<Record<MonthKey, number>>({});
  const [loadingChart, setLoadingChart] = useState(true);

  const monthsAsc = useMemo(() => buildLast12MonthsAsc(), []);
  const monthKeys = useMemo(() => monthsAsc.map(monthKey), [monthsAsc]);
  const monthsDesc = useMemo(() => [...monthsAsc].reverse(), [monthsAsc]);

  const initZeroMap = useMemo(() => {
    const m: Record<MonthKey, number> = {};
    monthKeys.forEach((k) => (m[k] = 0));
    return m;
  }, [monthKeys]);

  // ---- NotesDeFrais : compteurs + liste payées(pdf) + liste soumises(csv)
  useEffect(() => {
    const colRef = collection(db, "notesDeFrais");

    const unsubSoumises = onSnapshot(
      query(colRef, where("statut", "==", "SOUMISE")),
      (snap) => {
        setNbNotesSoumises(snap.size);

        const list: ExcelItem[] = [];
        snap.forEach((d) => {
          const data: any = d.data();
          const excelUrl = data?.excelUrl ? String(data.excelUrl) : "";
          if (!excelUrl) return;

          list.push({
            id: d.id,
            libelle: String(data?.libelle ?? "Sans libellé"),
            excelUrl,
          });
        });

        list.sort((a, b) => b.libelle.localeCompare(a.libelle, "fr", { sensitivity: "base" }));
        setExcelNotes(list);
      },
      () => {
        setNbNotesSoumises(0);
        setExcelNotes([]);
      }
    );

    const unsubApprouvees = onSnapshot(
      query(colRef, where("statut", "==", "APPROUVEE")),
      (snap) => setNbNotesApprouvees(snap.size),
      () => setNbNotesApprouvees(0)
    );

    const unsubPayees = onSnapshot(
      query(colRef, where("statut", "==", "PAYEE")),
      (snap) => {
        setNbNotesPayees(snap.size);

        const list: PaidPdfItem[] = [];
        snap.forEach((d) => {
          const data: any = d.data();
          list.push({
            id: d.id,
            libelle: String(data?.libelle ?? "Sans libellé"),
            recuPdfUrl: data?.recuPdfUrl ? String(data.recuPdfUrl) : null,
          });
        });

        list.sort((a, b) => b.libelle.localeCompare(a.libelle, "fr", { sensitivity: "base" }));
        setPaidPdfs(list);
      },
      () => {
        setNbNotesPayees(0);
        setPaidPdfs([]);
      }
    );

    return () => {
      unsubSoumises();
      unsubApprouvees();
      unsubPayees();
    };
  }, []);

  // ---- Frais ENREGISTRE (3 collections)
  useEffect(() => {
    let dep = 0;
    let bouche = 0;
    let autres = 0;

    const recompute = () => setNbFraisEnregistres(dep + bouche + autres);

    const unsubDep = onSnapshot(
      query(collection(db, "deplacements"), where("statut", "==", "ENREGISTRE")),
      (snap) => {
        dep = snap.size;
        recompute();
      },
      () => {
        dep = 0;
        recompute();
      }
    );

    const unsubBouche = onSnapshot(
      query(collection(db, "fraisBouche"), where("statut", "==", "ENREGISTRE")),
      (snap) => {
        bouche = snap.size;
        recompute();
      },
      () => {
        bouche = 0;
        recompute();
      }
    );

    const unsubAutres = onSnapshot(
      query(collection(db, "autresFrais"), where("statut", "==", "ENREGISTRE")),
      (snap) => {
        autres = snap.size;
        recompute();
      },
      () => {
        autres = 0;
        recompute();
      }
    );

    return () => {
      unsubDep();
      unsubBouche();
      unsubAutres();
    };
  }, []);

  // ---- Histogramme
  useEffect(() => {
    setLoadingChart(true);

    const unsubDep = onSnapshot(
      collection(db, "deplacements"),
      (snap) => {
        const next = { ...initZeroMap };
        snap.forEach((doc) => {
          const data: any = doc.data();
          const d = toDate(data?.date);
          if (!d) return;

          const k = monthKey(new Date(d.getFullYear(), d.getMonth(), 1));
          if (next[k] === undefined) return;

          const amt = typeof data?.montant === "number" ? data.montant : 0;
          if (!amt) return;
          next[k] += amt;
        });
        setDepByMonth(next);
        setLoadingChart(false);
      },
      () => {
        setDepByMonth({ ...initZeroMap });
        setLoadingChart(false);
      }
    );

    const unsubBouche = onSnapshot(
      collection(db, "fraisBouche"),
      (snap) => {
        const next = { ...initZeroMap };
        snap.forEach((doc) => {
          const data: any = doc.data();
          const d = toDate(data?.date);
          if (!d) return;

          const k = monthKey(new Date(d.getFullYear(), d.getMonth(), 1));
          if (next[k] === undefined) return;

          const amt =
            typeof data?.montantTtc === "number"
              ? data.montantTtc
              : typeof data?.montantTTC === "number"
              ? data.montantTTC
              : 0;
          if (!amt) return;
          next[k] += amt;
        });
        setBoucheByMonth(next);
        setLoadingChart(false);
      },
      () => {
        setBoucheByMonth({ ...initZeroMap });
        setLoadingChart(false);
      }
    );

    const unsubAutres = onSnapshot(
      collection(db, "autresFrais"),
      (snap) => {
        const next = { ...initZeroMap };
        snap.forEach((doc) => {
          const data: any = doc.data();
          const d = toDate(data?.date);
          if (!d) return;

          const k = monthKey(new Date(d.getFullYear(), d.getMonth(), 1));
          if (next[k] === undefined) return;

          const amt = typeof data?.montantTtc === "number" ? data.montantTtc : 0;
          if (!amt) return;
          next[k] += amt;
        });
        setAutresByMonth(next);
        setLoadingChart(false);
      },
      () => {
        setAutresByMonth({ ...initZeroMap });
        setLoadingChart(false);
      }
    );

    return () => {
      unsubDep();
      unsubBouche();
      unsubAutres();
    };
  }, [initZeroMap]);

  const serieByMonth: Record<MonthKey, Serie> = useMemo(() => {
    const out: Record<MonthKey, Serie> = {};
    for (const k of monthKeys) {
      const dep = depByMonth[k] ?? 0;
      const bouche = boucheByMonth[k] ?? 0;
      const autres = autresByMonth[k] ?? 0;
      out[k] = { dep, bouche, autres, total: dep + bouche + autres };
    }
    return out;
  }, [monthKeys, depByMonth, boucheByMonth, autresByMonth]);

  const maxTotal = useMemo(() => {
    const vals = monthKeys.map((k) => serieByMonth[k]?.total || 0);
    return Math.max(1, ...vals);
  }, [monthKeys, serieByMonth]);

  const downloadToLocalOrNull = useCallback(async (url: string, filename: string) => {
    const base = tryGetBaseDir();
    if (!base) return null;

    const localUri = `${base}${filename}`;
    try {
      const res = await FileSystem.downloadAsync(url, localUri);
      return res.uri;
    } catch (e) {
      console.warn("downloadAsync failed, fallback remote", e);
      return null;
    }
  }, []);

  const openUri = useCallback(async (uri: string) => {
    await WebBrowser.openBrowserAsync(uri, {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
      controlsColor: COLORS.primary,
    });
  }, []);

  const shareUri = useCallback(
    async (uri: string) => {
      const ok = await Sharing.isAvailableAsync();
      if (!ok) {
        await openUri(uri);
        return;
      }
      try {
        await Sharing.shareAsync(uri);
      } catch (e) {
        console.warn("shareAsync failed, fallback open", e);
        await openUri(uri);
      }
    },
    [openUri]
  );

  const handleShareRemote = useCallback(
    async (url: string, libelle: string, ext: string) => {
      try {
        const filename = localNameFromLibelle(libelle, ext);
        const localUri = await downloadToLocalOrNull(url, filename);
        await shareUri(localUri ?? url);
      } catch (e) {
        console.error("Share file error", e);
        Alert.alert("Erreur", "Impossible de partager le fichier.");
      }
    },
    [downloadToLocalOrNull, shareUri]
  );

  return (
    <View style={styles.safeRoot}>
      <HybridHeader />

      <View style={styles.root}>
        <SafeAreaView edges={["left", "right"]} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.container}>
            <Text style={styles.screenTitle}>Accueil</Text>

            <Text style={styles.sectionSubtitle}>Synthèse des volumes de frais et de notes</Text>

            <View style={styles.circleRow}>
              <CircleCard label="Frais" value={nbFraisEnregistres} bg={COLORS.c1bg} text={COLORS.c1text} />

              <CircleCard
                label="Soumises"
                value={nbNotesSoumises}
                bg={COLORS.c2bg}
                text={COLORS.c2text}
                badgeLabel={excelNotes.length > 0 ? "CSV" : undefined}
                onPress={() => setCsvModalOpen(true)}
              />

              <CircleCard label="Approuvées" value={nbNotesApprouvees} bg={COLORS.c3bg} text={COLORS.c3text} />

              <CircleCard
                label="Payées"
                value={nbNotesPayees}
                bg={COLORS.c4bg}
                text={COLORS.c4text}
                badgeLabel={paidPdfs.length > 0 ? "PDF" : undefined}
                onPress={() => setPdfModalOpen(true)}
              />
            </View>

            <Text style={[styles.sectionSubtitle, { marginTop: 14 }]}>Synthèse des montants sur 12 mois glissants</Text>

            <View style={styles.chartCard}>
              {loadingChart ? (
                <View style={{ paddingVertical: 22 }}>
                  <ActivityIndicator color={COLORS.primary} />
                </View>
              ) : (
                <View style={styles.hChart}>
                  {monthsDesc.map((m) => {
                    const k = monthKey(m);
                    const s = serieByMonth[k];

                    const depW = (s.dep / maxTotal) * stylesVars.barMaxWidth;
                    const boucheW = (s.bouche / maxTotal) * stylesVars.barMaxWidth;
                    const autresW = (s.autres / maxTotal) * stylesVars.barMaxWidth;

                    return (
                      <View key={k} style={styles.hRow}>
                        <Text style={styles.hMonth}>{monthLabelFR(m)}</Text>

                        <View style={styles.hBarWrap}>
                          <View style={[styles.hSeg, { width: depW, backgroundColor: COLORS.dep }]} />
                          <View style={[styles.hSeg, { width: boucheW, backgroundColor: COLORS.bouche }]} />
                          <View style={[styles.hSeg, { width: autresW, backgroundColor: COLORS.autres }]} />
                        </View>

                        <Text style={styles.hValue}>{roundEuro(s.total)}</Text>
                      </View>
                    );
                  })}
                </View>
              )}

              <View style={styles.legendRow}>
                <LegendItem color={COLORS.dep} label="Déplacements" />
                <LegendItem color={COLORS.bouche} label="Repas" />
                <LegendItem color={COLORS.autres} label="Autres" />
              </View>
            </View>

            <View style={{ height: 18 }} />
          </ScrollView>

          {/* MODALE PDF (PAYEES) */}
          <Modal visible={pdfModalOpen} transparent animationType="slide" onRequestClose={() => setPdfModalOpen(false)}>
            <Pressable style={styles.modalBackdrop} onPress={() => setPdfModalOpen(false)} />
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>PDF générés (notes payées)</Text>
                <TouchableOpacity onPress={() => setPdfModalOpen(false)} style={styles.modalCloseBtn}>
                  <AntDesign name="close" size={18} color={COLORS.white} />
                </TouchableOpacity>
              </View>

              {paidPdfs.length === 0 ? (
                <View style={{ paddingVertical: 20 }}>
                  <Text style={styles.modalEmpty}>Aucun PDF disponible.</Text>
                </View>
              ) : (
                <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingBottom: 18 }}>
                  {paidPdfs.map((it) => {
                    const disabled = !it.recuPdfUrl;
                    return (
                      <View key={it.id} style={styles.fileCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.fileTitle} numberOfLines={2}>
                            {it.libelle}
                          </Text>
                          <Text style={styles.fileSub}>
                            {it.recuPdfUrl ? "PDF prêt" : "PDF manquant (recuPdfUrl vide)"}
                          </Text>
                        </View>

                        <View style={styles.fileActions}>
                          <TouchableOpacity
                            disabled={disabled}
                            onPress={() => it.recuPdfUrl && handleShareRemote(it.recuPdfUrl, it.libelle, "pdf")}
                            style={[styles.fileIconBtn, disabled && styles.fileIconBtnDisabled]}
                          >
                            <Entypo
                              name="share-alternative"
                              size={18}
                              color={disabled ? "#9AA7B7" : COLORS.primary}
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              )}

              <View style={{ height: Platform.OS === "ios" ? 10 : 0 }} />
            </View>
          </Modal>

          {/* MODALE CSV (SOUMISES) */}
          <Modal visible={csvModalOpen} transparent animationType="slide" onRequestClose={() => setCsvModalOpen(false)}>
            <Pressable style={styles.modalBackdrop} onPress={() => setCsvModalOpen(false)} />
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Exports CSV (notes soumises)</Text>
                <TouchableOpacity onPress={() => setCsvModalOpen(false)} style={styles.modalCloseBtn}>
                  <AntDesign name="close" size={18} color={COLORS.white} />
                </TouchableOpacity>
              </View>

              {excelNotes.length === 0 ? (
                <View style={{ paddingVertical: 20 }}>
                  <Text style={styles.modalEmpty}>Aucun export CSV disponible.</Text>
                </View>
              ) : (
                <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingBottom: 18 }}>
                  {excelNotes.map((it) => (
                    <View key={it.id} style={styles.fileCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fileTitle} numberOfLines={2}>
                          {it.libelle}
                        </Text>
                        <Text style={styles.fileSub}>CSV prêt</Text>
                      </View>

                      <View style={styles.fileActions}>
                        <TouchableOpacity
                          onPress={() => handleShareRemote(it.excelUrl, it.libelle, "csv")}
                          style={styles.fileIconBtn}
                        >
                          <Entypo name="share-alternative" size={18} color={COLORS.primary} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </ScrollView>
              )}

              <View style={{ height: Platform.OS === "ios" ? 10 : 0 }} />
            </View>
          </Modal>
        </SafeAreaView>
      </View>
    </View>
  );
}

function CircleCard({
  label,
  value,
  bg,
  text,
  badgeLabel,
  onPress,
}: {
  label: string;
  value: number;
  bg: string;
  text: string;
  badgeLabel?: string;
  onPress?: () => void;
}) {
  const Wrapper: any = onPress ? TouchableOpacity : View;

  const iconName =
    badgeLabel === "CSV" ? "file-excel" : badgeLabel === "PDF" ? "file-pdf" : null;

  return (
    <Wrapper style={[styles.circleCard, { backgroundColor: bg }]} activeOpacity={0.85} onPress={onPress}>
      {!!iconName && (
        <View style={styles.badgePill}>
          <AntDesign
            name={iconName}
            size={14}
            backgroundColor={"#FFFFFF"}
            color={"#FF6B35"}
          />
        </View>
      )}

      <Text style={[styles.circleValue, { color: text }]}>{value}</Text>
      <Text style={[styles.circleLabel, { color: text }]} numberOfLines={1}>
        {label}
      </Text>
    </Wrapper>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeRoot: { flex: 1, backgroundColor: COLORS.primary },
  root: { flex: 1, backgroundColor: COLORS.background },

  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  hybridHeader: {
    backgroundColor: COLORS.primary,
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10, // petite assise visuelle (évite que ça “colle” trop)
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
    tintColor: "#E8F1F5", // logo monochrome discret
  },

  // (resté chez toi, pas obligatoire mais je laisse pour éviter de “casser” si tu l’utilises plus tard)
  headerTextBlock: { marginTop: 18 },

  hybridTitle: {
    ...baseText,
    fontSize: 26,
    fontWeight: "600",
    color: "#FF6B35",
  },

  hybridSubtitle: {
    ...baseText,
    marginTop: 6,
    fontSize: 18,
    fontWeight: "600",
    color: "#E8F1F5",
  },

  container: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, backgroundColor: "#E8F1F5" },
  screenTitle: { ...baseText, fontSize: 22, fontWeight: "700", color: COLORS.titleText },

  sectionSubtitle: {
    ...baseText,
    fontSize: 14,
    color: COLORS.titleText,
    marginTop: 10,
    marginBottom: 10,
    fontWeight: "800",
  },

  circleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  circleCard: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  circleValue: { ...baseText, fontSize: 20, fontWeight: "900", lineHeight: 22 },
  circleLabel: { ...baseText, fontSize: 10, fontWeight: "800", marginTop: 4 },

  badgePill: {
    position: "absolute",
    top: 6,
    right: 6,
    backgroundColor: "#FFFFFF",
    borderColor: "#FF6B35",
    borderRadius: 999,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderWidth: 1,
    shadowColor: "#FFFFFF",
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  badgePillText: { ...baseText, fontSize: 9, fontWeight: "900", color: COLORS.primary, includeFontPadding: false },

  chartCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },

  hChart: { gap: 10 },
  hRow: { flexDirection: "row", alignItems: "center" },
  hMonth: { ...baseText, width: 44, fontSize: 11, color: COLORS.muted, fontWeight: "800" },
  hBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    height: 14,
    width: stylesVars.barMaxWidth,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "#F3F6FA",
    borderWidth: 1,
    borderColor: "#E7EDF5",
  },
  hSeg: { height: "100%" },
  hValue: {
    ...baseText,
    width: 74,
    textAlign: "right",
    fontSize: 11,
    color: COLORS.text,
    fontWeight: "900",
    marginLeft: 2,
  },

  legendRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { ...baseText, fontSize: 12, color: COLORS.muted, fontWeight: "700" },

  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  modalSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 16,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -6 },
    elevation: 6,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#EFF3F7",
    marginBottom: 10,
  },
  modalTitle: { ...baseText, fontSize: 14, fontWeight: "900", color: COLORS.titleText },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.primary,
  },
  modalEmpty: { ...baseText, textAlign: "center", color: COLORS.muted, fontSize: 13, fontWeight: "700" },

  fileCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E7EDF5",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  fileTitle: { ...baseText, fontSize: 13, fontWeight: "900", color: COLORS.text },
  fileSub: { ...baseText, fontSize: 11, color: COLORS.muted, marginTop: 4, fontWeight: "700" },

  fileActions: { flexDirection: "row", gap: 10, alignItems: "center" },
  fileIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E0E7F1",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  fileIconBtnDisabled: { opacity: 0.55 },
});
