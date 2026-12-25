import { registerRootComponent } from "expo";
import { dishPath } from "./dish-link";
import React, { useState, useEffect } from "react";
import {
  useWindowDimensions,
  ScrollView,
  View,
  Text,
  FlatList,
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
      <Text style={{ fontWeight: "700", color: primary ? "white" : "#513629" }}>
        {label}
      </Text>
    </Pressable>
  );
}
const normalise = (value) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function App() {
  const { width, height, fontScale } = useWindowDimensions();
  const compact = height < 500;
  const columns =
    width / Math.max(1, fontScale || 1) >= 1120
      ? 3
      : width / Math.max(1, fontScale || 1) >= 700
        ? 2
        : 1;
  const [range, setRange] = useState("");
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
          setState(
            data.items.length ? "" : "The menu is currently unavailable.",
          );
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
  const brands = [...new Map(items.map((i) => [i.range, i.brand]))];
  const words = normalise(query).split(" ");
  const matches = items.filter((item) => {
    const text = normalise(
      [item.name, item.brand, item.category, item.description].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
  const filtered = range
    ? matches.filter((item) => item.range === range)
    : matches;
  const searchAll = range && matches.length > 0 && filtered.length === 0;
  function resetSearch() {
    if (!searchAll) setQuery("");
    setRange("");
    if (state) setRetry((n) => n + 1);
  }
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#faf6ed",
        paddingHorizontal: 14,
        paddingTop:
          Platform.OS === "ios"
            ? 64
            : Math.max(34, StatusBar.currentHeight || 0),
      }}
    >
      <StatusBar barStyle="dark-content" />
      {!compact && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            marginBottom: 12,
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
            {brands.find(([key]) => key === range)?.[1] || "Café 1 menu"}
          </Text>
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
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 10 }}
        >
          {[["", "All dishes"], ...brands].map(([key, label]) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: key === range }}
              onPress={() => {
                setRange(key);
                setQuery("");
              }}
              style={{
                justifyContent: "center",
                backgroundColor: key === range ? "#9d2018" : "white",
                borderRadius: 22,
                minHeight: 44,
                paddingHorizontal: 16,
              }}
            >
              <Text
                style={{
                  fontWeight: "600",
                  color: key === range ? "white" : "#302019",
                }}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <FlatList
        style={{ flex: 1 }}
        key={columns + "-" + range}
        numColumns={columns}
        keyboardShouldPersistTaps="handled"
        data={filtered}
        keyExtractor={(i) => i.id}
        onRefresh={() => setRetry((n) => n + 1)}
        refreshing={state.startsWith("Loading")}
        contentContainerStyle={{ paddingBottom: 22 }}
        columnWrapperStyle={columns > 1 ? { gap: 12 } : undefined}
        ListHeaderComponent={
          filtered.length && !compact ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{ marginBottom: 10, color: "#645950" }}
            >
              {filtered.length} {filtered.length === 1 ? "dish" : "dishes"} ·
              One basket across all brands
            </Text>
          ) : null
        }
        ListEmptyComponent={
          <View style={{ padding: 20, gap: 12 }}>
            <Text>{state || "No matching dishes"}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={resetSearch}
              style={{ minHeight: 44 }}
            >
              <Text style={{ color: "#9d2018", fontWeight: "700" }}>
                {state
                  ? "Try again"
                  : searchAll
                    ? "Search all brands"
                    : "Show all dishes"}
              </Text>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="link"
            accessibilityHint="Opens dish options on the Café 1 website"
            onPress={() => open(dishPath(item))}
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: pressed ? "#faede5" : "white",
              padding: 17,
              borderRadius: 18,
              gap: 7,
              marginBottom: 10,
              borderWidth: 1,
              borderColor: "#e8dfd4",
            })}
          >
            <Text style={{ color: "#745143", fontSize: 13 }}>
              {[item.brand, item.category].filter(Boolean).join(" · ")}
            </Text>
            <Text style={{ fontWeight: "700", fontSize: 19, color: "#302019" }}>
              {item.name}
            </Text>
            {!!item.description && (
              <Text
                numberOfLines={2}
                style={{ color: "#645950", lineHeight: 20 }}
              >
                {item.description}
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
              <Text style={{ color: "#302019", fontWeight: "700" }}>
                From £{(item.price / 100).toFixed(2)}
              </Text>
              <Text style={{ color: "#9d2018", fontWeight: "700" }}>
                Customise ↗
              </Text>
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          <Text style={{ color: "#58493f", marginVertical: 12 }}>
            Mix brands in one online basket. For allergy advice call 01727
            753228 before ordering.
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
        <Action label="View basket" path="/cart" primary />
        <Action label="Jury" path="/jury-menu" />
        <Action label="Judges" path="/judges" />
      </View>
    </View>
  );
}
registerRootComponent(App);
