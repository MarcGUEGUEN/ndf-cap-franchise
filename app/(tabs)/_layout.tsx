// app/(tabs)/_layout.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Tabs } from "expo-router";
import { AntDesign } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Text,
  Animated,
  Easing,
} from "react-native";

import type { BottomTabNavigationOptions } from "@react-navigation/bottom-tabs";

import { db } from "../../src/firebase/firebaseConfig";
import { collection, onSnapshot, query, where } from "firebase/firestore";

const COLORS = {
  primary: "#1A3A52",
  accent: "#FF6B35",
  text: "#FFFFFF",
};

const baseText: any = { fontFamily: "Inter" };

type BadgeConfig = {
  count?: number; // badge numérique
  dot?: boolean; // badge point (sans nombre)
  bg: string;
  text?: string; // couleur texte (si count)
};

type AppTabOptions = BottomTabNavigationOptions & {
  badgeConfig?: BadgeConfig;
  href?: any; // expo-router
};

type TabBarIconFn = NonNullable<BottomTabNavigationOptions["tabBarIcon"]>;

type TabMode = "HOME" | "PARAMS" | "DECLARER" | "GERER";

type TabItem = {
  key: string;
  label: string;
  routeName: string;
  icon: (color: string, size: number) => React.ReactNode;
  badgeConfig?: BadgeConfig;
};

function deriveModeFromRoute(routeName: string): TabMode {
  if (routeName === "missions" || routeName === "adresses" || routeName === "vehicules") return "PARAMS";
  if (routeName === "deplacements" || routeName === "frais-bouche" || routeName === "frais-autres") return "DECLARER";
  if (routeName === "ndf-soumettre" || routeName === "ndf-approuver" || routeName === "ndf-payer") return "GERER";
  return "HOME";
}

