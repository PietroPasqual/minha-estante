import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { IconeChevronDir, IconeRelogio } from "@/componentes/Icones";
import { Cartao } from "@/componentes/Cartao";
import { QuadroDeIcone } from "@/componentes/Lista";
import { Lombada } from "@/componentes/Lombada";
import { TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import type { Sessao } from "@/nucleo/sessaoLeitura";
import type { Obra } from "@/recursos/estante/repositorio";
import { relogioAnda, resumoDaSessao, type ResumoDaSessao } from "@/recursos/sessao/resumo";

// ---------- a sessão em andamento, a um toque ----------
// O aceite do Passo 8: abrir o app e voltar a ler em no máximo dois toques.
// A Pilha é a primeira tela; este card é o toque.
export function CartaoDaSessao({
  obra,
  resumo: resumoExterno,
  sessao,
  ativa = true,
  aoAbrir,
}: {
  obra: string | null;
  resumo?: ResumoDaSessao;
  sessao?: Sessao;
  ativa?: boolean;
  aoAbrir: () => void;
}) {
  const { cor } = useTema();
  const [agora, setAgora] = useState(() => Date.now());

  // Só tiquetaqueia com algum número andando (ver `relogioAnda`). Parado,
  // o `agora` do último tique pode ser de antes da pausa (pausada na aba
  // Ler, com a Pilha fora de foco): o relógio congela no instante da
  // pausa, que é o que ele mostraria com o tique ligado.
  const anda = ativa && relogioAnda(sessao);
  useEffect(() => {
    if (!anda) return undefined;
    const tique = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(tique);
  }, [anda]);

  const pausadaEm = sessao?.pausadaSessaoEm ?? null;
  const instante = !anda && pausadaEm !== null ? Math.max(agora, pausadaEm) : agora;
  const resumo = resumoExterno ?? (sessao ? resumoDaSessao(sessao, instante) : null);
  if (!resumo) return null;

  // Sem cronômetro, o relógio da sessão no lugar: o mesmo número que a
  // aba Ler mostra no topo.
  const tempo = resumo.restante
    ? `${resumo.cronometro}: ${resumo.restante}${resumo.pausado ? " (pausado)" : ""}`
    : resumo.relogio
      ? `Tempo de sessão: ${resumo.relogio}`
      : null;

  return (
    // ---------- a sessão aberta é o aviso do Steely (ADR 0062) ----------
    // O `.banner` do protótipo: o tom suave do destaque, a borda dele, o
    // quadro do ícone e a seta. É a única coisa da Pilha que está
    // acontecendo agora — e ela se destaca sem precisar de outra caixa.
    <Cartao
      cor={tom(cor.red, 0.3)}
      arredondamento={raio.grande}
      style={{ backgroundColor: tom(cor.red, 0.08) }}
    >
      <Pressable
        onPress={aoAbrir}
        accessibilityRole="button"
        accessibilityLabel={[
          "Sessão de leitura",
          obra,
          resumo.estado,
          tempo,
          "Toque para voltar a ler",
        ]
          .filter(Boolean)
          .join(". ")}
        style={{
          paddingVertical: 14,
          paddingHorizontal: espaco.folgado,
          flexDirection: "row",
          alignItems: "center",
          gap: espaco.padrao,
        }}
      >
        <QuadroDeIcone icone={IconeRelogio} cor={cor.red} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={{
              fontFamily: familias.corpoBold,
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
            }}
          >
            {resumo.estado}
          </Text>
          <Text
            numberOfLines={1}
            style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.ink }}
          >
            {obra ?? "Sessão só com o cronômetro"}
          </Text>
        </View>
        {resumo.restante || resumo.relogio ? (
          <Text
            style={{
              fontFamily: familias.contador,
              fontSize: 24,
              // O regressivo pausado e o relógio da sessão parada ficam
              // apagados: os dois estão de pé, e não correndo.
              color:
                (resumo.restante && resumo.pausado) || (!resumo.restante && !resumo.lendo)
                  ? cor.muted
                  : cor.ink,
              fontVariant: ["tabular-nums"],
            }}
          >
            {resumo.restante ?? resumo.relogio}
          </Text>
        ) : null}
        <IconeChevronDir tamanho={20} cor={cor.red} />
      </Pressable>
    </Cartao>
  );
}

