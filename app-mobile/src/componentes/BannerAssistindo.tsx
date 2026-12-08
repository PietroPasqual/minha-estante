import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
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
        <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espaco.apertado }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{
                  fontFamily: familias.corpoExtrabold,
                  fontSize: tipografia.rotulo.tamanho,
                  letterSpacing: tipografia.rotulo.espacamento,
                  textTransform: "uppercase",
                  color: cor.muted,
                }}
              >
                {`${NOME_DO_STREAMING[principal.v.streaming]} · Assistido`}
              </Text>
              <Text
                numberOfLines={2}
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
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 18, color: cor.muted }}>
                ×
              </Text>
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
                style={{
                  minHeight: 48,
                  paddingHorizontal: espaco.apertado,
                  justifyContent: "center",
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
              </Pressable>
            ) : null}
          </View>
        </View>
      </Cartao>
    </View>
  );
}
