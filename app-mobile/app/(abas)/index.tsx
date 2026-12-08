import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { sincronizarAgora } from "@/sync/useSincronizacao";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { BannerAssistindo } from "@/componentes/BannerAssistindo";
import { BotaoMaisUm } from "@/componentes/BotaoMaisUm";
import { Capa } from "@/componentes/Capa";
import {
  IconeAlvo,
  IconeChama,
  IconeChevronDir,
  IconeGrafico,
  IconeTipo,
  IconeTrofeu,
} from "@/componentes/Icones";
import {
  CarrosselDeLombadas,
  CartaoDaSessao,
  PrimeiroUso,
  UltimosProgressos,
  type ItemDeProgresso,
} from "@/componentes/CartoesDaPilha";
import { Cartao } from "@/componentes/Cartao";
import { QuadroDeIcone } from "@/componentes/Lista";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { filtrarObras } from "@/nucleo/filtros";
import { ALVO_PADRAO } from "@/nucleo/meta";
import { rotuloDoDia, ultimosProgressos } from "@/nucleo/progressos";
import { resumirSemana, type Resumo } from "@/nucleo/resumo";
import type { Sessao } from "@/nucleo/sessaoLeitura";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import { avisoDoAvanco, type Aviso } from "@/recursos/estante/avisoDoAvanco";
import { ouvirEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { recarregarHistoria } from "@/recursos/leituras/contexto";
import { obterRepositorioDaSessao } from "@/recursos/sessao/contexto";
import { resumoDaSessao } from "@/recursos/sessao/resumo";
import { registrar } from "@/seguranca/logger";
import { obterFila } from "@/sync/contexto";

const JANELA_DA_HISTORIA = "1970-01-01T00:00:00.000Z";

// Duas semanas bastam para "últimos": o que andou antes disso não é último.
const JANELA_DOS_PROGRESSOS_MS = 14 * 86_400_000;

// A estante inteira cabe de lado; vinte lombadas já passam da largura de
// qualquer telefone, e o "Ver tudo" leva ao resto.
const LOMBADAS_NA_PILHA = 20;

type ProgressoNaTela = Omit<ItemDeProgresso, "aoAbrir"> & { obraId: string };

// `semana` vazia marca "ainda não carregou". Sem isso a barra apareceria
// com "Faltam 0 dias para virar" no instante entre abrir a tela e ler o
// banco — um número que nunca é verdade.
const VAZIO: Resumo = {
  lidos: 0,
  semana: "",
  diasParaVirar: 0,
  streak: 0,
  hojeLido: false,
};

export default function Pilha() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const [pendentes, setPendentes] = useState(0);
  const [resumo, setResumo] = useState<Resumo>(VAZIO);
  const [naMesa, setNaMesa] = useState<Obra[]>([]);
  const [alvo, setAlvo] = useState(ALVO_PADRAO);
  const [estante, setEstante] = useState<Obra[] | null>(null);
  // `null` enquanto não leu. Separado de `estante` porque quem arquivou
  // tudo tem estante ativa vazia e NÃO é primeiro uso.
  const [nenhumaObra, setNenhumaObra] = useState<boolean | null>(null);
  const [aviso, setAviso] = useState<(Aviso & { obraId?: string }) | null>(null);
  const [progressos, setProgressos] = useState<ProgressoNaTela[]>([]);
  const [sessao, setSessao] = useState<{ dados: Sessao; obra: string | null } | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  const carregar = useCallback(async () => {
    if (!userId) return;
    const repo = await obterRepositorio();

    const local = async () => {
      const historia = await repo.leituras.desde(userId, JANELA_DA_HISTORIA);
      setResumo(resumirSemana(historia));
      setNaMesa((await repo.listar(userId, { aba: "lendo" })).slice(0, 3));

      // As arquivadas somem da Pilha como somem da estante e dos números da
      // web (`soAtivas`): nem lombada, nem progresso (ADR 0027).
      const todas = await repo.todas(userId);
      const ativas = filtrarObras(todas);
      setNenhumaObra(todas.length === 0);
      setEstante(ativas);
      const porId = new Map(ativas.map((o) => [o.id, o]));
      const momento = Date.now();
      const recentes = await repo.leituras.recentes(
        userId,
        new Date(momento - JANELA_DOS_PROGRESSOS_MS).toISOString()
      );
      setProgressos(
        ultimosProgressos(recentes).flatMap((p) => {
          const obra = porId.get(p.obraId);
          if (!obra) return [];
          const tipo = tipoDe(obra);
          return [
            {
              chave: `${p.obraId}|${p.dia}`,
              obraId: p.obraId,
              nome: obra.name,
              quanto: `+${fmtChap(p.delta)} ${tipo.unidade}`,
              quando: rotuloDoDia(p.dia, momento),
            },
          ];
        })
      );

      // A sessão é só LIDA aqui: quem a grava é a tela Ler.
      const lida = await (await obterRepositorioDaSessao()).ler(userId, momento);
      setSessao(
        lida.sessao && lida.sessao.usuarioId === userId
          ? {
              dados: lida.sessao,
              obra: lida.sessao.obraId ? (porId.get(lida.sessao.obraId)?.name ?? null) : null,
            }
          : null
      );
    };

    await local();

    const fila = await obterFila();
    const d = await fila.diagnostico(userId);
    setPendentes(d.pendentes + d.quarentena);

    // ---------- a recarga melhora o número, e nunca o apaga ----------
    // O que está na tela já veio do aparelho. Se o servidor não responde, o
    // número continua sendo o que a pessoa acabou de fazer — zerar a barra
    // porque a rede caiu seria a mentira mais cara desta tela.
    try {
      const recarga = await recarregarHistoria(userId);
      if (recarga?.alvo) setAlvo(recarga.alvo);
      if (recarga && recarga.absorvidas > 0) await local();
    } catch (erro) {
      registrar.aviso("a história não recarregou; a tela segue com o que é local", erro);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void carregar().catch((erro) => registrar.erro("não foi possível montar a Pilha", erro));
    }, [carregar])
  );

  // O tique só redesenha o tempo do card: ele é derivado dos instantes da
  // sessão, e sem sessão não há o que redesenhar.
  const temSessao = sessao !== null;
  useFocusEffect(
    useCallback(() => {
      if (!temSessao) return undefined;
      setAgora(Date.now());
      const tique = setInterval(() => setAgora(Date.now()), 1000);
      return () => clearInterval(tique);
    }, [temSessao])
  );

  // A descida grava em segundo plano (ver recursos/estante/avisos.ts): sem
  // ouvir, quem vem da web veria a mesa vazia até sair e voltar à aba.
  useEffect(
    () =>
      ouvirEstante((dono) => {
        if (dono !== userId) return;
        void carregar().catch((erro) => registrar.erro("não foi possível reler a Pilha", erro));
      }),
    [carregar, userId]
  );

  // Puxar a Pilha: sincroniza e relê o que veio.
  const atualizar = useCallback(async () => {
    await sincronizarAgora();
    await carregar();
  }, [carregar]);

  const abrirObra = (id: string) => router.push({ pathname: "/obra/[id]", params: { id } });

  // O + da mesa passa pelas mesmas regras de fim que o da Estante (ADR
  // 0028): o resultado vira aviso, e o fim automático vem com desfazer. O
  // erro, que antes só ia para o registro, aparece (regra 5).
  const avancar = async (obra: Obra) => {
    if (!userId) return;
    void Haptics.selectionAsync();
    try {
      const repo = await obterRepositorio();
      const novo = avisoDoAvanco(obra, await repo.avancar(userId, obra.id));
      setAviso(novo ? { ...novo, obraId: obra.id } : null);
      await carregar();
    } catch (erro) {
      registrar.erro("não foi possível avançar", erro);
      setAviso({ texto: "Não foi possível registrar o capítulo. Tente de novo." });
    }
  };

  const desfazer = async () => {
    if (!userId || !aviso?.volta || !aviso.obraId) return;
    void Haptics.selectionAsync();
    try {
      const repo = await obterRepositorio();
      await repo.desfazer(userId, aviso.obraId, aviso.volta);
      setAviso(null);
      await carregar();
    } catch (erro) {
      registrar.erro("não foi possível desfazer", erro);
      setAviso({ texto: "Não foi possível desfazer. Tente de novo." });
    }
  };

  return (
    <Tela titulo="Home" naAba comMarca aoAtualizar={atualizar}>
      {aviso ? (
        <AvisoComDesfazer
          texto={aviso.texto}
          aoDesfazer={aviso.volta ? () => void desfazer() : undefined}
          aoFechar={() => setAviso(null)}
        />
      ) : null}
      {pendentes > 0 ? (
        <Pressable
          onPress={() => router.push("/sincronizacao")}
          accessibilityRole="button"
          accessibilityLabel={`${pendentes} alterações ainda não subiram. Abrir diagnóstico.`}
          // O `.info` do Steely, no tom do aviso: a fila que não subiu
          // não é erro, é pendência.
          style={{
            borderWidth: borda.padrao,
            borderColor: tom(cor.gold, 0.4),
            borderRadius: raio.medio,
            backgroundColor: tom(cor.gold, 0.1),
            paddingVertical: espaco.padrao,
            paddingHorizontal: 14,
            gap: 2,
          }}
        >
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
            {pendentes === 1
              ? "1 alteração ainda não subiu"
              : `${pendentes} alterações ainda não subiram`}
          </Text>
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            Está tudo salvo no aparelho. Toque para ver o que falta.
          </Text>
        </Pressable>
      ) : null}

      <BannerAssistindo />

      {sessao ? (
        <CartaoDaSessao
          obra={sessao.obra}
          resumo={resumoDaSessao(sessao.dados, agora)}
          aoAbrir={() => router.push("/ler")}
        />
      ) : null}

      {nenhumaObra === true && !sessao ? (
        <PrimeiroUso
          aoAdicionar={() => router.push("/obra/nova")}
          aoImportar={() => router.push("/importar")}
        />
      ) : null}

      {resumo.semana ? <MetaDaSemana resumo={resumo} alvo={alvo} /> : null}

      {/* ---------- as Estatísticas (Passo 12a, ADR 0037) ----------
          Logo abaixo da meta: é o número da semana que leva a querer ver
          os outros. */}
      {nenhumaObra === false ? (
        // A linha de atalho do Steely (o "Scanner IA" do protótipo): o
        // quadro do ícone, o nome, uma frase e a seta. Era um link
        // sublinhado, que se perdia entre a meta e a mesa.
        <Pressable
          onPress={() => router.push("/estatisticas")}
          accessibilityRole="button"
          accessibilityLabel="Ver estatísticas"
          accessibilityHint="Abre as estatísticas da sua estante: semanas, meses, notas, gêneros, ritmo e anos"
        >
          {({ pressed }) => (
            <Cartao pressionado={pressed} arredondamento={raio.grande}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: espaco.padrao,
                  paddingVertical: espaco.padrao,
                  paddingHorizontal: 14,
                }}
              >
                {/* O gráfico das "Estatísticas" do menu da web (Passo 16d). */}
                <QuadroDeIcone icone={IconeGrafico} cor={cor.blue} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: familias.display, fontSize: 16, color: cor.ink }}>
                    Estatísticas
                  </Text>
                  <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
                    Semanas, meses, notas e ritmo
                  </Text>
                </View>
                <IconeChevronDir tamanho={20} cor={cor.muted} />
              </View>
            </Cartao>
          )}
        </Pressable>
      ) : null}

      {nenhumaObra !== true ? (
        <>
          <TituloDeSecao>Em cima da mesa</TituloDeSecao>
          {naMesa.length === 0 ? (
            <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.muted, lineHeight: 24 }}>
              Nada aberto agora. O que estiver como “Lendo” aparece aqui.
            </Text>
          ) : (
            naMesa.map((obra) => (
              <NaMesa
                key={obra.id}
                obra={obra}
                aoAbrir={() => abrirObra(obra.id)}
                aoAvancar={() => void avancar(obra)}
              />
            ))
          )}
        </>
      ) : null}

      <UltimosProgressos
        itens={progressos.map((p) => ({ ...p, aoAbrir: () => abrirObra(p.obraId) }))}
      />

      <CarrosselDeLombadas
        obras={(estante ?? []).slice(0, LOMBADAS_NA_PILHA)}
        aoAbrir={(obra) => abrirObra(obra.id)}
        aoVerTudo={() => router.push("/estante")}
      />
    </Tela>
  );
}

