import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Capa } from "@/componentes/Capa";
import { Esqueleto } from "@/componentes/Esqueleto";
import { IconeBusca } from "@/componentes/Icones";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import type { NomeDeTipo } from "@/nucleo/tipos";
import { buscarSugestoes, MINIMO_DE_LETRAS } from "@/recursos/catalogo/buscar";
import { ambienteDoCatalogo } from "@/recursos/catalogo/contexto";

// Quantas capas o seletor mostra. Quatro cabem numa fileira de celular
// do tamanho de uma capa de card, e escolher entre quatro é rápido.
const QUANTAS = 4;
const LARGURA_DA_MOLDURA = 64 + 2 * 2 + 2 * borda.padrao;
const ALTURA_DA_MOLDURA = 92 + 2 * 2 + 2 * borda.padrao;

type Estado =
  | { fase: "fechado"; capas: string[] }
  | { fase: "sem-nome"; capas: string[] }
  | { fase: "buscando"; capas: string[] }
  | { fase: "nada"; capas: string[] }
  | { fase: "aberto"; capas: string[] };

// ---------- escolher a capa entre as encontradas ----------
// Porte do `EscolherCapa.jsx` da web: a busca de sugestões do catálogo já
// devolve várias obras com capa, e aqui elas viram uma fileira de miniaturas
// para a pessoa trocar pela edição ou temporada que preferir.
export function EscolherCapa({
  nome,
  tipo,
  atual,
  aoEscolher,
}: {
  nome: string;
  tipo: NomeDeTipo;
  atual: string;
  aoEscolher: (url: string) => void;
}) {
  const { cor } = useTema();
  const [estado, setEstado] = useState<Estado>({ fase: "fechado", capas: [] });
  const vez = useRef(0);

  const procurar = async () => {
    const termo = nome.trim();
    if (termo.length < MINIMO_DE_LETRAS) {
      setEstado({ fase: "sem-nome", capas: [] });
      return;
    }
    const minha = ++vez.current;
    setEstado({ fase: "buscando", capas: [] });
    try {
      const lista = await buscarSugestoes(termo, tipo, await ambienteDoCatalogo());
      if (vez.current !== minha) return;
      const capas = [
        ...new Set(
          (lista ?? [])
            .map((s) => s.capa)
            .filter((u): u is string => typeof u === "string" && u.trim() !== "")
        ),
      ].slice(0, QUANTAS);
      setEstado({ fase: capas.length > 0 ? "aberto" : "nada", capas });
    } catch {
      if (vez.current === minha) setEstado({ fase: "nada", capas: [] });
    }
  };

  const buscando = estado.fase === "buscando";

  return (
    <View style={{ gap: espaco.apertado }}>
      <Pressable
        onPress={() => void procurar()}
        disabled={buscando}
        accessibilityRole="button"
        accessibilityState={{ disabled: buscando, busy: buscando }}
        style={{
          minHeight: 48,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pequeno,
          overflow: "hidden",
          opacity: buscando ? 0.6 : 1,
        }}
      >
        {({ pressed }) => (
          <View
            testID="fundo-de-escolher-capa"
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              paddingHorizontal: espaco.padrao,
              backgroundColor: pressed ? cor.surface2 : cor.surface,
            }}
          >
            <IconeBusca tamanho={15} cor={cor.ink} />
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.ink }}>
              {buscando ? "Procurando capas…" : "Escolher entre capas encontradas"}
            </Text>
          </View>
        )}
      </Pressable>

      {buscando ? (
        <View
          accessible
          accessibilityLabel="Buscando capas"
          style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}
        >
          {Array.from({ length: QUANTAS }, (_, i) => (
            <Esqueleto
              key={i}
              largura={LARGURA_DA_MOLDURA}
              altura={ALTURA_DA_MOLDURA}
              arredondamento={raio.pequeno}
            />
          ))}
        </View>
      ) : null}

      {estado.fase === "sem-nome" ? (
        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          Digite o nome primeiro.
        </Text>
      ) : null}

      {estado.fase === "nada" ? (
        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          Não achei capas para esse nome. Envie uma imagem ou cole a URL.
        </Text>
      ) : null}

      {estado.fase === "aberto" ? (
        <View
          accessibilityLabel="Capas encontradas"
          style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}
        >
          {estado.capas.map((url, i) => {
            const selecionada = url === atual;
            return (
              <Pressable
                key={url}
                onPress={() => {
                  void Haptics.selectionAsync();
                  aoEscolher(url);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Usar a capa ${i + 1}`}
                accessibilityState={{ selected: selecionada }}
                style={{
                  borderWidth: borda.padrao,
                  borderColor: selecionada ? cor.red : cor.linha,
                  borderRadius: raio.pequeno,
                  overflow: "hidden",
                }}
              >
                {({ pressed }) => (
                  <View
                    testID={`fundo-da-capa-${i + 1}`}
                    style={{
                      padding: 2,
                      backgroundColor: cor.surface,
                      opacity: pressed ? 0.78 : 1,
                    }}
                  >
                    <Capa url={url} nome={nome} largura={64} altura={92} />
                    {selecionada ? (
                      <View
                        testID={`selo-da-capa-${i + 1}`}
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                        style={{
                          position: "absolute",
                          top: 4,
                          right: 4,
                          width: 20,
                          height: 20,
                          borderRadius: raio.pequeno,
                          borderWidth: borda.fina,
                          borderColor: cor.surface,
                          backgroundColor: cor.red,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text
                          maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
                          style={{
                            fontFamily: familias.corpoBold,
                            fontSize: 12,
                            lineHeight: 16,
                            color: cor.sobreRed,
                          }}
                        >
                          ✓
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
