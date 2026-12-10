import { Stack, useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { Conquistas } from "@/componentes/Conquistas";
import { Esqueleto } from "@/componentes/Esqueleto";
import { Chip } from "@/componentes/FiltrosDaEstante";
import { GraficoDeBarras, MapaDeCalor } from "@/componentes/Graficos";
import { Cartao } from "@/componentes/Cartao";
import { paramsParaEstante, tagsDoGenero } from "@/nucleo/irParaEstante";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { local } from "@/dados/local";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { MINIMO_ANOS, fraseDoAno, porAno, semDataDeFim } from "@/nucleo/anos";
import { estadoDasConquistas } from "@/nucleo/conquistas";
import { diaLocal } from "@/nucleo/datas";
import {
  MINIMO_NOTAS,
  MINIMO_POR_GENERO,
  faltamParaDesvio,
  fraseDeNotas,
  generosMaisLidos,
  generosMelhorAvaliados,
  histogramaDeNotas,
  mediaEDesvio,
  semGenero,
} from "@/nucleo/estatisticas";
import { totalLido } from "@/nucleo/pastas";
import {
  MINIMO_DURACOES,
  duracaoDaEstante,
  faltamParaMediana,
  fraseDeTempo,
  maratonas,
} from "@/nucleo/ritmo";
import { mapaDeCalor, porMesDeLeitura, type Leitura } from "@/nucleo/streak";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import { diaMes, useConquistasDaConta } from "@/recursos/conquistas/useConquistasDaConta";
import type { Obra } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

// ---------- as Estatísticas (Passo 12a, ADR 0037) ----------
// O `StatsModal` da web como tela, só de leitura: os números do topo, o
// progresso das últimas oito semanas, os seis meses (mapa ou colunas), como
// a pessoa dá nota, os gêneros, o ritmo e o ano a ano. Tudo sai do que já
// está no aparelho — a estante inteira e os últimos 182 dias de leituras —,
// então abre sem rede e conta também o que ainda não subiu.
//
// As regras são as da web, por vetor (`nucleo/estatisticas`, `ritmo`,
// `anos`, `streak`). As arquivadas ficam de fora, como no `useObrasAtivas`.
// As conquistas chegaram no 12b (ADR 0038), no fim da tela, como na web; a
// comparação com a média dos amigos ficou para o social (Passo 11).

// A vista dos seis meses é do APARELHO, como na web (`streak:vista` no
// localStorage): quem prefere colunas prefere colunas sempre.
const CHAVE_DA_VISTA = "streak:vista";
type Vista = "mapa" | "colunas";

const emDias = (n: number) => (n === 0 ? "no mesmo dia" : n === 1 ? "em 1 dia" : `em ${n} dias`);

export default function Estatisticas() {
  const { cor } = useTema();
  const userId = useUserId();
  // A estante, as leituras e as conquistas (com as contagens do servidor)
  // vêm do mesmo lugar que o Perfil usa (Passo 12c, ADR 0039).
  const { obras, leituras, agora, erro, semanas, stats, servidorRespondeu, atualizadas } =
    useConquistasDaConta(userId);
  const [vista, setVista] = useState<Vista>("mapa");

  useEffect(() => {
    let viva = true;
    void local
      .ler(CHAVE_DA_VISTA)
      .then((v) => {
        if (viva && v === "colunas") setVista("colunas");
      })
      .catch((e: unknown) => registrar.aviso("não deu para ler a vista dos seis meses", e));
    return () => {
      viva = false;
    };
  }, []);

  const trocarVista = (v: Vista) => {
    setVista(v);
    void local
      .gravar(CHAVE_DA_VISTA, v)
      .catch((e: unknown) => registrar.aviso("não deu para guardar a vista dos seis meses", e));
  };

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };
  const forte = { fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 };

  if (erro) {
    return (
      <Tela titulo="Estatísticas">
        <Stack.Screen options={{ title: "Estatísticas" }} />
        <Text accessibilityRole="alert" style={{ ...forte, color: cor.red }}>
          Não foi possível ler a sua estante neste aparelho. Feche e abra a tela de novo.
        </Text>
      </Tela>
    );
  }

  if (!obras || !stats) {
    return (
      <Tela titulo="Estatísticas">
        <Stack.Screen options={{ title: "Estatísticas" }} />
        <View accessible accessibilityLabel="Carregando" style={{ gap: espaco.padrao }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ flexBasis: "47%", flexGrow: 1 }}>
                <Esqueleto altura={78} />
              </View>
            ))}
          </View>
          <Esqueleto largura="55%" altura={22} arredondamento={raio.pequeno} />
          <Esqueleto altura={148} />
          <Esqueleto largura="40%" altura={22} arredondamento={raio.pequeno} />
          <Esqueleto altura={120} />
        </View>
      </Tela>
    );
  }

  const notas = mediaEDesvio(obras);
  const lido = totalLido(obras);

  return (
    <Tela titulo="Estatísticas" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Estatísticas" }} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
        <Quadro numero={String(obras.length)} rotulo="Obras" />
        <Quadro numero={lido || "0"} rotulo="Lidos" />
        <Quadro
          numero={String(obras.filter((o) => o.status === "finalizado").length)}
          rotulo="Finalizadas"
        />
        <Quadro numero={notas.media === null ? "—" : String(notas.media)} rotulo="Nota média" />
      </View>

      {/* A tabela `leituras` não tem tipo: o gráfico soma capítulo,
          episódio, página e minuto, como na web. O título não diz
          "capítulos" porque não são só capítulos. */}
      <TituloDeSecao>Progresso por semana</TituloDeSecao>
      <GraficoDeBarras
        titulo="Progresso por semana"
        formatar={fmtChap}
        barras={semanas.inicios.map((inicio, i) => ({
          chave: inicio,
          rotulo: diaMes(inicio),
          valor: semanas.valores[i] ?? 0,
          destaque: i === semanas.inicios.length - 1,
        }))}
      />

      {leituras.length > 0 ? (
        <>
          <TituloDeSecao>Últimos 6 meses</TituloDeSecao>
          {/* O "Mapa | Colunas" é o `.chart-vista` do site, que acende no
              vermelho de destaque — o único chip escolhido que fica
              vermelho fora do status (ADR 0075). */}
          <View style={{ flexDirection: "row", gap: espaco.apertado }}>
            <Chip
              rotulo="Mapa"
              rotuloAcessivel="Mapa: um quadrado por dia, mostra constância"
              ativo={vista === "mapa"}
              corAtiva={cor.red}
              tintaAtiva={cor.sobreRed}
              aoTocar={() => trocarVista("mapa")}
            />
            <Chip
              rotulo="Colunas"
              rotuloAcessivel="Colunas: um mês por coluna, mostra volume"
              ativo={vista === "colunas"}
              corAtiva={cor.red}
              tintaAtiva={cor.sobreRed}
              aoTocar={() => trocarVista("colunas")}
            />
          </View>
          {vista === "colunas" ? (
            <SeisMeses leituras={leituras} agora={agora} />
          ) : (
            <MapaDeCalor dias={mapaDeCalor(leituras, 182, diaLocal(agora))} />
          )}
        </>
      ) : null}

      <Notas obras={obras} fraco={fraco} forte={forte} />
      <Generos obras={obras} fraco={fraco} />
      <Ritmo obras={obras} fraco={fraco} forte={forte} />
      <Anos obras={obras} agora={agora} fraco={fraco} forte={forte} />
      <Conquistas
        estados={estadoDasConquistas(stats, { servidorRespondeu })}
        atualizadas={atualizadas}
      />
    </Tela>
  );
}

