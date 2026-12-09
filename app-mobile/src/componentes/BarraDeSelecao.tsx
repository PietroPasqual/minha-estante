import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import {
  borda,
  espaco,
  familias,
  raio,
  status as tokensDeStatus,
  tipografia,
} from "@/design/tokens";
import { ORDEM_DOS_STATUS, STATUS, type NomeDeStatus } from "@/nucleo/tipos";

// ---------- a seleção múltipla (Passo 9d, ADR 0030) ----------
// A `BarraSelecao` da web: quantas estão marcadas, mover para um status,
// favoritar, arquivar, e sair. O "Cancelar" não exclui nada — na web ele
// era um ✕ vermelho sem rótulo, e o dono o leu como exclusão em lote. Aqui
// ele diz o que faz, e não tem a cor de destruir. Exclusão em lote não
// existe, lá nem aqui.
function Acao({
  rotulo,
  rotuloAcessivel,
  desligada,
  aoTocar,
  corDoPonto,
}: {
  rotulo: string;
  rotuloAcessivel: string;
  desligada: boolean;
  aoTocar: () => void;
  corDoPonto?: string;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      disabled={desligada}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel}
      accessibilityState={{ disabled: desligada }}
      style={{
        minHeight: 44,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        overflow: "hidden",
      }}
    >
      {({ pressed }) => (
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: espaco.padrao,
            backgroundColor: desligada ? cor.disabledBg : pressed ? cor.surface2 : cor.surface,
          }}
        >
          {corDoPonto ? (
            <View
              testID={`ponto-${rotulo}`}
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                backgroundColor: corDoPonto,
                opacity: desligada ? 0.4 : 1,
              }}
            />
          ) : null}
          <Text
            style={{
              fontFamily: familias.corpoBold,
              fontSize: 13,
              color: desligada ? cor.muted : cor.ink,
            }}
          >
            {rotulo}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function BarraDeSelecao({
  marcadas,
  aoMudarStatus,
  aoFavoritar,
  aoArquivar,
  aoOrganizar,
  pastas = [],
  aoCancelar,
}: {
  marcadas: number;
  aoMudarStatus: (status: NomeDeStatus) => void;
  aoFavoritar: () => void;
  aoArquivar: () => void;
  // Pasta e #tag (LoteOrganizar da web): devolve a frase de recusa, ou null
  // quando aplicou (e a barra fecha o formulário).
  aoOrganizar?: (modo: "pasta" | "tag", valor: string) => string | null;
  pastas?: readonly string[];
  aoCancelar: () => void;
}) {
  const { cor } = useTema();
  const nada = marcadas === 0;
  const [organizando, setOrganizando] = useState<"pasta" | "tag" | null>(null);
  const [valor, setValor] = useState("");
  const [recusa, setRecusa] = useState<string | null>(null);
  const abrir = (modo: "pasta" | "tag") => {
    setOrganizando(modo);
    setValor("");
    setRecusa(null);
  };
  const aplicar = () => {
    if (!organizando || !aoOrganizar) return;
    const r = aoOrganizar(organizando, valor);
    if (r) setRecusa(r);
    else setOrganizando(null);
  };
  const sugestoes = organizando === "pasta" ? pastas.filter((p) => p !== valor).slice(0, 8) : [];
  return (
    <View
      style={{
        borderTopWidth: borda.padrao,
        borderTopColor: cor.ink,
        backgroundColor: cor.surface,
        paddingTop: espaco.apertado,
        paddingBottom: espaco.apertado,
        gap: espaco.apertado,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: espaco.folgado,
          gap: espaco.apertado,
        }}
      >
        <Text
          accessibilityLiveRegion="polite"
          style={{ flex: 1, fontSize: tipografia.corpo.tamanho, color: cor.ink }}
        >
          {nada ? (
            "Toque nas obras para marcar"
          ) : (
            <>
              <Text style={{ fontFamily: familias.corpoSemibold }}>{marcadas}</Text>
              {marcadas === 1 ? " obra marcada" : " obras marcadas"}
            </>
          )}
        </Text>
        <Acao
          rotulo="✕ Cancelar"
          rotuloAcessivel="Sair da seleção"
          desligada={false}
          aoTocar={aoCancelar}
        />
      </View>
      {organizando ? (
        <View style={{ paddingHorizontal: espaco.folgado, gap: espaco.apertado }}>
          <TextInput
            value={valor}
            onChangeText={(v) => {
              setValor(v);
              setRecusa(null);
            }}
            autoFocus
            autoCapitalize={organizando === "tag" ? "none" : "sentences"}
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={aplicar}
            placeholder={organizando === "pasta" ? "Nome da pasta (vazio tira da pasta)" : "#tag"}
            placeholderTextColor={cor.muted}
            accessibilityLabel={
              organizando === "pasta"
                ? "Pasta para as obras marcadas"
                : "Tag para as obras marcadas"
            }
            style={{
              minHeight: 44,
              paddingHorizontal: espaco.padrao,
              borderWidth: borda.padrao,
              borderColor: recusa ? cor.red : cor.ink,
              borderRadius: raio.pequeno,
              backgroundColor: cor.paper,
              color: cor.ink,
              fontFamily: familias.corpo,
              fontSize: tipografia.corpo.tamanho,
            }}
          />
          {sugestoes.length > 0 ? (
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: espaco.respiro }}
            >
              {sugestoes.map((p) => (
                <Acao
                  key={p}
                  rotulo={p}
                  rotuloAcessivel={`Usar a pasta ${p}`}
                  desligada={false}
                  aoTocar={() => {
                    setValor(p);
                    setRecusa(null);
                  }}
                />
              ))}
            </ScrollView>
          ) : null}
          {recusa ? (
            <Text accessibilityRole="alert" style={{ color: cor.red, fontSize: 13 }}>
              {recusa}
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", gap: espaco.respiro }}>
            <Acao rotulo="Aplicar" rotuloAcessivel="Aplicar" desligada={nada} aoTocar={aplicar} />
            <Acao
              rotulo="Voltar"
              rotuloAcessivel="Voltar para as ações"
              desligada={false}
              aoTocar={() => setOrganizando(null)}
            />
          </View>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: espaco.folgado, gap: espaco.respiro }}
        >
          {ORDEM_DOS_STATUS.map((status) => (
            <Acao
              key={status}
              rotulo={STATUS[status].label}
              rotuloAcessivel={`Mover para ${STATUS[status].label}`}
              desligada={nada}
              aoTocar={() => aoMudarStatus(status)}
              corDoPonto={cor[tokensDeStatus[status].cor]}
            />
          ))}
          <View
            testID="divisor-da-selecao"
            style={{
              width: borda.fina,
              alignSelf: "stretch",
              marginVertical: espaco.apertado,
              marginHorizontal: espaco.respiro,
              backgroundColor: cor.linha,
            }}
          />
          <Acao rotulo="★" rotuloAcessivel="Favoritar" desligada={nada} aoTocar={aoFavoritar} />
          {aoOrganizar ? (
            <>
              <Acao
                rotulo="Pasta"
                rotuloAcessivel="Pôr numa pasta"
                desligada={nada}
                aoTocar={() => abrir("pasta")}
              />
              <Acao
                rotulo="#Tag"
                rotuloAcessivel="Aplicar uma tag"
                desligada={nada}
                aoTocar={() => abrir("tag")}
              />
            </>
          ) : null}
          <Acao
            rotulo="Arquivar"
            rotuloAcessivel="Arquivar"
            desligada={nada}
            aoTocar={aoArquivar}
          />
        </ScrollView>
      )}
    </View>
  );
}

