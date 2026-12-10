import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { Capa } from "@/componentes/Capa";
import { Cartao } from "@/componentes/Cartao";
import { BotaoDeAcao } from "@/componentes/Formulario";
import { useTema } from "@/design/tema";
import { espaco, familias, raio, tipografia } from "@/design/tokens";
import { NOME_DO_STREAMING, rotuloDoEpisodio } from "@/nucleo/assistindo";
import { gravacaoDe } from "@/nucleo/casarComEstante";
import { usePendenciasAssistindo } from "@/recursos/assistindo/contexto";

// Card compacto no topo da Estante/Home quando há episódio ou filme contado
// aguardando confirmação de 1 toque.
export function BannerAssistindo() {
  const { cor } = useTema();
  const router = useRouter();
  const { vistosPendentes, casar, marcar, dispensar, aviso, desfazer, fecharAviso, gravando } =
    usePendenciasAssistindo();
  const [marcouDaqui, setMarcouDaqui] = useState(false);

  // Casar cada pendente varre a estante e o catálogo: só refaz quando a lista
  // ou o casamento mudam, não a cada estado local (aviso, marcouDaqui).
  const candidatos = useMemo(
    () =>
      vistosPendentes.flatMap((v) => {
        const casamento = casar(v);
        const gravacao = gravacaoDe(casamento);
        if (casamento.situacao !== "casou" || !gravacao) return [];
        return [{ v, obra: casamento.obra, gravacao }];
      }),
    [vistosPendentes, casar]
  );

  const principal = candidatos[0];
  const mostrarAviso = Boolean(aviso && (marcouDaqui || aviso.automatico));

  if (!principal) {
    if (mostrarAviso && aviso) {
      return (
        <AvisoComDesfazer
          texto={aviso.texto}
          aoDesfazer={
            aviso.desfazer
              ? () => {
                  void desfazer();
                  setMarcouDaqui(false);
                }
              : undefined
          }
          aoFechar={() => {
            fecharAviso();
            setMarcouDaqui(false);
          }}
        />
      );
    }
    return null;
  }

  const ep = rotuloDoEpisodio(principal.v);
  const resumo = ep ? `${principal.obra.name} · ${ep}` : principal.obra.name;
  const totalPendentes = vistosPendentes.length;

  return (
    <View style={{ gap: espaco.apertado }}>
      {mostrarAviso && aviso ? (
        <AvisoComDesfazer
          texto={aviso.texto}
          aoDesfazer={aviso.desfazer ? () => void desfazer() : undefined}
          aoFechar={() => {
            fecharAviso();
            setMarcouDaqui(false);
          }}
        />
      ) : null}
      <Cartao cor={cor.green}>
        <View style={{ flexDirection: "row" }}>
          <View
            testID="faixa-do-banner-assistindo"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ width: 4, backgroundColor: cor.green }}
          />
          <View style={{ flex: 1, padding: espaco.padrao, gap: espaco.apertado }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espaco.padrao }}>
              <View
                testID="capa-do-banner-assistindo"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Capa
                  url={principal.obra.coverUrl}
                  nome={principal.obra.name}
                  largura={44}
                  altura={64}
                />
              </View>
              <View style={{ flex: 1, gap: espaco.respiro }}>
                <Text
                  testID="rotulo-do-banner-assistindo"
                  style={{
                    fontFamily: tipografia.rotulo.familia,
                    fontSize: tipografia.rotulo.tamanho,
                    lineHeight: tipografia.rotulo.entrelinha,
                    letterSpacing: tipografia.rotulo.espacamento,
                    textTransform: "uppercase",
                    color: cor.green,
                  }}
                >
                  {`${NOME_DO_STREAMING[principal.v.streaming]} · Assistido`}
                </Text>
                <Text
                  numberOfLines={3}
                  style={{
                    fontFamily: familias.corpoBold,
                    fontSize: tipografia.corpo.tamanho,
                    color: cor.ink,
                  }}
                >
                  {`Você terminou ${resumo}`}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Dispensar ${resumo}`}
                onPress={() => void dispensar(principal.v.id)}
                hitSlop={8}
                style={{
                  minWidth: 40,
                  minHeight: 40,
                  borderRadius: raio.pequeno,
                  overflow: "hidden",
                }}
              >
                {({ pressed }) => (
                  <View
                    testID="fundo-do-dispensar"
                    style={{
                      flex: 1,
                      minWidth: 40,
                      minHeight: 40,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: pressed ? cor.surface2 : "transparent",
                    }}
                  >
                    <Text
                      style={{ fontFamily: familias.corpoBold, fontSize: 18, color: cor.muted }}
                    >
                      ×
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
              <View style={{ flex: 1 }}>
                <BotaoDeAcao
                  rotulo={principal.gravacao.rotulo}
                  ocupado={gravando}
                  aoTocar={() => {
                    setMarcouDaqui(true);
                    void marcar(principal.gravacao, {
                      vistoId: principal.v.id,
                      origem: principal.v,
                    });
                  }}
                />
              </View>
              {totalPendentes > 1 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Ver todos os ${totalPendentes} episódios contados`}
                  onPress={() => router.push("/assistindo")}
                  style={{ minHeight: 48, borderRadius: raio.pequeno, overflow: "hidden" }}
                >
                  {({ pressed }) => (
                    <View
                      testID="fundo-do-ver-todos"
                      style={{
                        flex: 1,
                        minHeight: 48,
                        paddingHorizontal: espaco.apertado,
                        justifyContent: "center",
                        backgroundColor: pressed ? cor.surface2 : "transparent",
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: familias.corpoBold,
                          fontSize: tipografia.meta.tamanho,
                          color: cor.ink,
                          textDecorationLine: "underline",
                        }}
                      >
                        {`Ver todos (${totalPendentes})`}
                      </Text>
                    </View>
                  )}
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </Cartao>
    </View>
  );
}
