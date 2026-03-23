// src/screens/AccueilScreen.tsx
import React, { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, Dimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { fetchDeplacements, Deplacement } from "../deplacements/deplacementsService";
import { fetchFraisBouche, FraisBouche } from "../fraisBouche/fraisBoucheService";
import { fetchAutresFrais, AutreFrais } from "../autresFrais/autresFraisService";

const COLORS = {
  background: "#E8F1F5",
  header: "#1A3A52",
  accent: "#FF6B35",
  titleBlue: "#2D5F7E",
  border: "#D0D7E2",
  muted: "#6B7B93",
  white: "#FFFFFF",

  // Cards
  c1bg: "#FFE1D7",
  c1txt: "#9A2900",

  c2bg: "#FFE8D7",
  c2txt: "#9A4500",

  c3bg: "#F3F3CE",
  c3txt: "#6B7D00",

  c4bg: "#CEF3D7",
  c4txt: "#1E7D34",
};

const baseText: any = { fontFamily: "Inter" };

type YearKey = "CURRENT" | "PREV";

type AnyFrais = {
  type: "DEPLACEMENT" | "FRAIS_BOUCHE" | "AUTRE_FRAIS";
  statut: string; // ENREGISTRE / SOUMIS / APPROUVE / PAYE ...
  date: Date;
  missionLibelle: string;
  montantTtc: number;
};

function toDate(v: any): Date {
  if (!v) return new Date();
  if (v instanceof Date) return v;
  try {
    if (typeof v?.toDate === "function") return v.toDate();
  } catch {}
  return new Date();
}

function formatAmount(n: number) {
  return `${n.toFixed(2).replace(".", ",")} €`;
}

/** --- PieChart minimal (sans lib externe) --- */
type PieSlice = { label: string; value: number; color: string };

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return { x: cx + r * Math.cos(angleRad), y: cy + r * Math.sin(angleRad) };
}

