import { useState } from "react";
import { Pressable, Text } from "react-native";

import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio } from "@/design/tokens";

// ---------- o mesmo botão em toda a Descobrir (Passo 9e, ADR 0031) ----------
// O `BotaoQueroComecar` da web: a mídia que já está na estante leva até
// ela ("Ver na estante"); a que não está entra na Fila. Um botão só, nas
// duas listas e na ficha — é isso que faz o "já está na estante"
// responder igual em todo lugar. O rótulo acessível diz a ação E a obra:
// numa lista de dez, "＋ Fila" sozinho não diria de qual.
export function BotaoQueroComecar({
  titulo,
  naEstante,
  aoAdicionar,
  aoAbrir,
}: {
  titulo: string;
  naEstante: boolean;
  aoAdicionar: () => Promise<void>;
  aoAbrir: () => void;
}) {
  const { cor } = useTema();
  const [enviando, setEnviando] = useState(false);

  // ---------- as cores do `.con-btn` do site (Passo 16c, ADR 0058) ----------
  // "＋ Fila" é papel com borda de tinta, e não vermelho: numa lista de
  // dez, dez botões vermelhos gritavam mais que as capas. "Na estante" é
  // verde, o `.ok` do site — a obra já está com você.
  const estilo = (naEstante: boolean) => ({
    minHeight: 44,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    paddingHorizontal: espaco.apertado,
    borderWidth: borda.padrao,
    borderColor: cor.ink,
    borderRadius: raio.medio,
    backgroundColor: naEstante ? cor.green : cor.surface,
  });
  // O texto do botão: caixa alta e numa linha só, como o `.add-btn` do
  // site. "Ver na estante" quebrava em duas no cartão estreito das
  // Populares (Passo 16b, ADR 0057).
  const texto = (tinta: string) => ({
    fontFamily: familias.corpoExtrabold,
    fontSize: 12,
    letterSpacing: 0.3,
    textTransform: "uppercase" as const,
    color: tinta,
  });

  if (naEstante) {
    return (
      <Pressable
        onPress={aoAbrir}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${titulo} na minha estante`}
        style={estilo(true)}
      >
        <Text numberOfLines={1} adjustsFontSizeToFit style={texto(cor.sobreStatus)}>
          ✓ Na estante
        </Text>
      </Pressable>
    );
  }

  // O botão desliga enquanto grava. Não é ele a trava contra o toque
  // dobrado — dois toques no mesmo quadro veem o mesmo estado —, e sim a
  // tela, por mídia.
  const adicionar = async () => {
    setEnviando(true);
    try {
      await aoAdicionar();
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Pressable
      onPress={() => void adicionar()}
      disabled={enviando}
      accessibilityRole="button"
      accessibilityLabel={`Adicionar ${titulo} na Fila`}
      accessibilityState={{ disabled: enviando, busy: enviando }}
      style={estilo(false)}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit style={texto(cor.ink)}>
        {enviando ? "Adicionando…" : "＋ Fila"}
      </Text>
    </Pressable>
  );
}