type Estilo = { fontSize: number; color: string; lineHeight: number };

// ---------- um número por linha, e os quadros da mesma altura (Passo 16c, ADR 0058) ----------
// "1256 cap. · 409 ep. · 127 min" na letra de 26 quebrava no meio de um
// número, e o quadro ao lado ficava mais baixo, com a sombra torta. Cada
// unidade vai numa linha; e o quadro estica até a altura do vizinho.
function Quadro({ numero, rotulo }: { numero: string; rotulo: string }) {
  const { cor } = useTema();
  const partes = numero.split(" · ");
  const varias = partes.length > 1;
  return (
    <View style={{ flexBasis: "47%", flexGrow: 1 }}>
      <Cartao discreto style={{ flexGrow: 1 }}>
        <View
          accessible
          accessibilityLabel={`${rotulo}: ${numero}`}
          style={{ flexGrow: 1, padding: espaco.padrao, gap: 2 }}
        >
          {partes.map((parte) => (
            <Text
              key={parte}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                fontFamily: familias.corpoExtrabold,
                fontSize: varias ? 21 : 26,
                lineHeight: varias ? 25 : 31,
                color: cor.ink,
              }}
            >
              {parte}
            </Text>
          ))}
          <Text
            style={{
              fontFamily: familias.corpoBold,
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
            }}
          >
            {rotulo}
          </Text>
        </View>
      </Cartao>
    </View>
  );
}

