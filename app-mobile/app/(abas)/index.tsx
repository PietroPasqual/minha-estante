import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { useUserId } from "@/dados/useUserId";
import { obterFila } from "@/sync/contexto";

export default function Pilha() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const [pendentes, setPendentes] = useState(0);

  // ---------- a faixa só aparece quando há o que dizer ----------
  // Um aviso permanente de sincronização vira enfeite, e enfeite deixa de
  // ser lido. Ela some quando a fila esvazia.
  useEffect(() => {
    if (!userId) return undefined;
    let vivo = true;
    void obterFila()
      .then((fila) => fila.diagnostico(userId))
      .then((d) => {
        if (vivo) setPendentes(d.pendentes + d.quarentena);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [userId]);

  return (
    <Tela comMarca>
      {pendentes > 0 ? (
        <Pressable
          onPress={() => router.push("/sincronizacao")}
          accessibilityRole="button"
          accessibilityLabel={`${pendentes} alterações ainda não subiram. Abrir diagnóstico.`}
          style={{
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderLeftWidth: 8,
            borderLeftColor: cor.red,
            borderRadius: raio.pequeno,
            backgroundColor: cor.surface,
            padding: espaco.padrao,
            gap: 2,
          }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.ink }}>
            {pendentes === 1
              ? "1 alteração ainda não subiu"
              : `${pendentes} alterações ainda não subiram`}
          </Text>
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            Está tudo salvo no aparelho. Toque para ver o que falta.
          </Text>
        </Pressable>
      ) : null}

      <TituloDeSecao>Em cima da mesa</TituloDeSecao>
      <Sombra>
        <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
          <Text
            style={{
              fontFamily: familias.corpoExtrabold,
              fontSize: tipografia.rotulo.tamanho,
              letterSpacing: 1.1,
              textTransform: "uppercase",
              color: cor.muted,
            }}
          >
            Fundação
          </Text>
          <Text
            style={{ fontFamily: familias.corpo, fontSize: 16, lineHeight: 24, color: cor.ink }}
          >
            O esqueleto está de pé: tema seguindo o sistema, fontes embarcadas, barra com o lugar do
            quinto destino reservado, e a fila offline guardando o que não subiu. As lombadas e a
            sessão chegam no Passo 8.
          </Text>
        </View>
      </Sombra>
    </Tela>
  );
}
