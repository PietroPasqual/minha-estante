import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { Capa } from "@/componentes/Capa";
import { IconeBusca } from "@/componentes/Icones";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import type { NomeDeTipo } from "@/nucleo/tipos";
import { buscarSugestoes, MINIMO_DE_LETRAS } from "@/recursos/catalogo/buscar";
import { ambienteDoCatalogo } from "@/recursos/catalogo/contexto";

// Quantas capas o seletor mostra. Quatro cabem numa fileira de celular
// do tamanho de uma capa de card, e escolher entre quatro é rápido.
const QUANTAS = 4;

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
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          paddingHorizontal: espaco.padrao,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: cor.surface,
          opacity: buscando ? 0.6 : 1,
        }}
      >
        {buscando ? (
          <ActivityIndicator size="small" color={cor.ink} />
        ) : (
          <IconeBusca tamanho={15} cor={cor.ink} />
        )}
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.ink }}>
          {buscando ? "Procurando capas…" : "Escolher entre capas encontradas"}
        </Text>
      </Pressable>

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
                  borderWidth: selecionada ? borda.enfase : borda.padrao,
                  borderColor: selecionada ? cor.red : cor.linha,
                  borderRadius: raio.pequeno,
                  padding: 2,
                  backgroundColor: cor.surface,
                }}
              >
                <Capa url={url} nome={nome} largura={64} altura={92} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