function arcPath(cx: number, cy: number, r: number, start: number, end: number) {
  const startPt = polarToCartesian(cx, cy, r, start);
  const endPt = polarToCartesian(cx, cy, r, end);
  const largeArcFlag = end - start > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${startPt.x} ${startPt.y} A ${r} ${r} 0 ${largeArcFlag} 1 ${endPt.x} ${endPt.y} Z`;
}

function PieChart({
  title,
  slices,
  textColor,
}: {
  title: string;
  slices: PieSlice[];
  textColor: string;
}) {
  const size = 118; // compact pour tenir sans scroll
  const r = 52;
  const cx = size / 2;
  const cy = size / 2;

  const total = slices.reduce((s, x) => s + x.value, 0);
  if (!total) {
    return (
      <View style={styles.pieCard}>
        <Text style={[styles.pieTitle, { color: COLORS.titleBlue }]} numberOfLines={2}>
          {title}
        </Text>
        <View style={styles.pieEmpty}>
          <Text style={[styles.pieEmptyText, { color: COLORS.muted }]}>Aucune donnée</Text>
        </View>
      </View>
    );
  }

  let cursor = -Math.PI / 2;

  return (
    <View style={styles.pieCard}>
      <Text style={[styles.pieTitle, { color: COLORS.titleBlue }]} numberOfLines={2}>
        {title}
      </Text>

      <View style={styles.pieRow}>
        <Svg width={size} height={size}>
          {slices.map((s, idx) => {
            const angle = (s.value / total) * Math.PI * 2;
            const start = cursor;
            const end = cursor + angle;
            cursor = end;
            return <Path key={`${s.label}-${idx}`} d={arcPath(cx, cy, r, start, end)} fill={s.color} />;
          })}
        </Svg>

        <View style={styles.pieLegend}>
          {slices.slice(0, 5).map((s) => {
            const pct = Math.round((s.value / total) * 100);
            return (
              <View key={s.label} style={styles.legendLine}>
                <View style={[styles.legendDot, { backgroundColor: s.color }]} />
                <Text style={[styles.legendText, { color: textColor }]} numberOfLines={1}>
                  {s.label} {pct}%
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function AccueilScreen() {
  const [loading, setLoading] = useState(true);

  const currentYear = new Date().getFullYear();
  const prevYear = currentYear - 1;

  const [yearsSelected, setYearsSelected] = useState<YearKey[]>(["CURRENT"]);

  const [allFrais, setAllFrais] = useState<AnyFrais[]>([]);

  async function loadAll() {
    setLoading(true);
    try {
      const [deps, fb, af] = await Promise.all([fetchDeplacements(), fetchFraisBouche(), fetchAutresFrais()]);

      const depRows: AnyFrais[] = (deps as Deplacement[]).map((d: any) => {
        const montant = Number(d.montant ?? 0);
        return {
          type: "DEPLACEMENT",
          statut: d.statut ?? "ENREGISTRE",
          date: toDate(d.date),
          missionLibelle: d.missionLibelle ?? "Mission inconnue",
          montantTtc: montant,
        };
      });

      const fbRows: AnyFrais[] = (fb as FraisBouche[]).map((f: any) => {
        const ttc = Number(f.montantTTC ?? 0);
        return {
          type: "FRAIS_BOUCHE",
          statut: f.statut ?? "ENREGISTRE",
          date: toDate(f.date),
          missionLibelle: f.missionLibelle ?? "Mission inconnue",
          montantTtc: ttc,
        };
      });

      const afRows: AnyFrais[] = (af as AutreFrais[]).map((a: any) => {
        const ttc = Number(a.montantTtc ?? 0);
        return {
          type: "AUTRE_FRAIS",
          statut: a.statut ?? "ENREGISTRE",
          date: toDate(a.date),
          missionLibelle: a.missionLibelle ?? "Mission inconnue",
          montantTtc: ttc,
        };
      });

      setAllFrais([...depRows, ...fbRows, ...afRows]);
    } catch (e) {
      console.error("Erreur Accueil load", e);
      Alert.alert("Erreur", "Impossible de charger le tableau de bord.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function toggleYear(y: YearKey) {
    setYearsSelected((prev) => {
      const has = prev.includes(y);
      const next = has ? prev.filter((x) => x !== y) : [...prev, y];
      // toujours au moins 1 sélection
      return next.length ? next : prev;
    });
  }

  const yearsNumbers = useMemo(() => {
    const set = new Set<number>();
    if (yearsSelected.includes("CURRENT")) set.add(currentYear);
    if (yearsSelected.includes("PREV")) set.add(prevYear);
    return set;
  }, [yearsSelected, currentYear, prevYear]);

  const filtered = useMemo(() => {
    return allFrais.filter((f) => yearsNumbers.has(f.date.getFullYear()));
  }, [allFrais, yearsNumbers]);

  // --- Agg type
  const byType = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of filtered) {
      const key =
        f.type === "DEPLACEMENT" ? "Déplacements" : f.type === "FRAIS_BOUCHE" ? "Frais de bouche" : "Autres frais";
      map.set(key, (map.get(key) ?? 0) + (f.montantTtc || 0));
    }
    return map;
  }, [filtered]);

  // --- Agg mission
  const byMission = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of filtered) {
      const key = f.missionLibelle || "Mission inconnue";
      map.set(key, (map.get(key) ?? 0) + (f.montantTtc || 0));
    }
    // top 5 + "Autres"
    const arr = [...map.entries()].sort((a, b) => b[1] - a[1]);
    if (arr.length <= 5) return arr;

    const top = arr.slice(0, 5);
    const restSum = arr.slice(5).reduce((s, x) => s + x[1], 0);
    return [...top, ["Autres", restSum]];
  }, [filtered]);

  const typeSlices: PieSlice[] = useMemo(() => {
    const palette = ["#FF6B35", "#1A3A52", "#6B7D00"];
    const entries = [...byType.entries()].filter(([, v]) => v > 0);
    return entries.map(([label, value], i) => ({
      label,
      value,
      color: palette[i % palette.length],
    }));
  }, [byType]);

  const missionSlices: PieSlice[] = useMemo(() => {
    const palette = ["#1A3A52", "#FF6B35", "#9A4500", "#6B7D00", "#1E7D34", "#6B7B93"];
    const entries = byMission.filter(([, v]) => v > 0);
    return entries.map(([label, value], i) => ({
      label,
      value,
      color: palette[i % palette.length],
    }));
  }, [byMission]);

  // Cards (statuts)
  const cards = useMemo(() => {
    const sum = (statut: string) => {
      const list = filtered.filter((f) => (f.statut ?? "").toUpperCase() === statut);
      const count = list.length;
      const total = list.reduce((s, f) => s + (f.montantTtc || 0), 0);
      return { count, total };
    };

    return {
      ENREGISTRE: sum("ENREGISTRE"),
      SOUMIS: sum("SOUMIS"),
      APPROUVE: sum("APPROUVE"),
      PAYE: sum("PAYE"),
    };
  }, [filtered]);

  const { width } = Dimensions.get("window");

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.root}>
        {/* HEADER */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>SASU Notes de Frais</Text>
        </View>

        <View style={styles.container}>
          {/* FILTRE ANNÉES */}
          <View style={styles.filterRow}>
            <TouchableOpacity
              style={[styles.filterChip, yearsSelected.includes("CURRENT") && styles.filterChipActive]}
              onPress={() => toggleYear("CURRENT")}
              activeOpacity={0.8}
            >
              <Text style={[styles.filterChipText, yearsSelected.includes("CURRENT") && styles.filterChipTextActive]}>
                {currentYear}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterChip, yearsSelected.includes("PREV") && styles.filterChipActive]}
              onPress={() => toggleYear("PREV")}
              activeOpacity={0.8}
            >
              <Text style={[styles.filterChipText, yearsSelected.includes("PREV") && styles.filterChipTextActive]}>
                {prevYear}
              </Text>
            </TouchableOpacity>
          </View>

          {/* GRAPHIQUES */}
          <View style={styles.piesRow}>
            <View style={{ width: (width - 32 - 10) / 2 }}>
              <PieChart
                title="Répartition des dépenses par type de frais"
                slices={typeSlices}
                textColor={COLORS.titleBlue}
              />
            </View>
            <View style={{ width: (width - 32 - 10) / 2 }}>
              <PieChart
                title="Répartition des dépenses par mission"
                slices={missionSlices}
                textColor={COLORS.titleBlue}
              />
            </View>
          </View>

          {/* CARTES */}
          <View style={styles.cardsGrid}>
            <View style={[styles.kpiCard, { backgroundColor: COLORS.c1bg, borderColor: COLORS.c1txt }]}>
              <Text style={[styles.kpiTitle, { color: COLORS.c1txt }]}>Frais enregistrés</Text>
              <Text style={[styles.kpiLine, { color: COLORS.c1txt }]}>Nombre de frais : {cards.ENREGISTRE.count}</Text>
              <Text style={[styles.kpiLine, { color: COLORS.c1txt }]}>
                Montant TTC Total : {formatAmount(cards.ENREGISTRE.total)}
              </Text>
            </View>

            <View style={[styles.kpiCard, { backgroundColor: COLORS.c2bg, borderColor: COLORS.c2txt }]}>
              <Text style={[styles.kpiTitle, { color: COLORS.c2txt }]}>Frais soumis</Text>
              <Text style={[styles.kpiLine, { color: COLORS.c2txt }]}>Nombre de frais : {cards.SOUMIS.count}</Text>
              <Text style={[styles.kpiLine, { color: COLORS.c2txt }]}>
                Montant TTC Total : {formatAmount(cards.SOUMIS.total)}
              </Text>
            </View>

            <View style={[styles.kpiCard, { backgroundColor: COLORS.c3bg, borderColor: COLORS.c3txt }]}>
              <Text style={[styles.kpiTitle, { color: COLORS.c3txt }]}>Frais approuvés</Text>
              <Text style={[styles.kpiLine, { color: COLORS.c3txt }]}>Nombre de frais : {cards.APPROUVE.count}</Text>
              <Text style={[styles.kpiLine, { color: COLORS.c3txt }]}>
                Montant TTC Total : {formatAmount(cards.APPROUVE.total)}
              </Text>
            </View>

            <View style={[styles.kpiCard, { backgroundColor: COLORS.c4bg, borderColor: COLORS.c4txt }]}>
              <Text style={[styles.kpiTitle, { color: COLORS.c4txt }]}>Frais payés</Text>
              <Text style={[styles.kpiLine, { color: COLORS.c4txt }]}>Nombre de frais : {cards.PAYE.count}</Text>
              <Text style={[styles.kpiLine, { color: COLORS.c4txt }]}>
                Montant TTC Total : {formatAmount(cards.PAYE.total)}
              </Text>
            </View>
          </View>

          {loading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator color={COLORS.accent} />
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.header },
  root: { flex: 1, backgroundColor: COLORS.background },

  header: {
    height: 56,
    backgroundColor: COLORS.header,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    ...baseText,
    color: COLORS.accent,
    fontSize: 18,
    fontWeight: "700",
  },

  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },

  filterRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  filterChipActive: {
    borderColor: COLORS.header,
    backgroundColor: COLORS.header,
  },
  filterChipText: {
    ...baseText,
    fontSize: 12,
    color: COLORS.titleBlue,
    fontWeight: "600",
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },

  piesRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
  },
  pieCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 8,
  },
  pieTitle: {
    ...baseText,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
    minHeight: 30, // garde la hauteur constante même si le titre wrap
  },
  pieRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pieLegend: {
    flex: 1,
    paddingRight: 2,
  },
  legendLine: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    ...baseText,
    fontSize: 11,
    fontWeight: "600",
    flex: 1,
  },
  pieEmpty: {
    height: 118,
    alignItems: "center",
    justifyContent: "center",
  },
  pieEmptyText: {
    ...baseText,
    fontSize: 12,
    fontWeight: "600",
  },

  cardsGrid: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  kpiCard: {
    width: "48%",
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    minHeight: 92,
  },
  kpiTitle: {
    ...baseText,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 6,
  },
  kpiLine: {
    ...baseText,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 3,
  },

  loadingOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
