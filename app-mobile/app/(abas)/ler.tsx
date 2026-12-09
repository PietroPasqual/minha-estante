import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { Capa } from "@/componentes/Capa";
import { Cartao } from "@/componentes/Cartao";
import { Confirmacao } from "@/componentes/Confirmacao";
import {
  Botao,
  CronometroDaSessao,
  FolhaDePreferencias,
  type AcoesDoCronometro,
} from "@/componentes/Cronometro";
import { Campo } from "@/componentes/Formulario";
import { CabecalhoDaSessao, CartaoDaLeitura } from "@/componentes/MesaDaSessao";
import { ReciboDaSessao, type SemanaDoRecibo } from "@/componentes/ReciboDaSessao";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, status as tokensDeStatus } from "@/design/tokens";
import { somaDesde, valorDaChave, type DaChave } from "@/nucleo/daSessao";
import { ALVO_PADRAO } from "@/nucleo/meta";
import { obrasParaFoco } from "@/nucleo/obrasParaFoco";
import { alvoLembrado, resumirSemana } from "@/nucleo/resumo";
import { relogioDaSessao } from "@/nucleo/ritmoDaSessao";
import { decorridoDaSessao } from "@/nucleo/sessaoLeitura";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import { versaoDaEstante } from "@/recursos/estante/avisos";
import { avisoDoAvanco, avisoDoReler, type Aviso } from "@/recursos/estante/avisoDoAvanco";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { useSessaoLeitura } from "@/recursos/sessao/useSessaoLeitura";
import { registrar } from "@/seguranca/logger";

// ---------- Ler: a sessão de leitura no nativo ----------
// O que a "janelinha" PiP tentava fazer na web. A regra é a da web, portada
// e conferida contra ela (nucleo/sessaoLeitura.ts); o tempo é derivado de
// instantes gravados no SQLite, e quem avisa o fim com a tela bloqueada é
// uma notificação local agendada (ver recursos/sessao/). ADR 0024.
//
// O desenho é o do Modo Foco da web (ADR 0085): a linha do estado com o
// relógio e a engrenagem, o cartão da obra, UM cartão de cronômetro, a
// barra da sessão e, ao encerrar uma sessão que andou, o recibo.

// Toda a história do aparelho: a sequência de dias olha para trás sem
// limite, como na Pilha.
const JANELA_DA_HISTORIA = "1970-01-01T00:00:00.000Z";

