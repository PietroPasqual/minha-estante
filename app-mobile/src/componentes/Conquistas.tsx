import { Text, View } from "react-native";

import { IconeDaConquista } from "@/componentes/IconesConquista";
import { Cartao } from "@/componentes/Cartao";
import { TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { espaco, familias, raio, tipografia } from "@/design/tokens";
import type { EstadoDaConquista } from "@/nucleo/conquistas";

// ---------- as conquistas, no fim das Estatísticas (Passo 12b, ADR 0038) ----------
// O fim do `StatsModal` da web: "Conquistas · 12/43" e uma linha por
// conquista, com o ícone (o cadeado enquanto trancada), o nome, o que ela
// pede e, quando dá, a barra do quanto falta. Cada linha é um elemento só
// para o leitor de tela, que diz o estado em palavras.
const ROTULO_DO_ESTADO = {
  feita: "conquistada",
  trancada: "ainda não",
  conferir: "falta conferir com a internet",
  web: "o app só sabe do backup exportado nele; exporte a estante em Conta, Seus dados",
} as const;

export function Conquistas({
  estados,
  atualizadas,
}: {
  estados: readonly EstadoDaConquista[];
  // de quando são as contagens do servidor, quando vieram do que ficou
  // guardado; `null` quando são de agora ou quando não há nenhuma
  atualizadas: string | null;
}) {
  const { cor } = useTema();
  const feitas = estados.filter((e) => e.estado === "feita").length;
  const aConferir = estados.filter((e) => e.estado === "conferir").length;
  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 18 };

  return (
    <>
      <TituloDeSecao>{`Conquistas · ${feitas}/${estados.length}`}</TituloDeSecao>
      {aConferir > 0 ? (
        <Text style={fraco}>
          {aConferir === 1 ? "Uma depende" : `${aConferir} dependem`} de amigos, grupos e da meta,
          que vêm do servidor: elas aparecem quando o app conseguir falar com ele.
        </Text>
      ) : null}
      {atualizadas ? (
        <Text style={fraco}>Amigos, grupos e meta como na última conexão, em {atualizadas}.</Text>
      ) : null}
      <View style={{ gap: espaco.apertado }}>
        {estados.map(({ conquista, estado, progresso }) => {
          const feita = estado === "feita";
          const falado = [
            conquista.nome,
            conquista.desc,
            ROTULO_DO_ESTADO[estado],
            progresso ? `${progresso.atual} de ${progresso.alvo}` : null,
          ]
            .filter(Boolean)
            .join(". ");
          return (
            <Cartao key={conquista.id} discreto>
              <View style={{ flexDirection: "row" }}>
                <View
                  testID={`faixa-${conquista.id}`}
                  style={{ width: 4, backgroundColor: feita ? cor.gold : "transparent" }}
                />
                <View
                  accessible
                  accessibilityLabel={falado}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: espaco.padrao,
                    padding: espaco.padrao,
                  }}
                >
                  <IconeDaConquista
                    nome={conquista.nome}
                    trancada={!feita}
                    cor={feita ? cor.ink : cor.muted}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      style={{
                        fontFamily: familias.corpoBold,
                        fontSize: 15,
                        color: feita ? cor.ink : cor.muted,
                      }}
                    >
                      {conquista.nome}
                    </Text>
                    <Text style={fraco}>{conquista.desc}</Text>
                    {progresso ? (
                      <View
                        style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}
                      >
                        <View
                          style={{
                            flex: 1,
                            height: 6,
                            borderRadius: raio.pequeno,
                            backgroundColor: cor.surface2,
                            overflow: "hidden",
                          }}
                        >
                          <View
                            testID={`progresso-${conquista.id}`}
                            style={{
                              width: `${progresso.pct}%`,
                              height: "100%",
                              backgroundColor: cor.gold,
                            }}
                          />
                        </View>
                        <Text
                          style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}
                        >
                          {progresso.atual}/{progresso.alvo}
                        </Text>
                      </View>
                    ) : null}
                    {estado === "conferir" || estado === "web" ? (
                      <Text style={{ ...fraco, fontStyle: "italic" }}>
                        {estado === "web" ? "Exporte a estante para abrir" : "Falta conferir"}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>
            </Cartao>
          );
        })}
      </View>
    </>
  );
}
