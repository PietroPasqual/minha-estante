import { View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { useHtmlDaMoldura, type PropsDaMoldura } from "@/componentes/useMoldura";
import { registrar } from "@/seguranca/logger";

// ---------- a moldura do site, numa WebView (Passo 16m, ADR 0067) ----------
// 150% da foto, centrada: é a `inset: -25%` do site, e a `viewBox` da arte
// já reserva os 25 de folga de cada lado (orelha, fita, chama). A WebView
// não recebe toque nem foco: o avatar embaixo dela é que é o botão.
//
// Ela não navega: só a página que o app montou carrega.
const SO_A_PAGINA = (r: { url: string }) => r.url === "about:blank" || r.url.startsWith("data:");

// ---------- endereço da página (Passo 16q, ADR 0067) ----------
// Sem `baseUrl`, o Android carrega o HTML com endereço vazio, e as
// referências `url(#…)` da arte (filtro do adesivo, recorte da fronha,
// máscaras do spray) não acham o próprio documento: o que tem filtro some
// (a Kuromi da Soneca) e o recorte é ignorado. Com `about:blank`, `#id`
// volta a apontar para a própria página. O iOS e o Chromium não mudam.
const ENDERECO = "about:blank";

const aoReceber = (e: WebViewMessageEvent) => {
  if (e.nativeEvent.data === "falhou") registrar.aviso("a moldura não abriu na WebView");
};

export function MolduraDoAvatar(props: PropsDaMoldura) {
  const html = useHtmlDaMoldura(props);
  if (!html) return null;
  const lado = props.tamanho * 1.5;
  return (
    <View
      testID="moldura-do-avatar"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        position: "absolute",
        left: -props.tamanho * 0.25,
        top: -props.tamanho * 0.25,
        width: lado,
        height: lado,
      }}
    >
      <WebView
        source={{ html, baseUrl: ENDERECO }}
        originWhitelist={["about:*", "data:*"]}
        onShouldStartLoadWithRequest={SO_A_PAGINA}
        onMessage={aoReceber}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        setSupportMultipleWindows={false}
        allowFileAccess={false}
        javaScriptCanOpenWindowsAutomatically={false}
        cacheEnabled={false}
        style={{ backgroundColor: "transparent", flex: 1 }}
        containerStyle={{ backgroundColor: "transparent" }}
      />
    </View>
  );
}