// ---------- o primeiro uso ensina o primeiro gesto ----------
// Estante vazia e nenhuma sessão: a Pilha não tem o que mostrar, e "Nada
// aberto agora" não diz o que fazer. Aqui ela diz, e leva até lá.
export function PrimeiroUso({
  aoAdicionar,
  aoImportar,
}: {
  aoAdicionar: () => void;
  aoImportar?: () => void;
}) {
  const { cor } = useTema();
  return (
    <Cartao>
      <View style={{ padding: espaco.folgado, gap: espaco.padrao }}>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: familias.display, fontSize: 20, color: cor.ink }}
        >
          Sua pilha começa com uma obra
        </Text>
        <Text style={{ fontFamily: familias.corpo, fontSize: 16, lineHeight: 24, color: cor.ink }}>
          Busque no catálogo ou digite o nome, com o capítulo em que você está.
        </Text>
        <Pressable
          onPress={aoAdicionar}
          accessibilityRole="button"
          accessibilityLabel="Adicionar a primeira obra"
          style={{
            minHeight: 48,
            justifyContent: "center",
            alignItems: "center",
            borderWidth: borda.padrao,
            borderColor: cor.red,
            borderRadius: raio.medio,
            backgroundColor: cor.red,
          }}
        >
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.sobreRed }}>
            + Adicionar a primeira obra
          </Text>
        </Pressable>
        {/* Quem já acompanha em outro site tem a lista pronta lá:
            recadastrar à mão é o motivo mais comum de não voltar (o
            onboarding da web oferece o mesmo). */}
        {aoImportar ? (
          <Pressable
            onPress={aoImportar}
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
              Trazer minha lista do AniList
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Cartao>
  );
}

export type ItemDeProgresso = {
  chave: string;
  nome: string;
  quanto: string;
  quando: string;
  aoAbrir: () => void;
};

export function UltimosProgressos({ itens }: { itens: readonly ItemDeProgresso[] }) {
  const { cor } = useTema();
  if (!itens.length) return null;
  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao>Últimos progressos</TituloDeSecao>
      {itens.map((item) => (
        <Pressable
          key={item.chave}
          onPress={item.aoAbrir}
          accessibilityRole="button"
          accessibilityLabel={`${item.nome}, ${item.quanto}, ${item.quando}`}
          style={{
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: espaco.padrao,
            borderBottomWidth: 1,
            borderBottomColor: cor.surface2,
          }}
        >
          <Text
            numberOfLines={1}
            style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
          >
            {item.nome}
          </Text>
          {/* A data numa coluna de largura fixa: "ontem" e "30/09"
              terminam no mesmo lugar (no primeiro APK, cada linha acabava
              num ponto). */}
          <Text style={{ fontFamily: familias.corpo, fontSize: 14, color: cor.green }}>
            {item.quanto}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              fontFamily: familias.corpo,
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
              width: 50,
              textAlign: "right",
            }}
          >
            {item.quando}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

// ---------- as lombadas em carrossel ----------
// A estante inteira cabe de lado, na largura do polegar. Cada lombada é um
// botão com nome e status para o leitor de tela, e a rolagem horizontal é
// a do sistema — que o VoiceOver e o TalkBack já sabem atravessar.
const alturaDaLombada = (id: string) =>
  106 + (Array.from(id).reduce((soma, c) => soma + c.charCodeAt(0), 0) % 17);

export function CarrosselDeLombadas({
  obras,
  aoAbrir,
  aoVerTudo,
}: {
  obras: readonly Obra[];
  aoAbrir: (obra: Obra) => void;
  aoVerTudo: () => void;
}) {
  const { cor } = useTema();
  if (!obras.length) return null;
  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao
        acao={{ rotulo: "Ver tudo", rotuloAcessivel: "Ver a estante inteira", aoTocar: aoVerTudo }}
      >
        Na estante
      </TituloDeSecao>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={`Lombadas da estante, ${obras.length} obras`}
          contentContainerStyle={{
            gap: espaco.apertado,
            paddingTop: espaco.respiro,
            alignItems: "flex-end",
          }}
        >
          {obras.map((obra) => (
            <Lombada
              key={obra.id}
              obra={obra}
              altura={alturaDaLombada(obra.id)}
              aoAbrir={() => aoAbrir(obra)}
            />
          ))}
        </ScrollView>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ height: 3, backgroundColor: cor.ink, borderRadius: 2 }}
        />
      </View>
    </View>
  );
}