function SeisMeses({ leituras, agora }: { leituras: readonly Leitura[]; agora: Date }) {
  const meses = porMesDeLeitura(leituras, 6, diaLocal(agora));
  // O ano só entra quando a janela atravessa o Ano-Novo: "dez" e "jan" lado
  // a lado ficam ambíguos.
  const ultimo = meses[meses.length - 1];
  const virouAno = meses.some((m) => m.ano !== ultimo?.ano);
  return (
    <GraficoDeBarras
      titulo="Leituras por mês"
      formatar={fmtChap}
      piso={2}
      barras={meses.map((m) => ({
        chave: m.mes,
        rotulo: virouAno ? `${m.label}/${String(m.ano).slice(2)}` : m.label,
        valor: m.total,
        destaque: m.atual,
      }))}
    />
  );
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <>
      <TituloDeSecao>{titulo}</TituloDeSecao>
      {children}
    </>
  );
}

// Tocar numa barra ou num gênero fecha as Estatísticas e abre a Estante filtrada.
function useIrParaEstante() {
  const router = useRouter();
  return (pedido: Parameters<typeof paramsParaEstante>[0]) =>
    router.dismissTo({ pathname: "/estante", params: paramsParaEstante(pedido) });
}

function Notas({ obras, fraco, forte }: { obras: Obra[]; fraco: Estilo; forte: Estilo }) {
  const irParaEstante = useIrParaEstante();
  const { barras, total } = histogramaDeNotas(obras);
  const resumo = mediaEDesvio(obras);
  const frase = fraseDeNotas(resumo);
  if (!total) {
    return (
      <Bloco titulo="Como você dá nota">
        <Text style={fraco}>
          Você ainda não avaliou nenhuma obra. A nota fica nas estrelas, no detalhe da obra.
        </Text>
      </Bloco>
    );
  }
  return (
    <Bloco titulo="Como você dá nota">
      <GraficoDeBarras
        titulo="Quantas obras em cada nota, de 1 a 10"
        dicaDoToque="Abre a estante com obras dessa nota para cima"
        aoEscolher={(b) => irParaEstante({ notaMin: Number(b.chave) })}
        barras={barras.map((b) => ({
          chave: b.nota,
          rotulo: String(b.nota),
          valor: b.n,
          destaque: b.nota === 10,
        }))}
      />
      {frase ? (
        <Text style={forte}>{frase}</Text>
      ) : (
        <Text style={fraco}>
          Média {resumo.media} em {resumo.n} {resumo.n === 1 ? "nota" : "notas"}. Avalie mais{" "}
          {faltamParaDesvio(resumo.n)} para eu conseguir dizer se você pontua com régua estável
          (preciso de {MINIMO_NOTAS}).
        </Text>
      )}
    </Bloco>
  );
}