export default function Ler() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const s = useSessaoLeitura(userId);
  const sessao = s.maquina.sessao;
  const [todas, setTodas] = useState<Obra[]>([]);
  const [busca, setBusca] = useState("");
  const [escolhendo, setEscolhendo] = useState(false);
  const [confirmandoEncerrar, setConfirmandoEncerrar] = useState(false);
  const [preferenciasAbertas, setPreferenciasAbertas] = useState(false);
  // O recibo guarda o instante em que abriu: o tempo dele não anda.
  const [recibo, setRecibo] = useState<{ instante: number; semana: SemanaDoRecibo | null } | null>(
    null
  );
  // A soma guardada junto com a sessão a que pertence (ver abaixo).
  const [somaDaSessao, setSomaDaSessao] = useState<DaChave<number> | null>(null);
  // O aviso do capítulo é separado do da sessão (`s.aviso`): um fala do
  // cronômetro, o outro do + — fim da obra, total, trava (ADR 0028).
  const [avisoDoCapitulo, setAvisoDoCapitulo] = useState<(Aviso & { obraId: string }) | null>(null);

  const [focada, setFocada] = useState(true);
  const versaoLidaRef = useRef<{ userId: string; versao: number } | null>(null);

  const carregarMesa = useCallback(async () => {
    if (!userId) return;
    versaoLidaRef.current = { userId, versao: versaoDaEstante(userId) };
    const repo = await obterRepositorio();
    setTodas(await repo.listar(userId, { ordem: "recent" }));
  }, [userId]);
  // Lendo primeiro, depois a Fila e o resto; a busca acha qualquer obra.
  const mesa = useMemo(() => obrasParaFoco(todas, busca), [todas, busca]);

  useFocusEffect(
    useCallback(() => {
      setFocada(true);
      if (userId) {
        const v = versaoDaEstante(userId);
        if (versaoLidaRef.current?.userId !== userId || versaoLidaRef.current.versao !== v) {
          void carregarMesa().catch((erro) => registrar.erro("não foi possível ler a mesa", erro));
        }
      }
      return () => setFocada(false);
    }, [carregarMesa, userId])
  );

  // ---------- "nesta sessão" é derivado, e não um contador ----------
  // As leituras que o `+1` grava já têm carimbo. Somar as desta obra desde
  // que a sessão começou é o progresso da sessão — sem um número a mais
  // para guardar, e sem divergir do que a meta da semana conta.
  const obraId = s.obra?.id ?? null;
  const criadaEm = sessao?.criadaEm ?? null;
  const capitulo = s.obra?.chapter ?? null;
  //
  // A soma vale só para a sessão em que foi feita: quando a sessão acaba ou
  // troca, a chave muda e a soma velha deixa de valer sem que o efeito
  // precise zerá-la (zerar no corpo do efeito desenhava a tela duas vezes).
  const chaveDaSessao =
    userId && obraId && criadaEm !== null ? `${userId}:${obraId}:${criadaEm}` : null;
  const nestaSessao = valorDaChave(somaDaSessao, chaveDaSessao, 0);
  useEffect(() => {
    if (!chaveDaSessao || !userId || !obraId || criadaEm === null) return undefined;
    let viva = true;
    void obterRepositorio()
      .then((repo) => repo.leituras.todasDaObra(userId, obraId))
      .then((linhas) => {
        if (viva) setSomaDaSessao({ chave: chaveDaSessao, valor: somaDesde(linhas, criadaEm) });
      })
      .catch((erro: unknown) => registrar.erro("não foi possível somar a sessão", erro));
    return () => {
      viva = false;
    };
  }, [chaveDaSessao, userId, obraId, criadaEm, capitulo]);

  // O aviso do capítulo fala da obra de agora; o de uma falha leva o id
  // de quem falhou, para o "Desfazer" nunca mexer em outra obra.
  const avisar = (texto: string, obra: Obra) => setAvisoDoCapitulo({ texto, obraId: obra.id });

  const avancar = async (quanto: number) => {
    if (!userId || !s.obra) return;
    const obra = s.obra;
    void Haptics.selectionAsync();
    try {
      const repo = await obterRepositorio();
      const novo = avisoDoAvanco(obra, await repo.avancar(userId, obra.id, quanto));
      setAvisoDoCapitulo(novo ? { ...novo, obraId: obra.id } : null);
      await s.recarregarObra();
    } catch (erro) {
      registrar.erro("não foi possível registrar o progresso", erro);
      avisar("Não foi possível registrar o progresso. Tente de novo.", obra);
    }
  };

  // Digitar o capítulo é andar a diferença: a leitura gravada é a mesma do
  // +1, e a meta da semana e o "nesta sessão" contam o salto inteiro.
  const definirCapitulo = (novo: number) => {
    if (!s.obra) return;
    void avancar(novo - s.obra.chapter);
  };

  const reler = async () => {
    if (!userId || !s.obra) return;
    const obra = s.obra;
    void Haptics.selectionAsync();
    try {
      const repo = await obterRepositorio();
      const { mudanca, volta } = await repo.reler(userId, obra.id);
      setAvisoDoCapitulo({ ...avisoDoReler(obra, mudanca.releituras, volta), obraId: obra.id });
      await s.recarregarObra();
    } catch (erro) {
      registrar.erro("não foi possível recomeçar a obra", erro);
      avisar("Não foi possível recomeçar. Tente de novo.", obra);
    }
  };

  const desfazer = async () => {
    if (!userId || !avisoDoCapitulo?.volta) return;
    void Haptics.selectionAsync();
    try {
      const repo = await obterRepositorio();
      await repo.desfazer(userId, avisoDoCapitulo.obraId, avisoDoCapitulo.volta);
      setAvisoDoCapitulo(null);
      await s.recarregarObra();
    } catch (erro) {
      registrar.erro("não foi possível desfazer", erro);
      setAvisoDoCapitulo({
        ...avisoDoCapitulo,
        texto: "Não foi possível desfazer. Tente de novo.",
      });
    }
  };

  // ---------- a anotação: a mesma do detalhe da obra ----------
  // A marca de pública vem da obra: editar mantém, apagar apaga junto (a
  // regra mora no repositório, ADR 0029).
  const salvarNota = async (texto: string): Promise<boolean> => {
    if (!userId || !s.obra) return false;
    const obra = s.obra;
    try {
      const repo = await obterRepositorio();
      await repo.mudarNota(userId, obra.id, texto, obra.notaPublica);
      await s.recarregarObra();
      avisar(texto.trim() ? "Anotação salva." : "Anotação apagada.", obra);
      return true;
    } catch (erro) {
      registrar.erro("não foi possível salvar a anotação", erro);
      avisar("Não foi possível salvar a anotação. Tente de novo.", obra);
      return false;
    }
  };

  // Só endereço chega aqui (`urlDoLink`): esquema qualquer abriria outro app.
  const abrirLink = (url: string) => {
    const obra = s.obra;
    void Linking.openURL(url).catch((erro: unknown) => {
      registrar.aviso("não foi possível abrir o link da obra", erro);
      if (obra) avisar("Não foi possível abrir o link.", obra);
    });
  };

  const escolher = (obra: Obra) => {
    setEscolhendo(false);
    void s.despachar(
      sessao ? { tipo: "definirObraDaSessao", obra } : { tipo: "iniciarSessaoLeitura", obra }
    );
  };

  // ---------- o cronômetro único, ligado à máquina de sempre ----------
  // Começar um Foco no meio do intervalo é voltar a ler: sem isso o foco
  // nasceria com o cronômetro da pausa ainda correndo por baixo. E com a
  // SESSÃO pausada, o foco parou junto com ela: retomá-lo retoma as duas
  // coisas, senão a contagem andaria com a sessão parada (a regra da web).
  const acoes: AcoesDoCronometro = {
    iniciar: async (modo, minutos) => {
      if (modo === "foco" && sessao?.estado === "intervalo") {
        await s.despachar({ tipo: "voltarParaLeitura" });
      }
      const tipo = modo === "foco" ? "iniciarLimiteLeitura" : "iniciarCronometroPausa";
      return (await s.despachar({ tipo, minutos }))?.retorno === true;
    },
    pausar: (modo) =>
      void s.despachar({ tipo: modo === "foco" ? "pausarLimiteLeitura" : "pausarCronometroPausa" }),
    retomar: (modo) =>
      void s.despachar(
        modo === "foco"
          ? { tipo: sessao?.estado === "pausado" ? "alternarPausaSessao" : "retomarLimiteLeitura" }
          : { tipo: "retomarCronometroPausa" }
      ),
    acrescentar: (modo) =>
      void s.despachar({
        tipo: modo === "foco" ? "acrescentarLimiteLeitura" : "acrescentarCronometroPausa",
        minutos: 5,
      }),
    cancelar: (modo) =>
      void s.despachar({
        tipo: modo === "foco" ? "cancelarLimiteLeitura" : "cancelarCronometroPausa",
      }),
  };

  // ---------- encerrar: o recibo, ou a pergunta ----------
  // Quem marcou capítulos já disse onde parou: o que falta é ver o que a
  // sessão rendeu. Quem não marcou nada (ou só usou o cronômetro) recebe a
  // pergunta de sempre — a `Confirmacao` do app, e não o Alert do sistema.
  const encerrar = () => {
    if (!s.obra || nestaSessao <= 0) {
      setConfirmandoEncerrar(true);
      return;
    }
    const instante = Date.now();
    setRecibo({ instante, semana: null });
    if (!userId) return;
    const conta = userId;
    void (async () => {
      const repo = await obterRepositorio();
      const semana = resumirSemana(await repo.leituras.desde(conta, JANELA_DA_HISTORIA));
      // O alvo é o último que o servidor deu (a Pilha o pede); antes
      // disso, o padrão — o mesmo que a Pilha mostra.
      const alvo = alvoLembrado(conta) ?? ALVO_PADRAO;
      setRecibo((r) =>
        r?.instante === instante
          ? {
              instante,
              semana: {
                lidos: semana.lidos,
                alvo,
                streak: semana.streak,
                hojeLido: semana.hojeLido,
              },
            }
          : r
      );
    })().catch((erro: unknown) => registrar.erro("não foi possível ler a semana", erro));
  };
  const encerrarDeVez = () => {
    setConfirmandoEncerrar(false);
    setRecibo(null);
    void s.despachar({ tipo: "encerrarSessaoLeitura" });
  };
  const avaliar = () => {
    const id = s.obra?.id;
    encerrarDeVez();
    if (id) router.push(`/obra/${id}`);
  };

  const agora = s.agora;
  const decorrido = sessao ? decorridoDaSessao(sessao, agora) : 0;

  return (
    <Tela titulo="Ler" naAba ativa={focada}>
      {s.aviso ? (
        <Pressable
          onPress={s.limparAviso}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          accessibilityHint="Toque para dispensar"
          style={{
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderLeftWidth: 8,
            borderLeftColor: cor.green,
            backgroundColor: cor.surface,
            padding: espaco.padrao,
            borderRadius: raio.pequeno,
          }}
        >
          <Text style={{ fontFamily: familias.corpoBold, color: cor.ink }}>{s.aviso}</Text>
        </Pressable>
      ) : null}
      {avisoDoCapitulo ? (
        <AvisoComDesfazer
          texto={avisoDoCapitulo.texto}
          aoDesfazer={avisoDoCapitulo.volta ? () => void desfazer() : undefined}
          aoFechar={() => setAvisoDoCapitulo(null)}
        />
      ) : null}

      {sessao && s.maquina.antiga ? (
        <Cartao>
          <View style={miolo}>
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.ink }}>
              Há uma sessão de mais de 24 horas.
            </Text>
            <Text style={{ fontFamily: familias.corpo, color: cor.ink }}>
              Quer retomar de onde parou, ou começar do zero?
            </Text>
            <View style={{ flexDirection: "row", gap: espaco.apertado, flexWrap: "wrap" }}>
              <Botao
                rotulo="Retomar"
                principal
                aoTocar={() => void s.despachar({ tipo: "aceitarSessaoAntiga" })}
              />
              <Botao
                rotulo="Descartar"
                perigo
                aoTocar={() => void s.despachar({ tipo: "encerrarSessaoLeitura" })}
              />
            </View>
          </View>
        </Cartao>
      ) : null}

      {!sessao ? (
        <>
          <Cartao discreto>
            <View style={miolo}>
              <Text
                style={{ fontFamily: familias.corpo, fontSize: 16, lineHeight: 24, color: cor.ink }}
              >
                {mesa.length || busca.trim()
                  ? "Comece o cronômetro agora ou toque numa obra abaixo."
                  : "Comece o cronômetro agora."}
              </Text>
              <Botao
                rotulo="Começar a ler"
                principal
                aoTocar={() => void s.despachar({ tipo: "abrirFoco" })}
              />
            </View>
          </Cartao>
          <ListaDaMesa obras={mesa} busca={busca} aoBuscar={setBusca} aoEscolher={escolher} />
        </>
      ) : !s.maquina.antiga ? (
        <>
          <CabecalhoDaSessao
            estado={sessao.estado}
            verbo={s.obra ? tipoDe(s.obra).verbo : undefined}
            relogio={relogioDaSessao(decorrido)}
            aoAbrirPreferencias={() => setPreferenciasAbertas(true)}
          />

          {s.obra ? (
            <CartaoDaLeitura
              obra={s.obra}
              nestaSessao={nestaSessao}
              somaPronta={chaveDaSessao !== null && somaDaSessao?.chave === chaveDaSessao}
              minutos={decorrido / 60000}
              meta={sessao.metaSessao ?? null}
              aoAvancar={(quanto) => void avancar(quanto)}
              aoDefinirCapitulo={definirCapitulo}
              aoReler={() => void reler()}
              aoTrocar={() => setEscolhendo((v) => !v)}
              aoDefinirMeta={(meta) => void s.despachar({ tipo: "definirMetaSessao", meta })}
              aoAbrirLink={abrirLink}
              aoSalvarNota={salvarNota}
            />
          ) : sessao.obraId && s.obra === undefined ? null : (
            // A obra ainda lendo do aparelho não vira "sessão só com o
            // cronômetro" por um instante: o cartão espera por ela.
            <Cartao>
              <View style={miolo}>
                <Text style={{ fontFamily: familias.corpo, color: cor.ink }}>
                  {sessao.obraId
                    ? "A obra desta sessão saiu da estante. Escolha outra ou siga só com o cronômetro."
                    : "Sessão só com o cronômetro."}
                </Text>
                <Botao rotulo="Escolher a obra" aoTocar={() => setEscolhendo((v) => !v)} />
              </View>
            </Cartao>
          )}

          {escolhendo ? (
            <ListaDaMesa obras={mesa} busca={busca} aoBuscar={setBusca} aoEscolher={escolher} />
          ) : null}

          <CronometroDaSessao sessao={sessao} agora={agora} acoes={acoes} />

          {/* A barra da sessão: o estado e o fim, lado a lado. */}
          <View style={{ flexDirection: "row", gap: espaco.apertado }}>
            <View style={{ flex: 1 }}>
              {sessao.estado === "intervalo" ? (
                <Botao
                  rotulo="Voltar à leitura"
                  principal
                  aoTocar={() => void s.despachar({ tipo: "voltarParaLeitura" })}
                />
              ) : (
                <Botao
                  rotulo={sessao.estado === "lendo" ? "Pausar sessão" : "Retomar sessão"}
                  aoTocar={() => void s.despachar({ tipo: "alternarPausaSessao" })}
                />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Botao rotulo="Encerrar" perigo aoTocar={encerrar} />
            </View>
          </View>

          {s.permissao === false ? (
            <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.ink }}>
              As notificações estão desligadas para o Estanty: o fim do cronômetro só aparece com o
              app aberto. Dá para ligar nos ajustes do aparelho.
            </Text>
          ) : null}
        </>
      ) : null}

      <FolhaDePreferencias
        visivel={preferenciasAbertas}
        preferencias={s.preferencias}
        aoMudar={(chave, valor) => void s.mudarPreferencia(chave, valor)}
        aoFechar={() => setPreferenciasAbertas(false)}
      />

      <Confirmacao
        visivel={confirmandoEncerrar}
        titulo="Encerrar a sessão?"
        texto="O cronômetro para e a sessão sai do aparelho."
        rotuloDaSaida="Continuar lendo"
        rotuloDaAcao="Encerrar"
        aoConfirmar={encerrarDeVez}
        aoCancelar={() => setConfirmandoEncerrar(false)}
      />

      {s.obra && recibo ? (
        <ReciboDaSessao
          visivel
          obra={s.obra}
          nestaSessao={nestaSessao}
          decorridoMs={sessao ? decorridoDaSessao(sessao, recibo.instante) : 0}
          semana={recibo.semana}
          aoConcluir={encerrarDeVez}
          aoContinuar={() => setRecibo(null)}
          aoAvaliar={avaliar}
        />
      ) : null}
    </Tela>
  );
}

