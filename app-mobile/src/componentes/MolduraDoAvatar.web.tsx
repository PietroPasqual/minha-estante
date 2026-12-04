import { createElement } from "react";
import { View } from "react-native";

import { useHtmlDaMoldura, type PropsDaMoldura } from "@/componentes/useMoldura";

// Na web (a prévia do app), a mesma página num <iframe> isolado: a
// WebView não existe no navegador.
export function MolduraDoAvatar(props: PropsDaMoldura) {
  const html = useHtmlDaMoldura(props);
  if (!html) return null;
  const lado = props.tamanho * 1.5;
  return (
    <View
      testID="moldura-do-avatar"
      pointerEvents="none"
      accessibilityElementsHidden
      style={{
        position: "absolute",
        left: -props.tamanho * 0.25,
        top: -props.tamanho * 0.25,
        width: lado,
        height: lado,
      }}
    >
      {createElement("iframe", {
        srcDoc: html,
        sandbox: "allow-scripts",
        title: "moldura",
        "aria-hidden": true,
        tabIndex: -1,
        style: {
          border: 0,
          width: "100%",
          height: "100%",
          background: "transparent",
          pointerEvents: "none",
        },
      })}
    </View>
  );
}