function AnimatedTabItem({
  item,
  index,
  isFocused,
  onPress,
  trigger,
}: {
  item: TabItem;
  index: number;
  isFocused: boolean;
  onPress: () => void;
  trigger: number;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(6)).current;
  const scale = useRef(new Animated.Value(0.98)).current;

  useEffect(() => {
    // reset
    opacity.setValue(0);
    translateY.setValue(6);
    scale.setValue(0.98);

    const delay = 35 * index; // stagger léger

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        delay,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 220,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: 220,
        delay,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [trigger, index, opacity, translateY, scale]);

  const activeColor = COLORS.accent;
  const inactiveColor = "#FFFFFF";
  const color = isFocused ? activeColor : inactiveColor;

  const badge = item.badgeConfig;
  const showDot = !!badge?.dot;
  const showCount = typeof badge?.count === "number" && badge.count > 0;

  return (
    <Animated.View
      style={{
        opacity,
        transform: [{ translateY }, { scale }],
      }}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        onPress={onPress}
        style={styles.tabItem}
        activeOpacity={0.7}
      >
        <View style={styles.iconWrap}>
          {item.icon(color, 22)}

          {showDot && <View style={[styles.dot, { backgroundColor: badge!.bg }]} />}

          {showCount && (
            <View style={[styles.badge, { backgroundColor: badge!.bg }]}>
              <Text style={[styles.badgeText, { color: badge!.text || "#FFFFFF" }]}>
                {badge!.count}
              </Text>
            </View>
          )}
        </View>

        <Text
          style={[
            styles.tabLabel,
            { color, fontWeight: isFocused ? "700" : "500" },
          ]}
          numberOfLines={1}
        >
          {item.label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

function MyTabBar({ state, navigation, modeItems }: any) {
  const focusedRouteName = state.routes[state.index]?.name as string;
  const mode = deriveModeFromRoute(focusedRouteName);

  // ✅ on déclenche l’animation uniquement au changement de mode/items
  const modeKey = useMemo(
    () => `${mode}:${modeItems.map((i: TabItem) => i.key).join("|")}`,
    [mode, modeItems]
  );

  const [trigger, setTrigger] = useState(0);
  useEffect(() => {
    setTrigger((t) => t + 1);
  }, [modeKey]);

  return (
    <View style={styles.tabBarContainer}>
      <View style={styles.tabBarRow}>
        {modeItems.map((item: TabItem, index: number) => {
          const isFocused = focusedRouteName === item.routeName;

          const onPress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: item.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(item.routeName);
            }
          };

          return (
            <AnimatedTabItem
              key={item.key}
              item={item}
              index={index}
              isFocused={isFocused}
              onPress={onPress}
              trigger={trigger}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const [nbNotesSoumises, setNbNotesSoumises] = useState(0);
  const [nbNotesApprouvees, setNbNotesApprouvees] = useState(0);

  // ✅ badge “Soumettre” = total frais ENREGISTRE (3 collections)
  const [nbFraisEnregistres, setNbFraisEnregistres] = useState(0);

  useEffect(() => {
    const colRef = collection(db, "notesDeFrais");

    const qSoumises = query(colRef, where("statut", "==", "SOUMISE"));
    const unsubSoumises = onSnapshot(
      qSoumises,
      (snap) => setNbNotesSoumises(snap.size),
      (err) => {
        console.error("Erreur badge Approuver (notesDeFrais)", err);
        setNbNotesSoumises(0);
      }
    );

    const qApprouvees = query(colRef, where("statut", "==", "APPROUVEE"));
    const unsubApprouvees = onSnapshot(
      qApprouvees,
      (snap) => setNbNotesApprouvees(snap.size),
      (err) => {
        console.error("Erreur badge Payer (notesDeFrais)", err);
        setNbNotesApprouvees(0);
      }
    );

    return () => {
      unsubSoumises();
      unsubApprouvees();
    };
  }, []);

  useEffect(() => {
    let dep = 0;
    let bouche = 0;
    let autres = 0;

    const recompute = () => setNbFraisEnregistres(dep + bouche + autres);

    const qDep = query(collection(db, "deplacements"), where("statut", "==", "ENREGISTRE"));
    const unsubDep = onSnapshot(
      qDep,
      (snap) => {
        dep = snap.size;
        recompute();
      },
      (err) => {
        console.error("Erreur badge Soumettre (deplacements)", err);
        dep = 0;
        recompute();
      }
    );

    const qBouche = query(collection(db, "fraisBouche"), where("statut", "==", "ENREGISTRE"));
    const unsubBouche = onSnapshot(
      qBouche,
      (snap) => {
        bouche = snap.size;
        recompute();
      },
      (err) => {
        console.error("Erreur badge Soumettre (fraisBouche)", err);
        bouche = 0;
        recompute();
      }
    );

    const qAutres = query(collection(db, "autresFrais"), where("statut", "==", "ENREGISTRE"));
    const unsubAutres = onSnapshot(
      qAutres,
      (snap) => {
        autres = snap.size;
        recompute();
      },
      (err) => {
        console.error("Erreur badge Soumettre (autresFrais)", err);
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

  const hasGestionDot = useMemo(() => {
    return nbFraisEnregistres > 0 || nbNotesSoumises > 0 || nbNotesApprouvees > 0;
  }, [nbFraisEnregistres, nbNotesSoumises, nbNotesApprouvees]);

  const getModeItems = (currentRouteName: string): TabItem[] => {
    const mode = deriveModeFromRoute(currentRouteName);

    const homeItem: TabItem = {
      key: "tab-accueil",
      label: "Accueil",
      routeName: "index",
      icon: (color, size) => <AntDesign name="home" color={color} size={size} />,
    };

    if (mode === "HOME") {
      return [
        homeItem,
        {
          key: "tab-parametres",
          label: "Paramètres",
          routeName: "missions",
          icon: (color, size) => <AntDesign name="setting" color={color} size={size} />,
        },
        {
          key: "tab-declarer",
          label: "Déclarer",
          routeName: "deplacements",
          icon: (color, size) => <AntDesign name="plus-circle" color={color} size={size} />,
        },
        {
          key: "tab-gerer",
          label: "Gérer",
          routeName: "ndf-soumettre",
          icon: (color, size) => <AntDesign name="plus-circle" color={color} size={size} />,
          badgeConfig: hasGestionDot ? { dot: true, bg: "#9A2900" } : undefined,
        },
      ];
    }

    if (mode === "PARAMS") {
      return [
        homeItem,
        {
          key: "tab-missions",
          label: "Missions",
          routeName: "missions",
          icon: (color, size) => <AntDesign name="form" color={color} size={size} />,
        },
        {
          key: "tab-adresses",
          label: "Adresses",
          routeName: "adresses",
          icon: (color, size) => <AntDesign name="environment" color={color} size={size} />,
        },
        {
          key: "tab-vehicules",
          label: "Véhicules",
          routeName: "vehicules",
          icon: (color, size) => <AntDesign name="car" color={color} size={size} />,
        },
      ];
    }

    if (mode === "DECLARER") {
      return [
        homeItem,
        {
          key: "tab-deplacements",
          label: "Déplacements",
          routeName: "deplacements",
          icon: (color, size) => <AntDesign name="swap" color={color} size={size} />,
        },
        {
          key: "tab-repas",
          label: "Repas",
          routeName: "frais-bouche",
          icon: (color, size) => <AntDesign name="coffee" color={color} size={size} />,
        },
        {
          key: "tab-autres",
          label: "Autres",
          routeName: "frais-autres",
          icon: (color, size) => <AntDesign name="credit-card" color={color} size={size} />,
        },
      ];
    }

    // GERER
    return [
      homeItem,
      {
        key: "tab-soumettre",
        label: "Soumettre",
        routeName: "ndf-soumettre",
        icon: (color, size) => <AntDesign name="play-circle" color={color} size={size} />,
        badgeConfig: {
          count: nbFraisEnregistres,
          bg: "#FFE1D7",
          text: "#9A2900",
        },
      },
      {
        key: "tab-approuver",
        label: "Approuver",
        routeName: "ndf-approuver",
        icon: (color, size) => <AntDesign name="check-circle" color={color} size={size} />,
        badgeConfig: {
          count: nbNotesSoumises,
          bg: "#FFE8D7",
          text: "#9A4500",
        },
      },
      {
        key: "tab-payer",
        label: "Payer",
        routeName: "ndf-payer",
        icon: (color, size) => <AntDesign name="euro-circle" color={color} size={size} />,
        badgeConfig: {
          count: nbNotesApprouvees,
          bg: "#F3F3CE",
          text: "#6B7D00",
        },
      },
    ];
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.primary }}>
      <View style={{ flex: 1, backgroundColor: COLORS.primary }}>
        <Tabs
          tabBar={(props) => {
            const currentRouteName = props.state.routes[props.state.index]?.name || "index";
            const modeItems = getModeItems(currentRouteName);
            return <MyTabBar {...props} modeItems={modeItems} />;
          }}
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: COLORS.accent,
            tabBarInactiveTintColor: "#FFFFFF",
          }}
        >
          {/* Routes déclarées, affichage piloté par MyTabBar */}
          <Tabs.Screen
            name="index"
            options={
              {
                title: "Accueil",
                tabBarIcon: (({ color, size }) => (
                  <AntDesign name="home" color={color} size={size} />
                )) as TabBarIconFn,
              } as AppTabOptions
            }
          />

          <Tabs.Screen name="missions" options={{ title: "Missions" } as AppTabOptions} />
          <Tabs.Screen name="adresses" options={{ title: "Adresses" } as AppTabOptions} />
          <Tabs.Screen name="vehicules" options={{ title: "Véhicules" } as AppTabOptions} />

          <Tabs.Screen name="deplacements" options={{ title: "Déplacements" } as AppTabOptions} />
          <Tabs.Screen name="frais-bouche" options={{ title: "Repas" } as AppTabOptions} />
          <Tabs.Screen name="frais-autres" options={{ title: "Autres" } as AppTabOptions} />

          <Tabs.Screen name="ndf-soumettre" options={{ title: "Soumettre" } as AppTabOptions} />
          <Tabs.Screen name="ndf-approuver" options={{ title: "Approuver" } as AppTabOptions} />
          <Tabs.Screen name="ndf-payer" options={{ title: "Payer" } as AppTabOptions} />
        </Tabs>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tabBarContainer: {
    backgroundColor: COLORS.primary,
    height: 62,
    borderTopWidth: 0,
    paddingHorizontal: 6,
  },
  tabBarRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  tabItem: {
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 4,
    minWidth: 78,
  },
  iconWrap: {
    position: "relative",
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    ...baseText,
    fontSize: 11,
    fontWeight: "700",
    includeFontPadding: false,
  },
  dot: {
    position: "absolute",
    top: -3,
    right: -6,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  tabLabel: {
    ...baseText,
    fontSize: 11,
    marginTop: 2,
  },
});
