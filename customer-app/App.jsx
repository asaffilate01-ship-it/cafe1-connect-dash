import { registerRootComponent } from "expo";
import { normalise, priceLabel, findDishes } from "./menu-finder";
import { dishPath } from "./dish-link";
import MenuImage from "./MenuImage";
import React, { useState, useEffect, useRef } from "react";
import {
  useWindowDimensions,
  Animated,
  AccessibilityInfo,
  ScrollView,
  View,
  Text,
  FlatList,
  Modal,
  Keyboard,
  TextInput,
  Pressable,
  Linking,
  Image,
  Alert,
  StatusBar,
  Platform,
} from "react-native";
const origin = "https://cafe1stalbans.co.uk";
const open = (path) =>
  Linking.openURL(origin + path).catch(() =>
    Alert.alert("Unable to open Café 1", "Please check your connection."),
  );
function Action({ label, path, primary = false }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => open(path)}
      style={{
        backgroundColor: primary ? "#9d2018" : "white",
        borderRadius: 24,
        padding: 14,
        alignItems: "center",
        flexGrow: primary ? 2 : 1,
      }}
    >
      <Text style={{ fontWeight: "700", color: primary ? "white" : "#513629" }}>{label}</Text>
    </Pressable>
  );
}
function App() {
  const { width, height, fontScale } = useWindowDimensions();
  const compact = height < 500;
  const columns =
    width / Math.max(1, fontScale || 1) >= 1120
      ? 3
      : width / Math.max(1, fontScale || 1) >= 700
        ? 2
        : 1;
  const [showCategories, setShowCategories] = useState(false);
  const [sectionSearch, setSectionSearch] = useState("");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState(""),
    [items, setItems] = useState([]),
    [state, setState] = useState("Loading the menu…"),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 12000);
    let mounted = true;
    setState("Loading the menu…");
    fetch(origin + "/api/public/st-albans", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!Array.isArray(data.items)) throw Error();
        if (mounted) {
          setItems(data.items);
          setState(data.items.length ? "" : "The menu is currently unavailable.");
        }
      })
      .catch(() => {
        if (mounted) {
          setItems([]);
          setState("Could not refresh the menu. Pull down to retry.");
        }
      })
      .finally(() => clearTimeout(timer));
    return () => {
      mounted = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [retry]);
  const categories = [...new Set(items.map((i) => i.category).filter(Boolean))];
  const [browse, setBrowse] = useState(null);
  const listing = browse !== null;
  const panelWidth = Math.min(width, 560);
  const slide = useRef(new Animated.Value(560)).current;
  useEffect(() => {
    if (!showCategories) return;
    let active = true;
    slide.setValue(560);
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((reduced) => {
        if (active)
          Animated.timing(slide, {
            toValue: 0,
            duration: reduced ? 0 : 220,
            useNativeDriver: true,
          }).start();
      });
    return () => {
      active = false;
      slide.stopAnimation();
    };
  }, [showCategories, slide]);
  function back() {
    Keyboard.dismiss();
    if (!listing) return setShowCategories(false);
    setBrowse(null);
    setSectionSearch("");
  }
  const sectionByName = new Map(items.map((item) => [item.category, item.section]));
  const sections = listing
    ? []
    : ["", ...categories].filter((name) =>
        normalise(name || "All dishes").includes(normalise(sectionSearch)),
      );
  function selectSection(name) {
    Keyboard.dismiss();
    setCategory(name);
    setQuery("");
    setSectionSearch("");
    setBrowse(name);
    setShowCategories(true);
  }
  const matches = findDishes(items, query);
  const dishMatches =
    listing || sectionSearch.trim()
      ? findDishes(browse ? items.filter((item) => item.category === browse) : items, sectionSearch)
      : [];
  function openDish(item) {
    Keyboard.dismiss();
    setShowCategories(false);
    open(dishPath(item));
  }
  const filtered = category ? matches.filter((item) => item.category === category) : matches;
  const searchAll = category && matches.length > 0 && filtered.length === 0;
  function resetSearch() {
    if (!searchAll) setQuery("");
    setCategory("");
    if (state) setRetry((n) => n + 1);
  }
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#faf6ed",
        paddingHorizontal: 14,
        paddingTop: Platform.OS === "ios" ? 64 : Math.max(34, StatusBar.currentHeight || 0),
      }}
    >
      <StatusBar barStyle="dark-content" />
      {!compact && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            marginBottom: 6,
          }}
        >
          <Image
            accessibilityLabel="Café 1"
            source={{ uri: origin + "/brands/cafe.webp" }}
            resizeMode="contain"
            style={{ width: 48, height: 48 }}
          />
          <Text
            accessibilityRole="header"
            style={{
              flex: 1,
              fontSize: 24,
              fontWeight: "800",
              letterSpacing: -0.7,
              color: "#302019",
            }}
          >
            {category || "Café 1 menu"}
          </Text>
          <Action label="Offers" path="/menu?offers=true" />
        </View>
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: "white",
          borderRadius: 14,
          borderColor: "#e5dcd3",
          borderWidth: 1,
        }}
      >
        <TextInput
          accessibilityLabel="Search dishes"
          placeholder="Find a dish or drink"
          placeholderTextColor="#645950"
          value={query}
          returnKeyType="search"
          onChangeText={setQuery}
          style={{
            flex: 1,
            minHeight: 48,
            paddingHorizontal: 14,
            color: "#302019",
            fontSize: 16,
          }}
        />
        {!!query && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => setQuery("")}
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: 14,
            }}
          >
            <Text style={{ color: "#9d2018", fontWeight: "700" }}>Clear</Text>
          </Pressable>
        )}
      </View>
      <Modal visible={showCategories} animationType="none" transparent onRequestClose={back}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,25,21,0.52)" }}>
          <Pressable
            accessible={false}
            onPress={() => setShowCategories(false)}
            style={{ position: "absolute", inset: 0 }}
          />
          <Animated.View
            onAccessibilityEscape={back}
            accessibilityViewIsModal
            style={{
              backgroundColor: "#faf6ed",
              width: panelWidth,
              alignSelf: "flex-end",
              flex: 1,
              paddingHorizontal: 14,
              paddingTop:
                Platform.OS === "ios"
                  ? compact
                    ? 8
                    : 56
                  : Math.max(8, StatusBar.currentHeight || 0),
              paddingBottom: compact ? 16 : 32,
              gap: 8,
              transform: [{ translateX: slide }],
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              {listing && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back to categories"
                  onPress={back}
                  style={{ minHeight: 48, minWidth: 48, justifyContent: "center" }}
                >
                  <Text style={{ fontSize: 24, color: "#10372f" }}>←</Text>
                </Pressable>
              )}
              <Text
                accessibilityRole="header"
                style={{ flex: 1, fontSize: 22, fontWeight: "800", color: "#10372f" }}
              >
                {listing ? browse || "All dishes" : "Categories"}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowCategories(false)}
                style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 8 }}
              >
                <Text style={{ fontWeight: "700", color: "#9d2018" }}>Close</Text>
              </Pressable>
            </View>
            <TextInput
              accessibilityLabel={listing ? "Find a dish" : "Find a category or dish"}
              returnKeyType="search"
              onSubmitEditing={() => {
                if (dishMatches.length === 1) openDish(dishMatches[0]);
              }}
              clearButtonMode="while-editing"
              value={sectionSearch}
              onChangeText={setSectionSearch}
              maxLength={120}
              placeholder={listing ? "Find a dish" : "Find a category or dish"}
              placeholderTextColor="#645950"
              style={{
                minHeight: 48,
                paddingHorizontal: 10,
                borderRadius: 12,
                backgroundColor: "white",
                fontSize: 16,
                color: "#302019",
              }}
            />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              key={browse ?? "categories"}
              automaticallyAdjustKeyboardInsets
              contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
            >
              {!sections.length && !dishMatches.length && (
                <Text style={{ color: "#302019" }}>No matches. Try a shorter name.</Text>
              )}
              {sections.map((name) => (
                <Pressable
                  key={name}
                  accessibilityRole="button"
                  accessibilityState={{ selected: name === category }}
                  onPress={() => selectSection(name)}
                  style={{
                    width: fontScale > 1.25 || panelWidth < 355 ? "100%" : "48%",
                    flexDirection: "row",
                    gap: 6,
                    alignItems: "center",
                    padding: 9,
                    minHeight: 48,
                    justifyContent: "center",
                    backgroundColor: name === category ? "#10372f" : "white",
                    borderRadius: 12,
                  }}
                >
                  {!!name && <MenuImage item={{ section: sectionByName.get(name) }} size={32} />}
                  <Text
                    style={{
                      flexShrink: 1,
                      fontWeight: "700",
                      color: name === category ? "white" : "#10372f",
                    }}
                  >
                    {name || "All dishes"}
                  </Text>
                </Pressable>
              ))}
              {dishMatches.map((item) => (
                <Pressable
                  key={"dish-" + item.id}
                  accessibilityRole="link"
                  accessibilityHint="Choose options on the Café 1 website"
                  onPress={() => openDish(item)}
                  style={{
                    width: "100%",
                    backgroundColor: "white",
                    padding: 12,
                    borderRadius: 12,
                    gap: 4,
                    minHeight: 56,
                    flexDirection: "row",
                    alignItems: "center",
                  }}
                >
                  <MenuImage item={item} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontWeight: "800", color: "#10372f", fontSize: 17 }}>
                      {item.name} · {priceLabel(item)}
                    </Text>
                    <Text style={{ color: "#645950" }}>
                      {item.category}
                      {item.description ? " · " + item.description : ""}
                    </Text>
                    {!!item.allergens?.length && (
                      <Text style={{ color: "#645950" }}>Contains {item.allergens.join(", ")}</Text>
                    )}
                    <Text style={{ fontWeight: "700", color: "#9d2018" }}>Customise ↗</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showCategories }}
          onPress={() => {
            Keyboard.dismiss();
            setSectionSearch("");
            setBrowse(null);
            setShowCategories(true);
          }}
          style={{
            backgroundColor: "#10372f",
            paddingHorizontal: 10,
            borderRadius: 12,
            minHeight: 46,
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "white", fontWeight: "700" }}>Categories</Text>
        </Pressable>
        {compact && <Action label="Offers" path="/menu?offers=true" />}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, paddingVertical: 6 }}
        >
          {["", ...categories].map((key) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: key === category }}
              onPress={() => selectSection(key)}
              style={{
                justifyContent: "center",
                backgroundColor: key === category ? "#9d2018" : "white",
                borderRadius: 22,
                minHeight: 44,
                paddingHorizontal: 12,
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
              }}
            >
              {!!key && <MenuImage item={{ section: sectionByName.get(key) }} size={28} />}
              <Text
                style={{
                  fontWeight: "600",
                  color: key === category ? "white" : "#302019",
                }}
              >
                {key || "All dishes"}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <FlatList
        style={{ flex: 1 }}
        key={columns + "-" + category}
        numColumns={columns}
        keyboardShouldPersistTaps="handled"
        data={filtered}
        keyExtractor={(i) => i.id}
        onRefresh={() => setRetry((n) => n + 1)}
        refreshing={state.startsWith("Loading")}
        contentContainerStyle={{ paddingBottom: 22 }}
        columnWrapperStyle={columns > 1 ? { gap: 12 } : undefined}
        ListHeaderComponent={
          <View style={{gap:8,marginVertical:8}}>
            <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:8,paddingBottom:6}}>
              <Action label="Juror menu" path="/juror" />
              <Action label="Judges’ tabs" path="/judges" />
              <Action label="Court staff" path="/court-staff" />
              <Action label="Loyalty" path="/account" />
              <Action label="Event catering" path="/#catering" />
            </ScrollView>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL("tel:+441727753228").catch(() => Alert.alert("Café 1", "Please call 01727 753228 before ordering."))}
              style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={{ color: "#81231c", fontWeight: "700" }}>Food allergies? Call 01727 753228 before ordering.</Text>
            </Pressable>
            {!!filtered.length && !compact ? (
            <Text accessibilityLiveRegion="polite" style={{ marginBottom: 7, color: "#645950" }}>
              {filtered.length} {filtered.length === 1 ? "dish" : "dishes"} · Café 1 St Albans
            </Text>
          ) : null}</View>
        }
        ListEmptyComponent={
          <View style={{ padding: 20, gap: 12 }}>
            <Text>{state || "No matching dishes"}</Text>
            <Pressable accessibilityRole="button" onPress={resetSearch} style={{ minHeight: 44 }}>
              <Text style={{ color: "#9d2018", fontWeight: "700" }}>
                {state ? "Try again" : searchAll ? "Search all categories" : "Show all dishes"}
              </Text>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="link"
            accessibilityHint="Opens dish options on the Café 1 website"
            onPress={() => openDish(item)}
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: pressed ? "#faede5" : "white",
              padding: 13,
              borderRadius: 18,
              gap: 5,
              marginBottom: 7,
              borderWidth: 1,
              borderColor: "#e8dfd4",
            })}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MenuImage item={item} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#745143", fontSize: 13 }}>{item.category}</Text>
                <Text style={{ fontWeight: "700", fontSize: 19, color: "#302019" }}>
                  {item.name}
                </Text>
              </View>
            </View>
            {!!item.description && (
              <Text numberOfLines={2} style={{ color: "#645950", lineHeight: 20 }}>
                {item.description}
              </Text>
            )}
            {!!item.allergens?.length && (
              <Text style={{ color: "#645950", fontSize: 13 }}>
                Contains {item.allergens.join(", ")}
              </Text>
            )}
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
                justifyContent: "space-between",
                marginTop: 6,
              }}
            >
              <Text style={{ color: "#302019", fontWeight: "700" }}>{priceLabel(item)}</Text>
              <Text style={{ color: "#9d2018", fontWeight: "700" }}>Customise ↗</Text>
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          <Text style={{ color: "#58493f", marginVertical: 12 }}>
            For allergy advice call 01727 753228 before ordering.
          </Text>
        }
      />
      <View
        style={{
          paddingVertical: compact ? 2 : 10,
          paddingBottom: compact ? 10 : Platform.OS === "ios" ? 32 : 26,
          flexDirection: "row",
          gap: 6,
          flexWrap: "wrap",
          justifyContent: "center",
        }}
      >
        <Action label="View basket" path="/cart" />
        <Action label="Checkout →" path="/cart?checkout=true" primary />
      </View>
    </View>
  );
}
registerRootComponent(App);

