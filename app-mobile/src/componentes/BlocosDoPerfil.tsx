import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Capa } from "@/componentes/Capa";
import {
  BotaoDoCartao,
  CaixaDeNumero,
  CartaoDoPerfil,
  VazioDoPerfil,
} from "@/componentes/CartoesDoPerfil";
import { MapaDeCalor } from "@/componentes/Graficos";
import { IconeChama, IconeTipo } from "@/componentes/Icones";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio } from "@/design/tokens";
import { diaLocal } from "@/nucleo/datas";
import { diarioPorMes, fraseDoEvento, resumoDoMes, tituloDoDiario } from "@/nucleo/diario";
import { posicaoEmTexto } from "@/nucleo/lendoAgora";
import { seloDeReleitura } from "@/nucleo/releitura";
import type { NumerosDoGrupo } from "@/nucleo/statsPerfil";
import { calcularStreak, mapaDeCalor, melhorStreak, type Leitura } from "@/nucleo/streak";
import { STATUS, tipoDe } from "@/nucleo/tipos";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- os blocos do Perfil do site (Passo 16e, ADR 0060) ----------
// Cada um é o cartão de mesmo nome da web (`features/perfil/*Card.jsx`),
// com a mesma alça, o mesmo título e o mesmo texto de vazio. A conta de
// cada um não mora aqui: sai do núcleo portado e conferido contra a web
// (`statsPerfil`, `diario`, `lendoAgora`). Tocar numa obra abre a obra.

// ---------- a sequência ----------
// O `StreakCard`: some para quem nunca leu, como na web. Sem título grande:
// a alça já diz "sequência", e o número logo abaixo diz quantos dias.
export function CartaoDaSequencia({ leituras }: { leituras: readonly Leitura[] }) {
  const { cor } = useTema();
  const streak = calcularStreak(leituras);
  const melhor = melhorStreak(leituras);
  if (!streak.atual && !melhor && leituras.length === 0) return null;
  const dias = streak.atual === 1 ? "dia seguido" : "dias seguidos";

  return (
    <CartaoDoPerfil alca="Sequência de leitura" identidade recolhivel={false}>
      <View
        accessible
        accessibilityLabel={`${streak.atual} ${dias}${streak.hojeLido ? ", hoje já conta" : ""}${melhor > streak.atual ? `. Recorde: ${melhor}` : ""}`}
        style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}
      >
        <IconeChama tamanho={40} acesa={streak.hojeLido} />
        <Text
          style={{
            fontFamily: familias.corpoExtrabold,
            fontSize: 40,
            lineHeight: 46,
            color: cor.ink,
          }}
        >
          {streak.atual}
        </Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
            {dias}
          </Text>
          {melhor > streak.atual ? (
            <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
              recorde: {melhor}
            </Text>
          ) : null}
        </View>
      </View>
      {leituras.length > 0 ? (
        <View style={{ gap: espaco.respiro }}>
          <Text
            style={{
              fontFamily: familias.corpoBold,
              fontSize: 13,
              color: cor.muted,
            }}
          >
            Últimos 6 meses
          </Text>
          <MapaDeCalor dias={mapaDeCalor(leituras, 182)} />
        </View>
      ) : null}
    </CartaoDoPerfil>
  );
}

// ---------- "Lendo agora" ----------
// O `LendoAgoraCard`: a obra no meio, com a capa, o tipo e onde parou. Some
// quando não há nenhuma, e não vira "escolha o que você está lendo". A
// alça diz "Agora" e o título diz o verbo do tipo ("Vendo agora" para um
// anime).
export function CartaoLendoAgora({ obra }: { obra: Obra | null }) {
  const { cor } = useTema();
  const router = useRouter();
  if (!obra) return null;
  const t = tipoDe(obra);
  const posicao = posicaoEmTexto(obra);
  const parte = obra.lastChapter ? Math.max(0, Math.min(1, obra.chapter / obra.lastChapter)) : null;

  return (
    <CartaoDoPerfil alca="Agora" titulo={`${t.verbo} agora`}>
      <Pressable
        onPress={() => router.push(`/obra/${obra.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${obra.name}, ${t.label}, ${posicao}`}
        style={{ borderRadius: raio.pequeno, overflow: "hidden" }}
      >
        {({ pressed }) => (
          <View
            testID="lendo-agora-do-perfil"
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: espaco.padrao,
              backgroundColor: pressed ? cor.surface2 : "transparent",
            }}
          >
            <Capa url={obra.coverUrl} nome={obra.name} largura={60} altura={88} />
            <View style={{ flex: 1, gap: 5 }}>
              <Text
                numberOfLines={2}
                style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.ink }}
              >
                {obra.name}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <IconeTipo tipo={obra.tipo} tamanho={14} cor={cor.muted} />
                <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}>
                  {t.label}
                </Text>
              </View>
              <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.ink }}>
                {posicao}
              </Text>
            </View>
            <Text
              style={{
                fontFamily: familias.corpoBold,
                fontSize: 18,
                color: cor.muted,
                paddingRight: espaco.respiro,
              }}
            >
              →
            </Text>
          </View>
        )}
      </Pressable>
      {parte !== null ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Progresso"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(parte * 100), text: posicao }}
          style={{
            height: 11,
            borderRadius: raio.medio,
            backgroundColor: cor.surface2,
            overflow: "hidden",
          }}
        >
          <View
            testID="progresso-lendo-agora"
            style={{
              width: `${Math.round(parte * 100)}%`,
              height: "100%",
              backgroundColor: parte >= 1 ? cor.green : cor.red,
            }}
          />
        </View>
      ) : null}
    </CartaoDoPerfil>
  );
}