// ---------- o card, enquanto se seleciona ----------
// No modo de seleção o toque não chega aos botões de dentro (abrir, ★, +1):
// vira marcar e desmarcar, como na web. Aqui o card inteiro passa a ser UM
// alvo, uma caixa de marcar com o nome da obra, e o de dentro sai do leitor
// de tela — senão ele leria sete botões que não respondem.
export function Marcavel({
  nome,
  marcada,
  aoAlternar,
  children,
}: {
  nome: string;
  marcada: boolean;
  aoAlternar: () => void;
  children: React.ReactNode;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoAlternar}
      accessibilityRole="checkbox"
      accessibilityLabel={nome}
      accessibilityState={{ checked: marcada }}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ opacity: marcada ? 1 : 0.75 }}
      >
        {children}
      </View>
      {marcada ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: -3,
            left: -3,
            right: -3,
            bottom: -3,
            borderWidth: 3,
            borderColor: cor.red,
            borderRadius: raio.medio,
          }}
        />
      ) : null}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 4,
          left: 4,
          width: 22,
          height: 22,
          borderRadius: raio.pequeno,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          backgroundColor: marcada ? cor.red : cor.surface,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {marcada ? (
          <Text
            maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
            style={{ fontFamily: familias.corpoBold, fontSize: 12, color: cor.sobreRed }}
          >
            ✓
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
