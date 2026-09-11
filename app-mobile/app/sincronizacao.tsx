import * as Clipboard from "expo-clipboard";
import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { obterFila } from "@/sync/contexto";
import { registrar } from "@/seguranca/logger";

type Quadro = {
  pendentes: number;
  quarentena: number;
  esperandoBackoff: number;
  deOutraConta: number;
};

const VAZIO: Quadro = { pendentes: 0, quarentena: 0, esperandoBackoff: 0, deOutraConta: 0 };

export default function Sincronizacao() {
  const { cor } = useTema();
  const router = useRouter();
  const [quadro, setQuadro] = useState<Quadro>(VAZIO);
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    try {
      const fila = await obterFila();
      setQuadro(await fila.diagnostico(""));
      setErro(null);
    } catch (e) {
      registrar.erro("não foi possível ler o diagnóstico da fila", e);
      setErro("Não foi possível ler a fila agora.");
    }
  }, []);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  // ---------- o que vai para a área de transferência ----------
  // Números e classes, e nada mais. O `ultimo_erro` de uma operação pode
  // trazer o conteúdo da linha que falhou — título de obra, texto de
  // mensagem — e isto vai para onde a pessoa colar: um e-mail, uma
  // conversa. Diagnóstico é para saber o QUE falhou, não o quê estava
  // dentro.
  const copiar = async () => {
    const texto = [
      "Estanty — diagnóstico de sincronização",
      `pendentes: ${quadro.pendentes}`,
      `esperando nova tentativa: ${quadro.esperandoBackoff}`,
      `paradas (quarentena): ${quadro.quarentena}`,
      `de outra conta: ${quadro.deOutraConta}`,
    ].join("\n");
    await Clipboard.setStringAsync(texto);
    setCopiado(true);
  };

  const linha = (rotulo: string, valor: number, nota?: string) => (
    <View key={rotulo} style={{ gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: espaco.apertado }}>
        <Text
          style={{
            fontFamily: familias.display,
            fontSize: 26,
            color: valor > 0 ? cor.ink : cor.muted,
            minWidth: 44,
          }}
        >
          {valor}
        </Text>
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink, flex: 1 }}>
          {rotulo}
        </Text>
      </View>
      {nota ? (
        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 18 }}>
          {nota}
        </Text>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Tela titulo="Sincronização">
        <TituloDeSecao>O que ainda não subiu</TituloDeSecao>

        <Sombra>
          <View style={{ padding: espaco.folgado, gap: espaco.folgado }}>
            {linha(
              "esperando a vez",
              quadro.pendentes - quadro.esperandoBackoff,
              "Sobem assim que houver rede."
            )}
            {linha(
              "aguardando nova tentativa",
              quadro.esperandoBackoff,
              "Falharam e vão tentar de novo sozinhas, em intervalos que aumentam."
            )}
            {linha(
              "paradas",
              quadro.quarentena,
              "Não vão sozinhas. Nada foi apagado — elas ficam guardadas até alguém decidir."
            )}
            {quadro.deOutraConta > 0
              ? linha(
                  "de outra conta",
                  quadro.deOutraConta,
                  "Ficam guardadas até a conta dona entrar. Não somem e não sobem por você."
                )
              : null}
          </View>
        </Sombra>

        {erro ? (
          <Text style={{ color: cor.red, fontFamily: familias.corpoBold }}>{erro}</Text>
        ) : null}

        <View style={{ flexDirection: "row", gap: espaco.apertado, flexWrap: "wrap" }}>
          <Pressable
            onPress={recarregar}
            accessibilityRole="button"
            style={{
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.pequeno,
              paddingVertical: espaco.apertado,
              paddingHorizontal: espaco.padrao,
              backgroundColor: cor.red,
            }}
          >
            <Text style={{ fontFamily: familias.corpoExtrabold, color: cor.sobreRed }}>
              Atualizar
            </Text>
          </Pressable>

          <Pressable
            onPress={copiar}
            accessibilityRole="button"
            style={{
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.pequeno,
              paddingVertical: espaco.apertado,
              paddingHorizontal: espaco.padrao,
              backgroundColor: cor.surface2,
            }}
          >
            <Text style={{ fontFamily: familias.corpoExtrabold, color: cor.ink }}>
              {copiado ? "Copiado" : "Copiar detalhes"}
            </Text>
          </Pressable>
        </View>

        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 18 }}>
          Os detalhes copiados trazem números e nada do que você escreveu — nem título de obra, nem
          texto de mensagem.
        </Text>

        {/* O botão diz "Atualizar" e não "Tentar agora" porque é o que ele
            faz: relê a fila. O laço de envio existe e está testado, mas
            ainda não está ligado às tabelas — isso é o Passo 9. Um botão
            que promete tentar e só relê é o tipo de mentira pequena que
            faz a pessoa tocar cinco vezes achando que o app travou. */}

        <Pressable onPress={() => router.back()} accessibilityRole="button">
          <Text style={{ fontFamily: familias.corpoBold, color: cor.red }}>Voltar</Text>
        </Pressable>
      </Tela>
    </>
  );
}