// ---------- o cabeçalho do acervo ----------
// O `CabecalhoSecao` da web entre as duas famílias: os blocos de cima são
// quem a pessoa é e o que está acontecendo; os de baixo, o que ela já leu.
export function CabecalhoDoAcervo({ total }: { total: number }) {
  const { cor } = useTema();
  return (
    <View style={{ marginTop: espaco.secao, gap: espaco.respiro }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: espaco.apertado }}>
        <Text
          accessibilityRole="header"
          style={{
            fontFamily: familias.display,
            fontSize: 30,
            lineHeight: 36,
            color: cor.ink,
          }}
        >
          Acervo
        </Text>
        <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
          {total === 1 ? "1 obra" : `${total} obras`}
        </Text>
      </View>
      <View style={{ width: 44, height: 4, backgroundColor: cor.red }} />
    </View>
  );
}

// ---------- os números de um grupo ----------
// O `StatsCard`: dois na tela, "Anime, séries & filmes" e "Mangá & livros"
// (o segundo com a alça do outro lado). A barra e a legenda têm as cores
// que cada status tem no resto do app; as arquivadas entram em vermelho. A
// releitura fica FORA da barra: não é um estado da obra, é uma coisa que
// aconteceu.
export function CartaoDeNumeros({
  titulo,
  tipoRef,
  dados,
}: {
  titulo: string;
  tipoRef: string;
  dados: NumerosDoGrupo<Obra>;
}) {
  const { cor } = useTema();
  const router = useRouter();
  const t = tipoDe({ tipo: tipoRef });
  const { total, notaMedia, favoritos, arquivadas, porStatus, releituras, campeas } = dados;
  const rotulo = (k: keyof typeof STATUS) => (k === "lendo" ? t.verbo : STATUS[k].label);
  const segmentos = [
    { chave: "lendo", rotulo: rotulo("lendo"), valor: porStatus.lendo ?? 0, cor: cor.green },
    {
      chave: "finalizado",
      rotulo: rotulo("finalizado"),
      valor: porStatus.finalizado ?? 0,
      cor: cor.blue,
    },
    { chave: "comecar", rotulo: rotulo("comecar"), valor: porStatus.comecar ?? 0, cor: cor.muted },
    {
      chave: "em_pausa",
      rotulo: rotulo("em_pausa"),
      valor: porStatus.em_pausa ?? 0,
      cor: cor.purple,
    },
    {
      chave: "dropado",
      rotulo: rotulo("dropado"),
      valor: porStatus.dropado ?? 0,
      cor: cor.medalha3,
    },
    { chave: "arquivadas", rotulo: "Arquivadas", valor: arquivadas, cor: cor.red },
  ];
  const soma = total || 1;
  const relidas = releituras.vezes > 0 ? releituras : null;

  return (
    <CartaoDoPerfil alca="Estatísticas" titulo={titulo}>
      {total === 0 ? (
        <VazioDoPerfil>Nada por aqui ainda.</VazioDoPerfil>
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <CaixaDeNumero rotulo="Total" valor={String(total)} />
            <CaixaDeNumero rotulo="Nota média" valor={notaMedia ? notaMedia.toFixed(2) : "—"} />
            <CaixaDeNumero rotulo="Favoritos" valor={String(favoritos)} />
          </View>

          <View
            accessible
            accessibilityLabel={`Distribuição de status de ${titulo}: ${segmentos
              .map((s) => `${s.rotulo} ${s.valor}`)
              .join(", ")}`}
            style={{
              flexDirection: "row",
              height: 12,
              borderRadius: raio.pequeno,
              backgroundColor: cor.surface2,
              overflow: "hidden",
            }}
          >
            {segmentos.map((s) =>
              s.valor > 0 ? (
                <View
                  key={s.chave}
                  testID={`segmento-${s.chave}`}
                  style={{ width: `${(s.valor / soma) * 100}%`, backgroundColor: s.cor }}
                />
              ) : null
            )}
          </View>

          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ gap: 7 }}
          >
            {segmentos.map((s) => (
              <View
                key={s.chave}
                style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}
              >
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: s.cor }} />
                <Text style={{ flex: 1, fontFamily: familias.corpo, fontSize: 13, color: cor.ink }}>
                  {s.rotulo}
                </Text>
                <Text
                  style={{
                    fontFamily: familias.corpo,
                    fontSize: 13,
                    fontWeight: "700",
                    color: cor.ink,
                  }}
                >
                  {s.valor}
                </Text>
              </View>
            ))}
          </View>

          {relidas ? (
            <View
              style={{
                gap: 7,
                paddingTop: espaco.padrao,
                borderTopWidth: borda.fina,
                borderStyle: "dashed",
                borderColor: cor.contorno,
              }}
            >
              <Text
                style={{
                  fontFamily: familias.corpo,
                  fontSize: 13,
                  fontWeight: "800",
                  color: cor.social,
                }}
              >
                {`↺ ${t.rePassado} ${relidas.obras} ${relidas.obras === 1 ? "obra" : "obras"} · ${relidas.vezes} ${relidas.vezes === 1 ? "vez" : "vezes"}`}
              </Text>
              {campeas.map(({ obra }) => (
                <View
                  key={obra.id}
                  style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}
                >
                  <Text
                    numberOfLines={1}
                    style={{ flex: 1, fontFamily: familias.corpo, fontSize: 13, color: cor.ink }}
                  >
                    {obra.name}
                  </Text>
                  <Text
                    style={{
                      fontFamily: familias.corpo,
                      fontSize: 13,
                      fontWeight: "700",
                      color: cor.ink,
                    }}
                  >
                    {seloDeReleitura(obra)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}
      <BotaoDoCartao
        rotulo="Ver estatísticas detalhadas"
        aoTocar={() => router.push("/estatisticas")}
      />
    </CartaoDoPerfil>
  );
}

// ---------- o diário ----------
// O `DiarioCard`: três meses cabem sem transformar o perfil num rolo, e o
// botão abre o resto — e some quando não há resto. O título descreve o
// diário INTEIRO, e não só os meses à mostra. As arquivadas já vêm de fora
// (quem chama passa a estante sem elas).
const MESES_DE_INICIO = 2;
// ---------- o resumo, com "ver mais" (Passo 16n, ADR 0068) ----------
// Um mês de leitura cheio virava uma tela inteira de linhas. Cada mês
// mostra as primeiras e abre o resto ali mesmo.
const LINHAS_POR_MES = 5;

const diaEMes = (iso: string) => {
  const [, m, d] = diaLocal(iso).split("-");
  return `${d}/${m}`;
};

export function CartaoDoDiario({ obras }: { obras: readonly Obra[] }) {
  const { cor } = useTema();
  const router = useRouter();
  const [tudo, setTudo] = useState(false);
  const [mesesAbertos, setMesesAbertos] = useState<ReadonlySet<string>>(new Set());
  const todos = diarioPorMes(obras);
  const meses = tudo ? todos : todos.slice(0, MESES_DE_INICIO);
  const escondidos = todos.length - meses.length;

  return (
    <CartaoDoPerfil alca="Diário" titulo={tituloDoDiario(todos.flatMap((m) => m.eventos))}>
      {todos.length === 0 ? (
        <VazioDoPerfil>
          O diário se escreve sozinho: cada obra que você começa, termina ou retoma vira uma linha
          aqui.
        </VazioDoPerfil>
      ) : (
        <View style={{ gap: 18 }}>
          {meses.map((m) => {
            const aberto = mesesAbertos.has(m.mes);
            const eventos = aberto ? m.eventos : m.eventos.slice(0, LINHAS_POR_MES);
            const resto = m.eventos.length - eventos.length;
            return (
              <View key={m.mes} style={{ gap: espaco.apertado }}>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: espaco.apertado,
                    borderBottomWidth: borda.padrao,
                    borderBottomColor: cor.linha,
                    paddingBottom: 5,
                  }}
                >
                  <Text
                    accessibilityRole="header"
                    style={{
                      fontFamily: familias.corpoBold,
                      fontSize: 13,
                      letterSpacing: 0.8,
                      color: cor.ink,
                    }}
                  >
                    {m.label}
                  </Text>
                  <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
                    {resumoDoMes(m.eventos)}
                  </Text>
                </View>
                {/* As linhas encostam umas nas outras: cada uma já tem os 44 de
                  toque, e o vão a mais transformava a linha do tempo numa lista solta. */}
                <View>
                  {eventos.map((ev) => {
                    const dia = `${ev.exato ? "" : "~"}${diaEMes(ev.quando)}`;
                    const frase = fraseDoEvento(ev);
                    return (
                      <Pressable
                        key={`${ev.obra.id}-${ev.tipo}-${ev.n}`}
                        onPress={() => router.push(`/obra/${ev.obra.id}`)}
                        accessibilityRole="button"
                        accessibilityLabel={`${dia}${ev.exato ? "" : ", data aproximada"}: ${frase} ${ev.obra.name}`}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 9,
                          minHeight: 44,
                        }}
                      >
                        <Text
                          style={{
                            width: 52,
                            textAlign: "right",
                            fontFamily: familias.corpo,
                            fontSize: 13,
                            color: cor.muted,
                          }}
                        >
                          {dia}
                        </Text>
                        <Text
                          testID={`evento-${ev.tipo}`}
                          style={{
                            flex: 1,
                            fontSize: 13,
                            lineHeight: 18,
                            color: cor.ink,
                            borderLeftWidth: 3,
                            borderLeftColor:
                              ev.tipo === "terminou"
                                ? cor.red
                                : ev.tipo === "recomecou"
                                  ? cor.gold
                                  : cor.linha,
                            paddingLeft: 10,
                          }}
                        >
                          <Text style={{ color: cor.muted }}>{frase} </Text>
                          <Text style={{ fontFamily: familias.corpoBold }}>{ev.obra.name}</Text>
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {resto > 0 ? (
                  <BotaoVerMais
                    rotulo={`Mais ${resto} em ${m.label.toLowerCase()}`}
                    aoTocar={() => setMesesAbertos((a) => new Set(a).add(m.mes))}
                  />
                ) : null}
              </View>
            );
          })}
          {escondidos > 0 ? (
            <Pressable
              onPress={() => setTudo(true)}
              accessibilityRole="button"
              style={{
                minHeight: 44,
                justifyContent: "center",
                alignItems: "center",
                borderWidth: borda.padrao,
                borderStyle: "dashed",
                borderColor: cor.ink,
                borderRadius: raio.medio,
              }}
            >
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.ink }}>
                {`Ver os outros ${escondidos} ${escondidos === 1 ? "mês" : "meses"}`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </CartaoDoPerfil>
  );
}

// ---------- as favoritas ----------
// O `FavoritosCard`: a grade de capas com o nome embaixo. A alça mora do
// outro lado, como na web.
export function CartaoDasFavoritas({ obras }: { obras: readonly Obra[] }) {
  const { cor } = useTema();
  const router = useRouter();
  const [todas, setTodas] = useState(false);
  const favoritas = obras.filter((o) => o.favorite);
  const aMostra = todas ? favoritas : favoritas.slice(0, FAVORITAS_DE_INICIO);

  return (
    <CartaoDoPerfil alca="Favoritos" titulo="Obras favoritas">
      {favoritas.length === 0 ? (
        <VazioDoPerfil>
          Toque na ★ de qualquer obra da sua estante para ela aparecer aqui.
        </VazioDoPerfil>
      ) : (
        <View style={{ gap: espaco.padrao }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }}>
            {aMostra.map((o) => (
              <Pressable
                key={o.id}
                onPress={() => router.push(`/obra/${o.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`Abrir ${o.name}`}
                style={{ width: "33.333%", alignItems: "center", gap: 6, paddingHorizontal: 4 }}
              >
                <Capa url={o.coverUrl} nome={o.name} largura={72} altura={100} />
                <Text
                  numberOfLines={2}
                  style={{
                    fontFamily: familias.corpoBold,
                    fontSize: 13,
                    lineHeight: 16,
                    textAlign: "center",
                    color: cor.ink,
                  }}
                >
                  {o.name}
                </Text>
              </Pressable>
            ))}
          </View>
          {favoritas.length > FAVORITAS_DE_INICIO ? (
            <BotaoVerMais
              rotulo={todas ? "Mostrar menos" : `Ver todas (${favoritas.length})`}
              aoTocar={() => setTodas((t) => !t)}
            />
          ) : null}
        </View>
      )}
    </CartaoDoPerfil>
  );
}

// Duas fileiras de capas: o resto abre ali mesmo.
const FAVORITAS_DE_INICIO = 6;

// O "ver mais" dos blocos: uma linha discreta, e não um segundo botão
// cheio competindo com o do pé do cartão.
export function BotaoVerMais({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={({ pressed }) => ({
        minHeight: 44,
        justifyContent: "center",
        alignSelf: "flex-start",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: 13,
          color: cor.red,
          textDecorationLine: "underline",
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}
