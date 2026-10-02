import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Conquistas } from "@/componentes/Conquistas";
import { Chip } from "@/componentes/FiltrosDaEstante";
import { GraficoDeBarras, MapaDeCalor } from "@/componentes/Graficos";
import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { local } from "@/dados/local";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { espaco, familias, tipografia } from "@/design/tokens";
import { MINIMO_ANOS, fraseDoAno, porAno, semDataDeFim } from "@/nucleo/anos";
import { calcularStats, estadoDasConquistas, leuDeMadrugada } from "@/nucleo/conquistas";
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
import { filtrarObras } from "@/nucleo/filtros";
import { totalLido } from "@/nucleo/pastas";
import { resumirSemana } from "@/nucleo/resumo";
import {
  MINIMO_DURACOES,
  duracaoDaEstante,
  faltamParaMediana,
  fraseDeTempo,
  maratonas,
} from "@/nucleo/ritmo";
import { mapaDeCalor, porMesDeLeitura, porSemana, type Leitura } from "@/nucleo/streak";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import {
  contagensDaConta,
  corujaMarcada,
  marcarCoruja,
  type Resultado,
} from "@/recursos/conquistas/contagens";
import { fonteDasContagens } from "@/recursos/conquistas/contexto";
import { obterRepositorio } from "@/recursos/estante/contexto";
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

const JANELA_DA_HISTORIA = "1970-01-01T00:00:00.000Z";

const diaMes = (t: number) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const emDias = (n: number) => (n === 0 ? "no mesmo dia" : n === 1 ? "em 1 dia" : `em ${n} dias`);

export default function Estatisticas() {
  const { cor } = useTema();
  const userId = useUserId();
  const [obras, setObras] = useState<Obra[] | null>(null);
  const [leituras, setLeituras] = useState<Leitura[]>([]);
  const [erro, setErro] = useState(false);
  const [vista, setVista] = useState<Vista>("mapa");
  const [agora, setAgora] = useState(() => new Date());
  // As contagens das conquistas (amigos, grupos, importadas, o alvo da
  // meta) vêm do servidor, com o que ficou guardado como reserva; `null`
  // enquanto não responderam.
  const [contagens, setContagens] = useState<Resultado | null>(null);
  const [coruja, setCoruja] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      let viva = true;
      void obterRepositorio()
        .then(async (repo) => {
          const todas = await repo.todas(userId);
          const historia = await repo.leituras.desde(userId, JANELA_DA_HISTORIA);
          if (!viva) return;
          setObras(filtrarObras(todas));
          setLeituras(historia);
          setAgora(new Date());
          setErro(false);
          // A Coruja que abriu não fecha: a marca fica, mesmo quando a
          // leitura da madrugada sair da janela de 182 dias.
          if (leuDeMadrugada(historia)) await marcarCoruja(userId);
          const marcada = await corujaMarcada(userId);
          if (viva) setCoruja(marcada);
        })
        .catch((e: unknown) => {
          registrar.erro("as estatísticas não conseguiram ler o aparelho", e);
          if (viva) setErro(true);
        });
      // As contagens andam à parte: a tela não espera a rede para abrir.
      void contagensDaConta(fonteDasContagens(), userId).then((r) => {
        if (viva) setContagens(r);
      });
      return () => {
        viva = false;
      };
    }, [userId])
  );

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

  if (!obras) {
    return (
      <Tela titulo="Estatísticas">
        <Stack.Screen options={{ title: "Estatísticas" }} />
        <ActivityIndicator color={cor.ink} accessibilityLabel="Carregando" />
      </Tela>
    );
  }

  const notas = mediaEDesvio(obras);
  const lido = totalLido(obras);
  const semanas = porSemana(leituras, agora);
  const doServidor = contagens?.contagens ?? null;
  const stats = calcularStats(
    obras,
    {
      amigos: doServidor?.amigos,
      grupos: doServidor?.grupos,
      importadas: doServidor?.importadas,
      maxSemana: Math.max(0, ...semanas.valores),
      leituras,
      meta: doServidor
        ? { alvo: doServidor.alvo, lidos: resumirSemana(leituras, agora).lidos }
        : null,
      // O backup ainda não existe no app (a marca da web é do navegador).
      fezBackup: false,
      coruja,
    },
    agora.getTime()
  );
  const atualizadas =
    doServidor && contagens && !contagens.aoVivo ? diaMes(Date.parse(doServidor.em)) : null;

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
          <View style={{ flexDirection: "row", gap: espaco.apertado }}>
            <Chip
              rotulo="Mapa"
              rotuloAcessivel="Mapa: um quadrado por dia, mostra constância"
              ativo={vista === "mapa"}
              aoTocar={() => trocarVista("mapa")}
            />
            <Chip
              rotulo="Colunas"
              rotuloAcessivel="Colunas: um mês por coluna, mostra volume"
              ativo={vista === "colunas"}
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
        estados={estadoDasConquistas(stats, { servidorRespondeu: doServidor !== null })}
        atualizadas={atualizadas}
      />
    </Tela>
  );
}

type Estilo = { fontSize: number; color: string; lineHeight: number };

function Quadro({ numero, rotulo }: { numero: string; rotulo: string }) {
  const { cor } = useTema();
  return (
    <View style={{ flexBasis: "47%", flexGrow: 1 }}>
      <Sombra>
        <View
          accessible
          accessibilityLabel={`${rotulo}: ${numero}`}
          style={{ padding: espaco.padrao, gap: 2 }}
        >
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            style={{ fontFamily: familias.display, fontSize: 26, color: cor.ink }}
          >
            {numero}
          </Text>
          <Text
            style={{
              fontFamily: familias.corpoExtrabold,
              fontSize: tipografia.rotulo.tamanho,
              letterSpacing: 1.1,
              textTransform: "uppercase",
              color: cor.muted,
            }}
          >
            {rotulo}
          </Text>
        </View>
      </Sombra>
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

function Notas({ obras, fraco, forte }: { obras: Obra[]; fraco: Estilo; forte: Estilo }) {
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
  const lista = (linhas: { genero: string; valor: string }[]) =>
    linhas.map((g, i) => (
      <View
        key={g.genero}
        accessible
        accessibilityLabel={`${i + 1}º: ${g.genero}, ${g.valor}`}
        style={{ flexDirection: "row", gap: espaco.apertado }}
      >
        <Text style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
          {i + 1}. {g.genero}
        </Text>
        <Text style={{ fontFamily: familias.contador, fontSize: 14, color: cor.muted }}>
          {g.valor}
        </Text>
      </View>
    ));
  return (
    <Bloco titulo="Seus gêneros">
      <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.ink }}>
        Mais lidos
      </Text>
      {lista(maisLidos.map((g) => ({ genero: g.genero, valor: String(g.n) })))}
      <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.ink }}>
        Melhor avaliados
      </Text>
      {melhores.length ? (
        lista(melhores.map((g) => ({ genero: g.genero, valor: String(g.media) })))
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
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.ink }}>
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
                <Text style={{ fontFamily: familias.contador, fontSize: 14, color: cor.muted }}>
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