function Generos({ obras, fraco }: { obras: Obra[]; fraco: Estilo }) {
  const { cor } = useTema();
  const irParaEstante = useIrParaEstante();
  const maisLidos = generosMaisLidos(obras);
  const melhores = generosMelhorAvaliados(obras);
  const orfas = semGenero(obras);
  if (!maisLidos.length) {
    return (
      <Bloco titulo="Seus gêneros">
        <Text style={fraco}>
          Nenhuma obra sua tem gênero ainda. Eles entram como tag — pelas sugestões do catálogo ou
          escritos à mão.
        </Text>
      </Bloco>
    );
  }
  const lista = (linhas: { genero: string; valor: string; numero: number }[], teto: number) => (
    <View>
      {linhas.map((g, i) => (
        <Pressable
          key={g.genero}
          onPress={() => irParaEstante({ tags: tagsDoGenero(obras, g.genero) })}
          accessibilityRole="button"
          accessibilityLabel={`${i + 1}º: ${g.genero}, ${g.valor}`}
          accessibilityHint="Abre a estante só com esse gênero"
          style={{
            minHeight: 44,
            marginHorizontal: -espaco.apertado,
            borderTopWidth: i > 0 ? borda.fina : 0,
            borderTopColor: cor.linha,
          }}
        >
          {({ pressed }) => (
            <View
              style={{
                flex: 1,
                justifyContent: "center",
                gap: 6,
                paddingHorizontal: espaco.apertado,
                paddingVertical: espaco.apertado,
                backgroundColor: pressed ? cor.surface2 : "transparent",
              }}
            >
              <View style={{ flexDirection: "row", gap: espaco.apertado, alignItems: "center" }}>
                <Text
                  style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}
                >
                  {i + 1}. {g.genero}
                </Text>
                <Text style={{ fontFamily: familias.corpo, fontSize: 14, color: cor.muted }}>
                  {g.valor}
                </Text>
              </View>
              <View
                style={{
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: cor.surface2,
                  overflow: "hidden",
                }}
              >
                <View
                  testID={`barra-do-genero-${g.genero}`}
                  style={{
                    width: `${Math.max(4, Math.min(100, Math.round((g.numero / teto) * 100)))}%`,
                    height: "100%",
                    backgroundColor: i === 0 ? cor.red : cor.ink,
                  }}
                />
              </View>
            </View>
          )}
        </Pressable>
      ))}
    </View>
  );
  return (
    <Bloco titulo="Seus gêneros">
      <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
        Mais lidos
      </Text>
      {lista(
        maisLidos.map((g) => ({ genero: g.genero, valor: String(g.n), numero: g.n })),
        Math.max(1, ...maisLidos.map((g) => g.n))
      )}
      <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
        Melhor avaliados
      </Text>
      {melhores.length ? (
        lista(
          melhores.map((g) => ({ genero: g.genero, valor: String(g.media), numero: g.media ?? 0 })),
          10
        )
      ) : (
        <Text style={fraco}>
          Preciso de {MINIMO_POR_GENERO} obras avaliadas num mesmo gênero para essa lista significar
          alguma coisa.
        </Text>
      )}
      {/* Nomear o buraco em vez de deixá-lo invisível. */}
      {orfas > 0 ? (
        <Text style={fraco}>
          {orfas} {orfas === 1 ? "obra sua não tem" : "obras suas não têm"} gênero e{" "}
          {orfas === 1 ? "ficou" : "ficaram"} de fora dessas contas.
        </Text>
      ) : null}
    </Bloco>
  );
}

