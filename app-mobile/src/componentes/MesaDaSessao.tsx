import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Pressable,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";

import { Capa } from "@/componentes/Capa";
import { Carimbo, DESLOCAMENTO_DO_CARIMBO } from "@/componentes/Carimbo";
import { Cartao } from "@/componentes/Cartao";
import { Botao } from "@/componentes/Cronometro";
import { BotaoReler } from "@/componentes/FimDaLeitura";
import { IconeEngrenagem } from "@/componentes/Icones";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import {
  borda,
  espaco,
  familias,
  raio,
  status as tokensDeStatus,
  tipografia,
} from "@/design/tokens";
import { hostDe, urlDoLink } from "@/nucleo/edicao";
import { capTravado } from "@/nucleo/releitura";
import {
  metasDaSessao,
  progressoDaMeta,
  resumoDaSessao,
  saltoDaSessao,
} from "@/nucleo/ritmoDaSessao";
import type { EstadoDaSessao } from "@/nucleo/sessaoLeitura";
import { fmtChap, tipoDe, type Tipo } from "@/nucleo/tipos";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- a mesa da sessão: o topo e a obra (ADR 0085) ----------
// O que a aba Ler mostra no alto de uma sessão. Era um título solto
// ("Lendo"), o nome da obra em corpo de texto, −1 e +1 iguais e um botão
// "Trocar a obra" da largura da tela. Agora é o que a web mostra no Modo
// Foco: a linha do estado com o relógio, e a obra como o cartão da Estante
// — a faixa do status, a capa, o nome em Anton —, com o capítulo no meio,
// o +1 carimbado e o que se faz durante a leitura logo abaixo.

const COR_DO_ESTADO = { lendo: "red", pausado: "purple", intervalo: "blue" } as const;

// O verbo vem do tipo da obra ("Lendo", "Vendo"), como o selo da web.
export const rotuloDoEstado = (estado: EstadoDaSessao, verbo = "Lendo"): string =>
  ({ lendo: verbo, pausado: "Pausado", intervalo: "Intervalo" })[estado];

// "capítulos", "episódios", "páginas", "minutos": as unidades longas fazem
// o plural com um "s".
const plural = (tipo: Tipo, n: number) =>
  `${tipo.unidadeLonga.toLowerCase()}${Math.abs(n) === 1 ? "" : "s"}`;

// ---------- a linha do topo ----------
// O selo do estado e o relógio da sessão à esquerda, a engrenagem à
// direita. O relógio corre só lendo: pausada ou no intervalo, ele para e
// apaga — o mesmo número que a web mostra no selo ("LENDO · 14:28").
export function CabecalhoDaSessao({
  estado,
  verbo,
  relogio,
  aoAbrirPreferencias,
}: {
  estado: EstadoDaSessao;
  verbo?: string;
  relogio: string;
  aoAbrirPreferencias: () => void;
}) {
  const { cor } = useTema();
  const rotulo = rotuloDoEstado(estado, verbo);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: espaco.apertado,
        }}
      >
        <View
          testID="selo-do-estado"
          style={{
            minHeight: 28,
            justifyContent: "center",
            paddingHorizontal: espaco.apertado,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.pequeno,
            backgroundColor: cor[COR_DO_ESTADO[estado]],
          }}
        >
          {/* A bolinha é desenho: o leitor de tela ouve só a palavra. */}
          <Text
            accessibilityRole="header"
            accessibilityLabel={rotulo}
            style={{
              fontFamily: familias.corpoExtrabold,
              fontSize: 12,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: cor.sobreStatus,
            }}
          >
            {`● ${rotulo}`}
          </Text>
        </View>
        <Text
          accessibilityRole="timer"
          accessibilityLabel={`Tempo de sessão: ${relogio}`}
          style={{
            fontFamily: familias.contador,
            fontSize: 22,
            lineHeight: 28,
            color: estado === "lendo" ? cor.ink : cor.muted,
            fontVariant: ["tabular-nums"],
          }}
        >
          {relogio}
        </Text>
      </View>
      <Pressable
        onPress={aoAbrirPreferencias}
        accessibilityRole="button"
        accessibilityLabel="Preferências da sessão"
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.medio,
          backgroundColor: pressed ? cor.surface2 : cor.surface,
        })}
      >
        <IconeEngrenagem tamanho={22} cor={cor.ink} />
      </Pressable>
    </View>
  );
}