function ListaDaMesa({
  obras,
  busca,
  aoBuscar,
  aoEscolher,
}: {
  obras: Obra[];
  busca: string;
  aoBuscar: (b: string) => void;
  aoEscolher: (o: Obra) => void;
}) {
  const { cor } = useTema();
  const router = useRouter();
  // Sem obra nenhuma E sem busca: a estante está vazia (ou só tem finalizadas).
  if (!obras.length && !busca.trim()) {
    return (
      <View style={{ gap: espaco.padrao }}>
        <Text style={{ fontFamily: familias.corpo, color: cor.muted }}>
          Nenhuma obra para ler agora.
        </Text>
        <Botao rotulo="Adicionar obra" aoTocar={() => router.push("/obra/nova")} />
      </View>
    );
  }
  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao>Em cima da mesa</TituloDeSecao>
      <Campo
        rotulo="Buscar obra"
        value={busca}
        onChangeText={aoBuscar}
        placeholder="Nome, #tag ou pasta"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {!obras.length ? (
        <Text style={{ fontFamily: familias.corpo, color: cor.muted }}>
          Nenhuma obra com esse nome.
        </Text>
      ) : null}
      {obras.map((obra) => {
        const unidade = tipoDe(obra).unidade;
        const parte = obra.lastChapter
          ? Math.max(0, Math.min(1, obra.chapter / obra.lastChapter))
          : null;
        return (
          <Pressable
            key={obra.id}
            onPress={() => aoEscolher(obra)}
            accessibilityRole="button"
            accessibilityLabel={`Ler ${obra.name}, ${unidade} ${fmtChap(obra.chapter)}`}
            style={({ pressed }) => ({
              minHeight: 48,
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.pequeno,
              backgroundColor: pressed ? cor.surface2 : cor.surface,
              padding: espaco.apertado,
              flexDirection: "row",
              alignItems: "center",
              gap: espaco.padrao,
            })}
          >
            {/* A capa pequena da lista de escolha: o olho acha a obra pela
                capa antes de ler o nome. */}
            <Capa url={obra.coverUrl} nome={obra.name} largura={32} altura={46} />
            <View style={{ flex: 1, gap: espaco.respiro }}>
              <Text
                numberOfLines={2}
                style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
              >
                {obra.name}
              </Text>
              <Text
                numberOfLines={1}
                style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}
              >
                {`${tokensDeStatus[obra.status].rotulo} · ${unidade} ${fmtChap(obra.chapter)}${
                  obra.lastChapter ? ` de ${fmtChap(obra.lastChapter)}` : ""
                }`}
              </Text>
              {parte !== null ? (
                <View
                  testID={`progresso-da-mesa-${obra.id}`}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    marginTop: espaco.respiro,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: cor.surface2,
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      width: `${Math.round(parte * 100)}%`,
                      height: "100%",
                      backgroundColor: parte >= 1 ? cor.green : cor.red,
                    }}
                  />
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// O miolo dos cartões. A borda e o fundo são da `Cartao` em volta: repetir
// os dois aqui desenhava uma moldura dupla (primeiro APK, Passo 16b).
const miolo = { padding: espaco.padrao, gap: espaco.padrao };