// ---------- a barra diz o quanto, e o texto diz de quanto tempo ----------
// "12 / 30" significa coisas opostas na terça e no domingo. Os dias que
// faltam são a outra metade do número, e sem eles a barra vira enfeite.
function MetaDaSemana({ resumo, alvo }: { resumo: Resumo; alvo: number }) {
  const { cor } = useTema();
  const fracao = alvo > 0 ? Math.min(1, resumo.lidos / alvo) : 0;
  const bateu = resumo.lidos >= alvo;

  return (
    <Cartao>
      <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.respiro }}>
          {/* O alvo da "Meta semanal" da web; batida, o troféu de "Meta
              batida!" (Passo 16d, ADR 0059). */}
          {bateu ? (
            <IconeTrofeu tamanho={16} cor={cor.green} />
          ) : (
            <IconeAlvo tamanho={16} cor={cor.muted} />
          )}
          <Text
            style={{
              flex: 1,
              fontFamily: familias.corpoBold,
              fontSize: tipografia.rotulo.tamanho,
              letterSpacing: 1.1,
              textTransform: "uppercase",
              color: cor.muted,
            }}
          >
            Meta da semana
          </Text>
          <Text
            style={{
              fontFamily: familias.contador,
              fontSize: 20,
              color: bateu ? cor.green : cor.ink,
            }}
          >
            {fmtChap(resumo.lidos)}
          </Text>
          <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
            / {alvo}
          </Text>
        </View>

        <View
          accessible
          accessibilityLabel={`${resumo.lidos} de ${alvo} capítulos nesta semana`}
          style={{
            height: 12,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.pequeno,
            backgroundColor: cor.surface2,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              width: `${fracao * 100}%`,
              height: "100%",
              backgroundColor: bateu ? cor.green : cor.red,
            }}
          />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
          <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            {resumo.diasParaVirar === 1
              ? "Último dia da semana"
              : `Faltam ${resumo.diasParaVirar} dias para virar`}
          </Text>
          <Sequencia atual={resumo.streak} hojeLido={resumo.hojeLido} />
        </View>
      </View>
    </Cartao>
  );
}