// ---------- os botões pequenos da mesa ----------
// 38 de altura e 5 de folga em cima e embaixo: o toque tem 48, como os
// chips da Descobrir (ADR 0082), sem o botão parecer um tijolo.
function Chip({
  rotulo,
  rotuloAcessivel,
  dica,
  papel = "button",
  aceso = false,
  expandido,
  aoTocar,
}: {
  rotulo: string;
  rotuloAcessivel?: string;
  dica?: string;
  papel?: "button" | "link";
  aceso?: boolean;
  expandido?: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole={papel}
      accessibilityLabel={rotuloAcessivel ?? rotulo}
      accessibilityHint={dica}
      accessibilityState={expandido === undefined ? undefined : { expanded: expandido }}
      hitSlop={{ top: 5, bottom: 5 }}
      style={({ pressed }) => ({
        minHeight: 38,
        justifyContent: "center",
        paddingHorizontal: espaco.padrao,
        borderWidth: borda.padrao,
        borderColor: aceso ? cor.red : cor.ink,
        borderRadius: raio.medio,
        backgroundColor: aceso ? tom(cor.red, 0.1) : pressed ? cor.surface2 : cor.surface,
      })}
    >
      <Text
        numberOfLines={1}
        style={{ fontFamily: familias.corpoBold, fontSize: 13.5, color: cor.ink }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

// ---------- o número que se toca para digitar ----------
// Quem leu cinco capítulos num site e voltou não quer tocar no + cinco
// vezes: toca no número e digita onde parou. Confirmar no teclado, ou sair
// do campo, grava; o mesmo número, vazio ou negativo, não muda nada.
//
// O campo fecha UMA vez: o "concluído" do teclado fecha o campo, e o campo
// que some ainda dispara o `blur` — sem a guarda, o mesmo número iria duas
// vezes. A guarda é uma referência, e não estado, porque o `blur` chega
// antes do próximo desenho.
function NumeroDoCapitulo({
  obra,
  tipo,
  aoDefinir,
}: {
  obra: Obra;
  tipo: Tipo;
  aoDefinir: (capitulo: number) => void;
}) {
  const { cor } = useTema();
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState("");
  const fechado = useRef(true);
  const atual = Number(obra.chapter) || 0;
  const estilo = {
    fontFamily: familias.marca,
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: 0.5,
    color: cor.ink,
    textAlign: "center" as const,
    minWidth: 56,
    borderBottomWidth: 3,
    borderBottomColor: cor.red,
  };

  const fechar = () => {
    if (fechado.current) return;
    fechado.current = true;
    setEditando(false);
    const n = Number(valor.trim().replace(",", "."));
    if (valor.trim() === "" || !Number.isFinite(n) || n < 0 || n === atual) return;
    aoDefinir(n);
  };

  if (editando) {
    return (
      <TextInput
        value={valor}
        onChangeText={setValor}
        keyboardType="decimal-pad"
        accessibilityLabel={`${tipo.unidadeLonga} em que você está`}
        // O campo só nasce porque a pessoa tocou no número para digitar.
        autoFocus
        selectTextOnFocus
        maxLength={7}
        returnKeyType="done"
        onSubmitEditing={fechar}
        onBlur={fechar}
        style={{ ...estilo, minWidth: 96, paddingVertical: 0, backgroundColor: cor.paper }}
      />
    );
  }
  return (
    <Pressable
      onPress={() => {
        fechado.current = false;
        setValor(String(atual));
        setEditando(true);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${tipo.unidade} ${fmtChap(atual)}`}
      accessibilityHint="Toque para digitar onde você parou"
      hitSlop={{ top: 4, bottom: 4 }}
      style={{ minHeight: 48, justifyContent: "center" }}
    >
      <Text maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO} style={estilo}>
        {fmtChap(atual)}
      </Text>
    </Pressable>
  );
}

// ---------- a meta rápida da sessão ----------
// "+5 nesta sessão": um alvo pequeno, só desta sessão e só deste aparelho
// (ele mora na sessão gravada, e não no banco). Sem meta, três pílulas na
// escala da unidade; com meta, a conta "2 / 5 cap.", a barra fina e o ×
// que a tira. Bater a meta é um marco: o toque médio do aparelho, o selo
// e o aviso para quem lê pela tela — só quando ela é batida AQUI, por um
// capítulo marcado, e não ao reabrir uma sessão que já a tinha batido.
//
// A soma da sessão chega depois do primeiro desenho (ela é lida das
// leituras): até ela chegar (`pronta`), o zero da tela não é um ponto de
// partida, e a primeira soma que chega também não é um marco — é onde a
// sessão já estava.
function MetaDaSessao({
  obra,
  tipo,
  feito,
  pronta,
  meta,
  aoDefinir,
}: {
  obra: Obra;
  tipo: Tipo;
  feito: number;
  pronta: boolean;
  meta: number | null;
  aoDefinir: (meta: number | null) => void;
}) {
  const { cor } = useTema();
  const progresso = progressoDaMeta(feito, meta);
  const batida = progresso?.batida ?? false;
  const anterior = useRef<{ batida: boolean; feito: number } | null>(null);

  useEffect(() => {
    if (!pronta) return;
    const antes = anterior.current;
    anterior.current = { batida, feito };
    if (!antes || !batida || antes.batida || feito <= antes.feito) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    AccessibilityInfo.announceForAccessibility("Meta da sessão batida");
  }, [pronta, batida, feito]);

  return (
    <View style={{ gap: espaco.respiro }}>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: espaco.apertado,
          minHeight: 38,
        }}
      >
        <Text
          style={{
            fontFamily: familias.corpoExtrabold,
            fontSize: tipografia.rotulo.tamanho,
            letterSpacing: tipografia.rotulo.espacamento,
            textTransform: "uppercase",
            color: cor.muted,
          }}
        >
          Meta da sessão
        </Text>
        {progresso ? (
          <>
            <Text
              style={{
                fontFamily: familias.contador,
                fontSize: 14,
                color: batida ? cor.green : cor.ink,
                fontVariant: ["tabular-nums"],
              }}
            >
              {`${fmtChap(progresso.feito)} / ${fmtChap(progresso.meta)} ${tipo.unidade}`}
            </Text>
            <View
              testID="barra-da-meta"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                flexGrow: 1,
                flexBasis: 48,
                height: 6,
                borderRadius: raio.pequeno,
                backgroundColor: cor.surface2,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${Math.round(progresso.fracao * 100)}%`,
                  height: "100%",
                  backgroundColor: batida ? cor.green : cor.red,
                }}
              />
            </View>
            <Pressable
              onPress={() => aoDefinir(null)}
              accessibilityRole="button"
              accessibilityLabel="Tirar a meta da sessão"
              hitSlop={8}
              style={({ pressed }) => ({
                width: 32,
                height: 32,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: raio.medio,
                backgroundColor: pressed ? cor.surface2 : "transparent",
              })}
            >
              <Text
                maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
                style={{ fontFamily: familias.corpoBold, fontSize: 18, color: cor.muted }}
              >
                ×
              </Text>
            </Pressable>
          </>
        ) : (
          <View style={{ flexDirection: "row", gap: 6 }}>
            {metasDaSessao(obra.tipo).map((n) => (
              <Pressable
                key={n}
                onPress={() => aoDefinir(n)}
                accessibilityRole="button"
                accessibilityLabel={`Meta de ${n} ${plural(tipo, n)} nesta sessão`}
                hitSlop={{ top: 5, bottom: 5 }}
                style={({ pressed }) => ({
                  minHeight: 38,
                  minWidth: 48,
                  justifyContent: "center",
                  alignItems: "center",
                  paddingHorizontal: espaco.apertado,
                  borderWidth: borda.fina,
                  borderColor: cor.contorno,
                  borderRadius: raio.redondo,
                  backgroundColor: pressed ? cor.surface2 : cor.surface,
                })}
              >
                <Text style={{ fontFamily: familias.corpoBold, fontSize: 13.5, color: cor.ink }}>
                  {`+${n}`}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {batida ? (
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 13.5, color: cor.green }}>
          Meta da sessão batida ✓
        </Text>
      ) : null}
    </View>
  );
}

// ---------- a anotação, sem sair da sessão ----------
// "Onde parei", uma teoria, uma citação: é a MESMA anotação privada do
// detalhe da obra, aberta aqui num campo que recolhe. A marca de pública
// segue a regra do detalhe: editar uma anotação pública a mantém pública,
// e apagá-la apaga a marca junto — por isso o aviso aparece aqui quando
// ela é pública.
function Anotacao({
  obra,
  aoSalvar,
  aoFechar,
}: {
  obra: Obra;
  aoSalvar: (texto: string) => Promise<boolean>;
  aoFechar: () => void;
}) {
  const { cor } = useTema();
  const [texto, setTexto] = useState(obra.nota ?? "");
  const [salvando, setSalvando] = useState(false);
  const mudou = texto.trim() !== (obra.nota ?? "").trim();

  const salvar = async () => {
    setSalvando(true);
    const ok = await aoSalvar(texto);
    setSalvando(false);
    if (ok) aoFechar();
  };

  return (
    <View style={{ gap: espaco.apertado }}>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        multiline
        // O campo só existe porque a pessoa tocou em "Anotar".
        autoFocus
        accessibilityLabel={`Anotação de ${obra.name}`}
        placeholder="Onde parei, uma teoria, uma citação…"
        placeholderTextColor={cor.muted}
        style={{
          minHeight: 88,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.medio,
          backgroundColor: cor.paper,
          paddingHorizontal: espaco.padrao,
          paddingVertical: espaco.apertado,
          textAlignVertical: "top",
          fontFamily: familias.corpo,
          fontSize: tipografia.corpo.tamanho,
          color: cor.ink,
        }}
      />
      {obra.notaPublica && texto.trim() !== "" ? (
        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          Esta anotação é pública: ela aparece no seu perfil.
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: espaco.apertado }}>
        <View style={{ flex: 1 }}>
          <Botao rotulo="Fechar" aoTocar={aoFechar} />
        </View>
        <View style={{ flex: 1 }}>
          <Botao
            rotulo="Salvar anotação"
            principal
            desligado={!mudou || salvando}
            aoTocar={() => void salvar()}
          />
        </View>
      </View>
    </View>
  );
}

// ---------- o cartão da obra na sessão ----------
// O cartão da Estante (ADR 0073) em versão de mesa: a faixa do status, a
// capa de 52, o nome em Anton e caixa alta, "Mangá/Manhwa · 29 de 340" e o
// "Trocar" pequeno no canto. Embaixo, a barra fina da obra, o capítulo e o
// rodapé: o ritmo vivo, a meta da sessão e os atalhos.
//
// O +1 é o único carimbo vermelho da tela (ADR 0064): é o botão que se
// aperta a sessão inteira. Na Estante ele é neutro porque há um por
// cartão (ADR 0058); aqui há um só, e ele é a ação da tela.
export function CartaoDaLeitura({
  obra,
  nestaSessao,
  somaPronta,
  minutos,
  meta,
  aoAvancar,
  aoDefinirCapitulo,
  aoReler,
  aoTrocar,
  aoDefinirMeta,
  aoAbrirLink,
  aoSalvarNota,
}: {
  obra: Obra;
  // o que a sessão já somou desta obra (as leituras desde que ela começou)
  nestaSessao: number;
  // a soma acima já foi lida desta sessão e desta obra (antes, ela é zero)
  somaPronta: boolean;
  // o relógio da sessão, em minutos: só o tempo lendo
  minutos: number;
  meta: number | null;
  aoAvancar: (quanto: number) => void;
  aoDefinirCapitulo: (capitulo: number) => void;
  aoReler: () => void;
  aoTrocar: () => void;
  aoDefinirMeta: (meta: number | null) => void;
  aoAbrirLink: (url: string) => void;
  aoSalvarNota: (texto: string) => Promise<boolean>;
}) {
  const { cor } = useTema();
  const { width } = useWindowDimensions();
  const estreito = width < 360;
  const [anotando, setAnotando] = useState(false);
  const tipo = tipoDe(obra);
  const travado = capTravado(obra);
  const salto = saltoDaSessao(obra.tipo);
  const parte = obra.lastChapter ? Math.max(0, Math.min(1, obra.chapter / obra.lastChapter)) : null;
  // ---------- o ritmo, vivo ----------
  // A mesma frase da web: "+4 cap. · 24 min · ≈ 6 min por capítulo —
  // nesse ritmo, o fim fica a ~28 h". A partida é o capítulo de agora
  // menos o que a sessão somou.
  const ritmo = resumoDaSessao(
    minutos,
    obra.chapter - nestaSessao,
    obra.chapter,
    obra.lastChapter,
    tipo.unidade,
    tipo.unidadeLonga
  );
  const url = urlDoLink(obra.link);

  return (
    <Cartao arredondamento={raio.grande}>
      <View style={{ flexDirection: "row" }}>
        {/* O `.card::before` do site: 8 de cor, com a tinta separando a
            faixa do cartão. É desenho; o status já está na linha de baixo
            do nome para quem lê pela tela. */}
        <View
          testID="faixa-do-status"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 8,
            backgroundColor: cor[tokensDeStatus[obra.status].cor],
            borderRightWidth: borda.padrao,
            borderRightColor: cor.ink,
          }}
        />
        <View
          style={{
            flex: 1,
            padding: estreito ? espaco.apertado : espaco.padrao,
            gap: espaco.padrao,
          }}
        >
          <View style={{ flexDirection: "row", gap: espaco.padrao }}>
            <Capa url={obra.coverUrl} nome={obra.name} largura={52} altura={76} />
            <View style={{ flex: 1, gap: espaco.respiro }}>
              <Text
                numberOfLines={2}
                style={{
                  fontFamily: familias.marca,
                  fontSize: 20,
                  lineHeight: 24,
                  letterSpacing: 0.5,
                  textTransform: "uppercase",
                  color: cor.ink,
                }}
              >
                {obra.name}
              </Text>
              <Text
                numberOfLines={1}
                style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}
              >
                {`${tipo.label} · ${fmtChap(obra.chapter)}${
                  obra.lastChapter ? ` de ${fmtChap(obra.lastChapter)}` : ""
                }`}
              </Text>
            </View>
            <View style={{ alignSelf: "flex-start" }}>
              <Chip rotulo="Trocar" rotuloAcessivel="Trocar a obra" aoTocar={aoTrocar} />
            </View>
          </View>

          {/* A barra fina da obra: quanto do total já foi. Desenho — a
              linha de cima já diz "29 de 340" em palavras. */}
          {parte !== null ? (
            <View
              testID="barra-da-obra"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                height: 6,
                borderRadius: raio.pequeno,
                backgroundColor: cor.surface2,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${Math.round(parte * 1000) / 10}%`,
                  height: "100%",
                  backgroundColor: parte >= 1 ? cor.green : cor.red,
                }}
              />
            </View>
          ) : null}

          {travado ? (
            // Finalizada não mexe no capítulo: no lugar do +1, o Reler.
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: espaco.folgado,
              }}
            >
              <Text
                accessibilityLabel={`${tipo.unidade} ${fmtChap(obra.chapter)}`}
                style={{
                  fontFamily: familias.marca,
                  fontSize: 36,
                  lineHeight: 44,
                  letterSpacing: 0.5,
                  color: cor.ink,
                }}
              >
                {fmtChap(obra.chapter)}
              </Text>
              <BotaoReler obra={obra} aoReler={aoReler} />
            </View>
          ) : (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "center",
                columnGap: estreito ? espaco.apertado : espaco.padrao,
                rowGap: espaco.apertado,
              }}
            >
              <Pressable
                onPress={() => aoAvancar(-1)}
                accessibilityRole="button"
                accessibilityLabel="−1"
                accessibilityHint={`Volta 1 ${tipo.unidade}`}
                style={({ pressed }) => ({
                  width: 48,
                  height: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: borda.padrao,
                  borderColor: cor.ink,
                  borderRadius: raio.medio,
                  backgroundColor: pressed ? cor.surface2 : cor.surface,
                })}
              >
                <Text
                  maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
                  style={{ fontFamily: familias.corpoExtrabold, fontSize: 16, color: cor.ink }}
                >
                  −1
                </Text>
              </Pressable>
              <NumeroDoCapitulo
                key={`${obra.id}:${obra.chapter}`}
                obra={obra}
                tipo={tipo}
                aoDefinir={aoDefinirCapitulo}
              />
              <Pressable
                onPress={() => aoAvancar(1)}
                accessibilityRole="button"
                accessibilityLabel="+1"
                accessibilityHint={`Avança 1 ${tipo.unidade}`}
                style={{ minWidth: 64, minHeight: 48 + DESLOCAMENTO_DO_CARIMBO }}
              >
                {({ pressed }) => (
                  <Carimbo
                    arredondamento={raio.medio}
                    fundo={cor.red}
                    pressionado={pressed}
                    style={{ flexGrow: 1, minHeight: 48 }}
                  >
                    <Text
                      maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
                      style={{
                        fontFamily: familias.corpoExtrabold,
                        fontSize: 18,
                        color: cor.sobreRed,
                        paddingHorizontal: espaco.padrao,
                      }}
                    >
                      +1
                    </Text>
                  </Carimbo>
                )}
              </Pressable>
              {/* O salto: quem leu cinco capítulos fora daqui toca UMA vez.
                  Livro (páginas) e filme (minutos) andam de 10. */}
              <Pressable
                onPress={() => aoAvancar(salto)}
                accessibilityRole="button"
                accessibilityLabel={`Avançar ${salto} ${plural(tipo, salto)}`}
                hitSlop={{ top: 5, bottom: 5 }}
                style={({ pressed }) => ({
                  minHeight: 38,
                  minWidth: 48,
                  justifyContent: "center",
                  alignItems: "center",
                  paddingHorizontal: espaco.padrao,
                  borderWidth: borda.padrao,
                  borderColor: cor.ink,
                  borderRadius: raio.redondo,
                  backgroundColor: pressed ? cor.surface2 : cor.surface,
                })}
              >
                <Text
                  maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
                  style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.ink }}
                >
                  {`+${salto}`}
                </Text>
              </Pressable>
            </View>
          )}

          <View style={{ height: borda.fina, backgroundColor: cor.linha }} />

          {/* ---------- o rodapé: o ritmo, a meta e os atalhos ----------
              O ritmo só aparecia na pergunta de encerrar, quando já não
              mudava nada; aqui ele muda a cada capítulo marcado. */}
          <Text
            style={{
              fontSize: tipografia.meta.tamanho,
              lineHeight: tipografia.meta.entrelinha,
              color: ritmo ? cor.ink : cor.muted,
              fontFamily: ritmo ? familias.corpoSemibold : familias.corpo,
            }}
          >
            {ritmo ?? "Nada registrado nesta sessão ainda — o ritmo aparece aqui."}
          </Text>

          {travado ? null : (
            // Uma por obra: a meta é da sessão, mas o "já bati" que ela
            // lembra é da obra que estava no cartão.
            <MetaDaSessao
              key={obra.id}
              obra={obra}
              tipo={tipo}
              feito={Math.max(0, nestaSessao)}
              pronta={somaPronta}
              meta={meta}
              aoDefinir={aoDefinirMeta}
            />
          )}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
            {url ? (
              <Chip
                papel="link"
                rotulo={`Abrir em ${hostDe(url)} ↗`}
                rotuloAcessivel={`Abrir em ${hostDe(url)}`}
                dica="Abre fora do app; a sessão continua aqui"
                aoTocar={() => aoAbrirLink(url)}
              />
            ) : null}
            <Chip
              rotulo="Anotar"
              dica="Abre a anotação desta obra aqui mesmo"
              aceso={anotando}
              expandido={anotando}
              aoTocar={() => setAnotando((aberto) => !aberto)}
            />
          </View>
          {anotando ? (
            <Anotacao
              key={obra.id}
              obra={obra}
              aoSalvar={aoSalvarNota}
              aoFechar={() => setAnotando(false)}
            />
          ) : null}
        </View>
      </View>
    </Cartao>
  );
}