function Ritmo({ obras, fraco, forte }: { obras: Obra[]; fraco: Estilo; forte: Estilo }) {
  const { cor } = useTema();
  const resumo = duracaoDaEstante(obras);
  const frase = fraseDeTempo(resumo);
  const intensas = maratonas(obras);
  if (!resumo.n) {
    return (
      <Bloco titulo="Seu ritmo">
        <Text style={fraco}>
          Ainda não terminei de cronometrar nenhuma leitura sua. A conta precisa de uma obra
          finalizada com data de término.
        </Text>
      </Bloco>
    );
  }
  return (
    <Bloco titulo="Seu ritmo">
      {frase ? (
        <Text style={forte}>{frase}</Text>
      ) : (
        <Text style={fraco}>
          {resumo.n === 1 ? "Uma leitura cronometrada" : `${resumo.n} leituras cronometradas`} até
          agora. Termine mais {faltamParaMediana(resumo.n)} para a mediana significar alguma coisa
          (preciso de {MINIMO_DURACOES}).
        </Text>
      )}
      {/* A mais rápida e a mais lenta juntas: uma sozinha é curiosidade, as
          duas viram a régua da pessoa. */}
      {resumo.maisRapida && resumo.maisLenta && resumo.maisRapida !== resumo.maisLenta ? (
        <View style={{ flexDirection: "row", gap: espaco.apertado }}>
          <Quadro
            numero={String(resumo.maisRapida.dias)}
            rotulo={`dias na mais rápida · ${resumo.maisRapida.obra.name}`}
          />
          <Quadro
            numero={String(resumo.maisLenta.dias)}
            rotulo={`dias na mais lenta · ${resumo.maisLenta.obra.name}`}
          />
        </View>
      ) : null}
      {intensas.length > 0 ? (
        <>
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
            Suas maratonas
          </Text>
          {intensas.map((m, i) => {
            const quanto = m.mesmoDia
              ? `${m.capitulos} ${tipoDe(m.obra).unidade} ${emDias(0)}`
              : `${m.porDia} ${tipoDe(m.obra).unidade}/dia`;
            return (
              <View
                key={`${m.obra.id}:${m.n}`}
                accessible
                accessibilityLabel={`${i + 1}º: ${m.obra.name}, ${quanto}`}
                style={{ flexDirection: "row", gap: espaco.apertado }}
              >
                <Text
                  numberOfLines={1}
                  style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}
                >
                  {i + 1}. {m.obra.name}
                </Text>
                <Text style={{ fontFamily: familias.corpo, fontSize: 14, color: cor.muted }}>
                  {quanto}
                </Text>
              </View>
            );
          })}
        </>
      ) : null}
      {/* Vender precisão que não existe é pior do que dizer menos. */}
      {resumo.pelaMetade > 0 ? (
        <Text style={fraco}>
          {resumo.pelaMetade} {resumo.pelaMetade === 1 ? "leitura começou" : "leituras começaram"}{" "}
          antes de entrar na estante, então{" "}
          {resumo.pelaMetade === 1 ? "a duração dela é" : "as durações delas são"} um piso, não uma
          medida.
        </Text>
      ) : null}
    </Bloco>
  );
}

function Anos({
  obras,
  agora,
  fraco,
  forte,
}: {
  obras: Obra[];
  agora: Date;
  fraco: Estilo;
  forte: Estilo;
}) {
  const linhas = porAno(obras);
  const orfas = semDataDeFim(obras);
  const frase = fraseDoAno(linhas, orfas);
  if (!linhas.length) {
    return (
      <Bloco titulo="Ano a ano">
        <Text style={fraco}>
          Nenhuma leitura sua tem data de término ainda. O carimbo entra quando você finaliza a obra
          pelo app.
        </Text>
      </Bloco>
    );
  }
  const esteAno = agora.getFullYear();
  return (
    <Bloco titulo="Ano a ano">
      <GraficoDeBarras
        titulo="Leituras terminadas por ano"
        barras={linhas.map((l) => ({
          chave: l.ano,
          rotulo: `'${String(l.ano).slice(-2)}`,
          valor: l.terminadas,
          destaque: l.ano === esteAno,
        }))}
      />
      {frase ? (
        <Text style={forte}>{frase}</Text>
      ) : (
        <Text style={fraco}>
          Ainda é seu primeiro ano com leituras terminadas. Volte aqui no ano que vem: com{" "}
          {MINIMO_ANOS} dá para comparar.
          {orfas > 0 ? ` (${orfas} sem data de término ficaram de fora.)` : ""}
        </Text>
      )}
    </Bloco>
  );
}