// A sequência viva mas ainda não regada hoje é o estado que importa: ela
// não some, e o rótulo diz o que falta para não sumir.
//
// A chama é a do site (Passo 16d, ADR 0059), e não o 🔥: acesa quando
// hoje já foi lido, só o contorno quando ainda não. O estado é dito pela
// forma, e não por um fundo dourado.
function Sequencia({ atual, hojeLido }: { atual: number; hojeLido: boolean }) {
  const { cor } = useTema();
  if (atual === 0) return null;

  const rotulo = atual === 1 ? "1 dia" : `${atual} dias`;

  return (
    <View
      accessible
      accessibilityLabel={
        hojeLido
          ? `Sequência de ${rotulo}, com hoje já lido`
          : `Sequência de ${rotulo}, e hoje ainda não`
      }
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        paddingHorizontal: espaco.apertado,
        paddingVertical: 2,
        backgroundColor: hojeLido ? cor.surface : cor.surface2,
      }}
    >
      <IconeChama tamanho={16} acesa={hojeLido} />
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: 12,
          color: cor.ink,
        }}
      >
        {rotulo}
      </Text>
    </View>
  );
}

function NaMesa({
  obra,
  aoAbrir,
  aoAvancar,
}: {
  obra: Obra;
  aoAbrir: () => void;
  aoAvancar: () => void;
}) {
  const { cor } = useTema();
  const tipo = tipoDe(obra);

  // ---------- o cartão da mesa (Passo 16b, ADR 0057; ADR 0062) ----------
  // A linha de lista do Steely ("Perto de você"): a capa no quadro, o nome
  // em Space Grotesk, o tipo e o capítulo, a barra do quanto falta quando
  // se sabe o fim, e a ação à direita. Abrir e avançar são irmãos, e não
  // um botão dentro do outro: o leitor de tela alcança os dois.
  const parte = obra.lastChapter ? Math.max(0, Math.min(1, obra.chapter / obra.lastChapter)) : null;
  return (
    <Cartao arredondamento={raio.grande}>
      <View>
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            padding: espaco.padrao,
            gap: espaco.padrao,
          }}
        >
          <Pressable
            onPress={aoAbrir}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${obra.name}`}
            style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espaco.padrao }}
          >
            <Capa url={obra.coverUrl} nome={obra.name} largura={44} altura={62} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text
                numberOfLines={2}
                style={{
                  fontFamily: familias.display,
                  fontSize: 18,
                  lineHeight: 21,
                  color: cor.ink,
                }}
              >
                {obra.name}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <IconeTipo tipo={obra.tipo} tamanho={14} cor={cor.muted} />
                <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
                  {tipo.verbo} · {fmtChap(obra.chapter)} {tipo.unidade}
                  {obra.lastChapter ? ` de ${fmtChap(obra.lastChapter)}` : ""}
                </Text>
              </View>
              {parte !== null ? (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    marginTop: 4,
                    height: 6,
                    borderRadius: raio.pequeno,
                    backgroundColor: cor.surface2,
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      width: `${Math.round(parte * 100)}%`,
                      height: "100%",
                      borderRadius: raio.pequeno,
                      backgroundColor: cor.red,
                    }}
                  />
                </View>
              ) : null}
            </View>
          </Pressable>
          <BotaoMaisUm
            rotulo={`Avançar um ${tipo.unidadeLonga.toLowerCase()} de ${obra.name}`}
            aoTocar={aoAvancar}
            larguraMinima={52}
            altura={48}
          />
        </View>
      </View>
    </Cartao>
  );
}
