import React, { useState } from "react";
import { View, Image } from "react-native";
import { prints, views } from "../src/lib/art-sheets";

const sheets = {
  category: require("../src/assets/cafe-counter-icons.webp"),
  dish: require("../src/assets/dish-icons.webp"),
  extra: require("../src/assets/counter-extras.webp"),
};

function Print({ item, size }) {
  const view = views.get(item.art);
  const category = Object.hasOwn(prints, item.art) ? item.art : item.section;
  if (!view && !Object.hasOwn(prints, category)) return null;
  const [x, y, w, h] = view?.bounds ?? prints[category];
  const scale = size / Math.max(w, h);
  return (
    <View style={{ width: w * scale, height: h * scale, overflow: "hidden" }}>
      <Image
        accessible={false}
        source={sheets[view?.sheet ?? "category"]}
        resizeMode="stretch"
        style={{
          position: "absolute",
          left: -x * scale,
          top: -y * scale,
          width: (view ? 1254 : 900) * scale,
          height: (view ? 1254 : 720) * scale,
        }}
      />
    </View>
  );
}

export default function MenuImage({ item, size = 54 }) {
  const uri = item.image_url?.trim();
  const [loaded, setLoaded] = useState(null);
  const [broken, setBroken] = useState(null);
  const photo = uri?.startsWith("https://") && broken !== uri;
  return (
    <View
      pointerEvents="none"
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
    >
      {(!photo || loaded !== uri) && <Print item={item} size={size} />}
      {photo && (
        <Image
          key={uri}
          accessible={false}
          source={{ uri }}
          resizeMode="cover"
          onLoad={() => setLoaded(uri)}
          onError={() => setBroken(uri)}
          style={{
            position: "absolute",
            width: size,
            height: size,
            borderRadius: 10,
            opacity: loaded === uri ? 1 : 0,
          }}
        />
      )}
    </View>
  );
}
