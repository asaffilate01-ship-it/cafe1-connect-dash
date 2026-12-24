import { registerRootComponent } from "expo";
import React, { useState, useEffect } from "react";
import {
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
function Action({ label, path }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => open(path)}
      style={{ backgroundColor: "#9d2018", borderRadius: 24, padding: 14 }}
    >
      <Text style={{ fontWeight: "700", color: "white" }}>{label}</Text>
    </Pressable>
  );
}
function App() {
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
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#faf6ed",
        paddingTop:
          Platform.OS === "ios"
            ? 64
            : Math.max(34, StatusBar.currentHeight || 0),
      }}
    >
      <StatusBar barStyle="dark-content" />
      <FlatList
        contentContainerStyle={{ padding: 18, paddingBottom: 72, gap: 12 }}
        onRefresh={() => setRetry((n) => n + 1)}
        refreshing={state.startsWith("Loading")}
        keyExtractor={(i) => i.id}
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <Image
              source={{ uri: origin + "/brands/cafe.webp" }}
              style={{ width: 84, height: 78 }}
              resizeMode="contain"
              accessibilityLabel="Café 1"
            />
            <Text style={{ fontSize: 32, fontWeight: "900", color: "#35251d" }}>
              Café 1 Classics
            </Text>
            <Text>
              St Albans · Choose dine-in, collection or delivery, now or later
              where available. Customise and pay securely on our website.
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Action label="Order online" path="/menu" />
              <Action label="Jury only" path="/jury-menu" />
              <Action label="Judges" path="/judges" />
            </View>
            <TextInput
              accessibilityLabel="Search dishes"
              placeholder="Search dishes or brands"
              placeholderTextColor="#645950"
              value={query}
              onChangeText={setQuery}
              style={{
                padding: 15,
                color: "#231911",
                backgroundColor: "white",
                borderRadius: 16,
              }}
            />
            <Text>
              For allergies, contact the team before ordering on 01727 753228.
            </Text>
          </View>
        }
        ListEmptyComponent={<Text>{state || "No matching dishes"}</Text>}
        data={items.filter((i) =>
          (i.name + " " + i.brand).toLowerCase().includes(query.toLowerCase()),
        )}
        renderItem={({ item }) => (
          <Pressable
            style={{
              backgroundColor: "white",
              padding: 18,
              borderRadius: 16,
              gap: 6,
            }}
            accessibilityRole="link"
            onPress={() =>
              open("/menu?brand=" + encodeURIComponent(item.range))
            }
          >
            <Text style={{ color: "#9d2018", fontWeight: "700" }}>
              {item.brand}
            </Text>
            <Text style={{ fontWeight: "800", fontSize: 19, color: "#302019" }}>
              {item.name}
            </Text>
            <Text style={{ color: "#544738" }}>
              From £{(item.price / 100).toFixed(2)} · Choose options →
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
registerRootComponent(App);
