import * as Haptics from "expo-haptics";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";

import { EditarAnotacao, EditarResenha } from "@/componentes/AnotacaoEResenha";
import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { BotaoFavorito } from "@/componentes/BotaoFavorito";
import { BotaoMaisUm } from "@/componentes/BotaoMaisUm";
import { Estrelas } from "@/componentes/Estrelas";
import { BotaoReler, VezesQueLeu } from "@/componentes/FimDaLeitura";
import { Chip } from "@/componentes/FiltrosDaEstante";
import { Capa } from "@/componentes/Capa";
import { IconeLapis, IconePasta, IconeTipo } from "@/componentes/Icones";
import { Cartao } from "@/componentes/Cartao";
import { Confirmacao } from "@/componentes/Confirmacao";
import { Botao } from "@/componentes/Cronometro";
import { Esqueleto } from "@/componentes/Esqueleto";
import { BotaoDoCartao } from "@/componentes/CartoesDoPerfil";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import {
  ALTURA_DO_CONTROLE,
  borda,
  espaco,
  familias,
  raio,
  status as tokensDeStatus,
  tipografia,
} from "@/design/tokens";
import { hostDe, urlDoLink } from "@/nucleo/edicao";
import { alternarArquivo, estaArquivada, tagsVisiveis } from "@/nucleo/filtros";
import {
  avisoDeStatusTravado,
  capTravado,
  seloDeReleitura,
  statusTravado,
  type LeituraComData,
} from "@/nucleo/releitura";
import { agruparPorDia, interpretarTotal, porExtenso, type DiaDeLeitura } from "@/nucleo/historico";
import { ehPublicacao, PUB } from "@/nucleo/publicacao";
import { ORDEM_DOS_STATUS, STATUS, fmtChap, tipoDe, type NomeDeStatus } from "@/nucleo/tipos";
import { normalizar as normalizarMapa, rotuloDe, seloDoVolume } from "@/nucleo/volumes";
import { obterRepositorio } from "@/recursos/estante/contexto";
import {
  avisoDoAvanco,
  avisoDoReler,
  avisoDoSalto,
  type Aviso,
} from "@/recursos/estante/avisoDoAvanco";
import type { Obra } from "@/recursos/estante/repositorio";
import { avisosDoSistema } from "@/recursos/sessao/avisosDoSistema";
import { obterRepositorioDaSessao } from "@/recursos/sessao/contexto";
import { lerAgora, trocarParaAObra } from "@/recursos/sessao/lerAgora";
import { registrar } from "@/seguranca/logger";

export default function DetalheDaObra() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const [obra, setObra] = useState<Obra | null>(null);
  const [dias, setDias] = useState<DiaDeLeitura[]>([]);
  const [leituras, setLeituras] = useState<LeituraComData[]>([]);
  const [carregando, setCarregando] = useState(true);
  // ---------- a leitura que falhou não é "a obra sumiu" (ADR 0063) ----------
  // O erro ia só para o registro, e a tela dizia "não está mais na estante"
  // — de uma obra que estava lá. Agora a falha tem a sua frase e o seu
  // "Tentar de novo".
  const [falhou, setFalhou] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);
  const [confirmandoTroca, setConfirmandoTroca] = useState(false);

  const recarregar = useCallback(async () => {
    if (!userId || !id) {
      setCarregando(false);
      return;
    }
    try {
      const repo = await obterRepositorio();
      setObra(await repo.porId(userId, id));
      const linhas = await repo.leituras.todasDaObra(userId, id);
      setLeituras(linhas);
      setDias(agruparPorDia(linhas));
      setFalhou(false);
    } catch (erro) {
      registrar.erro("não foi possível abrir a obra", erro);
      setFalhou(true);
    } finally {
      setCarregando(false);
    }
  }, [userId, id]);

  useFocusEffect(
    useCallback(() => {
      void recarregar();
    }, [recarregar])
  );

  // A tarefa devolve o aviso que a mudança merece (ou nada): o fim
  // automático, o teto, o salto, o Reler — cada um com a sua frase, e os
  // três primeiros com desfazer (ADR 0028).
  const comRepo = async (
    tarefa: (repo: Awaited<ReturnType<typeof obterRepositorio>>) => Promise<Aviso | null | void>
  ) => {
    if (!userId || !id) return;
    try {
      setAviso((await tarefa(await obterRepositorio())) ?? null);
      await recarregar();
    } catch (erro) {
      // ---------- o erro é dito na tela (regra 5) ----------
      // Antes ele só ia para o registro, e o toque parecia ter sido
      // ignorado. Recusa de validação traz o motivo pronto (ex.: arquivar
      // uma obra que já tem as 30 tags do limite); o resto, uma frase geral.
      registrar.erro("não foi possível salvar a alteração", erro);
      const motivo = erro instanceof Error && "campo" in erro && erro.message ? erro.message : null;
      setAviso({ texto: motivo ?? "Não foi possível salvar a alteração. Tente de novo." });
    }
  };

  const naSessao = async (
    tarefa: (portas: Parameters<typeof lerAgora>[0]) => Promise<void>
  ): Promise<void> => {
    if (!obra || !userId) return;
    try {
      await tarefa({
        repo: await obterRepositorioDaSessao(),
        avisos: avisosDoSistema,
        usuarioId: userId,
        obra: { id: obra.id, name: obra.name },
      });
    } catch (erro) {
      registrar.erro("não foi possível começar a leitura pela obra", erro);
      setAviso({ texto: "Não foi possível começar a leitura. Tente de novo." });
    }
  };

  const lerAgoraNaObra = () =>
    void naSessao(async (portas) => {
      if ((await lerAgora(portas)) === "trocar") setConfirmandoTroca(true);
      else router.push("/ler");
    });

  const trocarDeVez = () => {
    setConfirmandoTroca(false);
    void naSessao(async (portas) => {
      await trocarParaAObra(portas);
      router.push("/ler");
    });
  };

  const favoritar = () => {
    if (!obra) return;
    void Haptics.selectionAsync();
    void comRepo(async (repo) => {
      await repo.mudarCampos(userId as string, id, { favorite: !obra.favorite });
    });
  };

  // Arquivar é a tag reservada da web (ADR 0027): a obra sai da estante,
  // da Pilha e do Ler, e continua guardada — inclusive as leituras.
  const arquivar = () => {
    if (!obra) return;
    void Haptics.selectionAsync();
    void comRepo(async (repo) => {
      await repo.mudarCampos(userId as string, id, { tags: alternarArquivo(obra) });
    });
  };

  const mover = (quanto: number) => {
    if (!obra) return;
    void Haptics.selectionAsync();
    void comRepo(async (repo) =>
      avisoDoAvanco(obra, await repo.avancar(userId as string, id, quanto))
    );
  };

  const mudarStatus = (status: NomeDeStatus) => {
    if (!obra) return;
    void Haptics.selectionAsync();
    void comRepo(async (repo) => {
      const { volta } = await repo.mudarCampos(userId as string, id, { status });
      return volta ? avisoDoSalto(obra, obra.lastChapter ?? obra.chapter, volta) : null;
    });
  };

  const reler = () => {
    if (!obra) return;
    void Haptics.selectionAsync();
    void comRepo(async (repo) => {
      const { mudanca, volta } = await repo.reler(userId as string, id);
      return avisoDoReler(obra, mudanca.releituras, volta);
    });
  };

  const desfazer = (volta: NonNullable<Aviso["volta"]>) => {
    void Haptics.selectionAsync();
    void comRepo(async (repo) => {
      await repo.desfazer(userId as string, id, volta);
    });
  };

  // ---------- apagar pede confirmação, e diz o que some junto ----------
  // A FK de `leituras` é `on delete cascade`: apagar a obra apaga a história
  // dela. Quem aperta sem saber disso perde o que alimentava a sequência.
  // A pergunta é a `Confirmacao` do app, e não o Alert do sistema.
  const apagar = () => {
    setConfirmandoApagar(true);
  };

  const apagarDeVez = () => {
    setConfirmandoApagar(false);
    void comRepo(async (repo) => {
      await repo.apagar(userId as string, id);
    }).then(() => router.back());
  };

  if (carregando) {
    return (
      <Tela titulo="Obra">
        <View style={{ flexDirection: "row", gap: espaco.padrao }}>
          <Esqueleto largura={76} altura={108} arredondamento={raio.pequeno} />
          <View style={{ flex: 1, gap: espaco.apertado, justifyContent: "center" }}>
            <Esqueleto largura="85%" altura={24} />
            <Esqueleto largura="55%" altura={18} />
            <Esqueleto largura="40%" altura={24} />
          </View>
        </View>
        <Esqueleto altura={76} arredondamento={raio.grande} />
        <Esqueleto altura={120} arredondamento={raio.grande} />
      </Tela>
    );
  }

  if (falhou && !obra) {
    return (
      <Tela titulo="Obra">
        <View style={{ gap: espaco.padrao }}>
          <Text
            accessibilityRole="alert"
            style={{ fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 }}
          >
            Não foi possível ler esta obra no aparelho agora.
          </Text>
          <BotaoDoCartao
            rotulo="Tentar de novo"
            aoTocar={() => {
              setCarregando(true);
              void recarregar();
            }}
          />
        </View>
      </Tela>
    );
  }

  if (!obra) {
    return (
      <Tela titulo="Obra">
        <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.muted, lineHeight: 24 }}>
          Esta obra não está mais na estante deste aparelho.
        </Text>
      </Tela>
    );
  }

  const tipo = tipoDe(obra);

  return (
    <>
      <Stack.Screen options={{ title: obra.name }} />
      <Tela titulo={obra.name} contentContainerStyle={{ paddingBottom: espaco.bloco }}>
        {aviso ? (
          <AvisoComDesfazer
            texto={aviso.texto}
            aoDesfazer={
              aviso.volta ? () => desfazer(aviso.volta as NonNullable<Aviso["volta"]>) : undefined
            }
            aoFechar={() => setAviso(null)}
          />
        ) : null}
        <Cabecalho
          obra={obra}
          aoFavoritar={favoritar}
          aoAbrirLink={(url) =>
            void Linking.openURL(url).catch((erro: unknown) => {
              registrar.aviso("não foi possível abrir o link da obra", erro);
              setAviso({ texto: "Não foi possível abrir o link." });
            })
          }
        />

        <Cartao>
          <View style={{ padding: espaco.padrao, gap: espaco.padrao }}>
            <Contador obra={obra} aoMover={mover} aoReler={reler} />
            <BarraDeProgressoDaObra obra={obra} />
            {capTravado(obra) ? null : (
              <Botao rotulo="Ler agora" principal aoTocar={lerAgoraNaObra} />
            )}
            <CapituloFinal
              obra={obra}
              aoMudar={(n) =>
                void comRepo(async (repo) => {
                  await repo.mudarCampos(userId as string, id, { lastChapter: n });
                })
              }
            />
            <AtalhosDeVolumes obra={obra} aoMover={mover} />
          </View>
        </Cartao>

        <TituloDeSecao>Status</TituloDeSecao>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
          {ORDEM_DOS_STATUS.map((nome) => (
            <ChipDeStatus
              key={nome}
              nome={nome}
              rotulo={nome === "lendo" ? tipo.verbo : STATUS[nome].label}
              ativo={obra.status === nome}
              travado={statusTravado(obra)}
              aoTocar={() => mudarStatus(nome)}
            />
          ))}
        </View>
        {/* Os chips desligados não bastam: quem toca precisa saber POR QUÊ
            e qual é a saída. A trava de verdade mora no repositório. */}
        {statusTravado(obra) ? (
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 18 }}>
            {avisoDeStatusTravado(obra)}
          </Text>
        ) : null}

        <TituloDeSecao>Nota</TituloDeSecao>
        <Estrelas
          nota={obra.rating}
          aoMudar={(nota) => {
            void Haptics.selectionAsync();
            void comRepo(async (repo) => {
              await repo.mudarCampos(userId as string, id, { rating: nota });
            });
          }}
        />

        <EditarAnotacao
          key={`nota|${obra.id}|${obra.nota ?? ""}|${obra.notaPublica}`}
          obra={obra}
          aoSalvar={(texto, publica) =>
            void comRepo(async (repo) => {
              await repo.mudarNota(userId as string, id, texto, publica);
            })
          }
        />

        <EditarResenha
          key={`resenha|${obra.id}|${obra.resenha ?? ""}|${obra.resenhaSpoiler}`}
          obra={obra}
          aoSalvar={(texto, spoiler) =>
            void comRepo(async (repo) => {
              await repo.mudarResenha(userId as string, id, texto, spoiler);
            })
          }
        />

        <VezesQueLeu obra={obra} leituras={leituras} />

        <TituloDeSecao>Leituras</TituloDeSecao>
        <Historico dias={dias} unidade={tipo.unidade} />

        {/* ---------- editar a obra por inteiro (Passo 9h, ADR 0034) ----------
            Nome, tags e pasta moravam aqui; com tipo, capa, link, volumes e
            o resto, o bloco virou uma tela própria, como o "Editar obra"
            da web. */}
        <Pressable
          onPress={() => router.push({ pathname: "/obra/editar", params: { id } })}
          accessibilityRole="button"
          accessibilityHint="Tipo, nome, link, capa, capítulos, volumes, tags e pasta"
          style={{
            minHeight: 48,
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
                minHeight: 48 - borda.padrao * 2,
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
                gap: 8,
                backgroundColor: pressed ? cor.surface2 : cor.surface,
              }}
            >
              {/* O lápis do site (o "Editar" do cartão da web), e não o ✎. */}
              <IconeLapis tamanho={16} />
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
                Editar a obra
              </Text>
            </View>
          )}
        </Pressable>

        <ArquivarEApagar arquivada={estaArquivada(obra)} aoArquivar={arquivar} aoApagar={apagar} />

        <Confirmacao
          visivel={confirmandoTroca}
          titulo={`Trocar a leitura para ${obra.name}?`}
          texto="Já há uma sessão aberta com outra obra. O cronômetro continua, e a sessão passa a contar para esta."
          rotuloDaAcao="Trocar"
          aoConfirmar={trocarDeVez}
          aoCancelar={() => setConfirmandoTroca(false)}
        />

        <Confirmacao
          visivel={confirmandoApagar}
          titulo={`Apagar ${obra.name}?`}
          texto="A obra e o histórico de leitura dela saem para sempre. As outras obras não mudam."
          rotuloDaAcao="Apagar"
          aoConfirmar={apagarDeVez}
          aoCancelar={() => setConfirmandoApagar(false)}
        />
      </Tela>
    </>
  );
}

function Cabecalho({
  obra,
  aoFavoritar,
  aoAbrirLink,
}: {
  obra: Obra;
  aoFavoritar: () => void;
  aoAbrirLink: (url: string) => void;
}) {
  const { cor } = useTema();
  const tipo = tipoDe(obra);
  // ---------- o link: abre se for endereço, e só se for ----------
  // Texto livre ("Netflix") é mostrado como texto: abrir um esquema
  // qualquer chamaria outro app (ver `urlDoLink`).
  const url = urlDoLink(obra.link);
  // A tag reservada do arquivo nunca aparece como tag: vira o selo abaixo.
  const tags = tagsVisiveis(obra);

  return (
    <View style={{ flexDirection: "row", gap: espaco.padrao }}>
      <Capa url={obra.coverUrl} nome={obra.name} largura={76} altura={108} />
      <View style={{ flex: 1, gap: espaco.respiro }}>
        <Text
          style={{
            fontFamily: familias.marca,
            fontSize: 26,
            lineHeight: 32,
            letterSpacing: 0.5,
            textTransform: "uppercase",
            color: cor.ink,
          }}
        >
          {obra.name}
        </Text>
        {/* O ícone do tipo, como no selo do cartão do site, no lugar do
            emoji (Passo 16d, ADR 0059). */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <IconeTipo tipo={obra.tipo} tamanho={16} cor={cor.muted} />
          <Text style={{ flexShrink: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            {tipo.label}
            {tipo.temporadas && obra.temporada ? ` · T${obra.temporada}` : ""}
            {seloDoVolume(obra) ? ` · ${seloDoVolume(obra)}` : ""}
            {obra.pubStatus && ehPublicacao(obra.pubStatus)
              ? ` · ${PUB[obra.pubStatus].label}`
              : ""}
            {seloDeReleitura(obra) ? ` · ${seloDeReleitura(obra)}` : ""}
          </Text>
        </View>
        {obra.serie ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <IconePasta tamanho={14} cor={cor.muted} />
            <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
              {obra.serie}
            </Text>
          </View>
        ) : null}
        {tags.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.respiro }}>
            {tags.map((tag) => (
              <View
                key={tag}
                style={{
                  minHeight: 24,
                  justifyContent: "center",
                  paddingHorizontal: 9,
                  borderRadius: raio.pequeno,
                  backgroundColor: cor.surface2,
                }}
              >
                <Text style={{ fontFamily: familias.corpoSemibold, fontSize: 12, color: cor.ink }}>
                  {tag}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {url ? (
          <Pressable
            onPress={() => aoAbrirLink(url)}
            accessibilityRole="link"
            accessibilityLabel={`Abrir ${hostDe(url)}, onde você acompanha`}
            hitSlop={8}
            style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}
          >
            {({ pressed }) => (
              <Text
                style={{
                  fontFamily: familias.corpoBold,
                  fontSize: 14,
                  color: cor.ink,
                  opacity: pressed ? 0.6 : 1,
                }}
              >
                {tipo.verbo === "Lendo" ? "Ler" : "Ver"} ↗{" "}
                <Text style={{ fontFamily: familias.corpo, color: cor.muted }}>{hostDe(url)}</Text>
              </Text>
            )}
          </Pressable>
        ) : obra.link ? (
          <Text numberOfLines={1} style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            Onde: {obra.link}
          </Text>
        ) : null}
        {estaArquivada(obra) ? (
          <Text
            style={{
              alignSelf: "flex-start",
              fontFamily: familias.corpoBold,
              fontSize: tipografia.rotulo.tamanho,
              letterSpacing: tipografia.rotulo.espacamento,
              color: cor.ink,
              backgroundColor: cor.surface2,
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 4,
            }}
          >
            ARQUIVADA
          </Text>
        ) : null}
      </View>
      <BotaoFavorito
        nome={obra.name}
        favorita={obra.favorite}
        aoAlternar={aoFavoritar}
        tamanho={26}
      />
    </View>
  );
}

// ---------- o − fica à esquerda do número, e é menor que o + ----------
// Os dois são alvos de 48 dp, mas o + é o gesto de todo dia e o − é o de
// consertar. Dar a eles o mesmo peso visual faz a pessoa errar o que usa
// mais — e errar para baixo custa um capítulo de histórico.
// ---------- obra finalizada não mexe no capítulo ----------
// No lugar do − e do +, o número parado e o Reler — como o card da web. A
// trava de verdade mora no repositório; aqui é só não oferecer o que seria
// recusado.
function Contador({
  obra,
  aoMover,
  aoReler,
}: {
  obra: Obra;
  aoMover: (n: number) => void;
  aoReler: () => void;
}) {
  const { cor } = useTema();
  const tipo = tipoDe(obra);

  if (capTravado(obra)) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
        <View style={{ flex: 1 }}>
          <Text
            style={{ fontFamily: familias.marca, fontSize: 34, lineHeight: 40, color: cor.ink }}
          >
            {fmtChap(obra.chapter)}
          </Text>
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            {obra.lastChapter ? `de ${fmtChap(obra.lastChapter)} ${tipo.unidade}` : tipo.unidade} ·
            finalizada
          </Text>
        </View>
        <BotaoReler obra={obra} aoReler={aoReler} />
      </View>
    );
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
      <Pressable
        onPress={() => aoMover(-1)}
        disabled={obra.chapter <= 0}
        accessibilityRole="button"
        accessibilityState={{ disabled: obra.chapter <= 0 }}
        accessibilityLabel={`Voltar um ${tipo.unidadeLonga.toLowerCase()}`}
        style={{
          width: 48,
          height: 48,
          borderWidth: borda.padrao,
          borderColor: obra.chapter <= 0 ? cor.linha : cor.ink,
          borderRadius: raio.medio,
          overflow: "hidden",
        }}
      >
        {({ pressed }) => (
          <View
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              backgroundColor:
                obra.chapter <= 0 ? cor.disabledBg : pressed ? cor.surface2 : cor.surface,
            }}
          >
            <Text
              maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
              style={{
                fontFamily: familias.corpoBold,
                fontSize: 20,
                color: obra.chapter <= 0 ? cor.muted : cor.ink,
              }}
            >
              −
            </Text>
          </View>
        )}
      </Pressable>

      <View style={{ flex: 1, alignItems: "center" }}>
        <Text style={{ fontFamily: familias.marca, fontSize: 34, lineHeight: 40, color: cor.ink }}>
          {fmtChap(obra.chapter)}
        </Text>
        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          {obra.lastChapter ? `de ${fmtChap(obra.lastChapter)} ${tipo.unidade}` : tipo.unidade}
        </Text>
      </View>

      <BotaoMaisUm
        rotulo={`Avançar um ${tipo.unidadeLonga.toLowerCase()}`}
        aoTocar={() => aoMover(1)}
        larguraMinima={72}
        altura={48}
      />
    </View>
  );
}

// ---------- campo vazio apaga o total, e não grava zero ----------
// "0 capítulos no total" é uma obra que não existe. Quem limpa o campo está
// dizendo "não sei o total", que é nulo.
function CapituloFinal({ obra, aoMudar }: { obra: Obra; aoMudar: (n: number | null) => void }) {
  const { cor } = useTema();
  const tipo = tipoDe(obra);
  const [texto, setTexto] = useState(obra.lastChapter === null ? "" : String(obra.lastChapter));

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
      <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
        {tipo.rotuloTotal}
      </Text>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        onBlur={() => aoMudar(interpretarTotal(texto))}
        keyboardType="numeric"
        placeholder="—"
        placeholderTextColor={cor.muted}
        accessibilityLabel={tipo.rotuloTotal}
        style={{
          minWidth: 72,
          minHeight: 44,
          textAlign: "center",
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: cor.surface,
          fontFamily: familias.contador,
          fontSize: 16,
          color: cor.ink,
        }}
      />
    </View>
  );
}

function AtalhosDeVolumes({ obra, aoMover }: { obra: Obra; aoMover: (n: number) => void }) {
  const { cor } = useTema();
  if (capTravado(obra)) return null;
  const mapa = normalizarMapa(obra.volumes);
  if (mapa.length === 0) return null;
  const tipo = tipoDe(obra);
  const rotulo = rotuloDe(obra.tipo);

  return (
    <View
      style={{
        gap: espaco.respiro,
        borderTopWidth: borda.padrao,
        borderColor: cor.linha,
        paddingTop: espaco.apertado,
      }}
    >
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
        Terminei {rotulo.oUm}:
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
        {mapa.map((faixa) => {
          const concluida = obra.chapter >= faixa.ate;
          const delta = faixa.ate - obra.chapter;
          return (
            <Chip
              key={`${faixa.v}-${faixa.de}`}
              rotulo={String(faixa.v)}
              rotuloAcessivel={`Terminei ${rotulo.oUm} ${faixa.v}: ${tipo.unidadeLonga.toLowerCase()} ${faixa.ate}`}
              ativo={concluida}
              aoTocar={() => {
                if (delta !== 0) aoMover(delta);
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

function ChipDeStatus({
  nome,
  rotulo,
  ativo,
  travado,
  aoTocar,
}: {
  nome: NomeDeStatus;
  rotulo: string;
  ativo: boolean;
  travado: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  const corDoStatus = cor[tokensDeStatus[nome].cor];

  return (
    <Pressable
      onPress={aoTocar}
      disabled={travado}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo, disabled: travado }}
      style={{
        opacity: travado && !ativo ? 0.5 : 1,
        minHeight: 44,
        justifyContent: "center",
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        paddingHorizontal: espaco.folgado,
        backgroundColor: ativo ? corDoStatus : cor.surface,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: 13,
          color: ativo ? cor.sobreStatus : cor.ink,
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

function Historico({ dias, unidade }: { dias: DiaDeLeitura[]; unidade: string }) {
  const { cor } = useTema();

  if (dias.length === 0) {
    return (
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
        Nenhuma leitura registrada neste aparelho ainda.
      </Text>
    );
  }

  return (
    <Cartao discreto>
      {dias.map((d, i) => (
        <View
          key={d.dia}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: espaco.apertado,
            paddingHorizontal: espaco.padrao,
            paddingVertical: espaco.apertado,
            borderTopWidth: i > 0 ? borda.fina : 0,
            borderTopColor: cor.linha,
          }}
        >
          <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            {porExtenso(d.dia)}
          </Text>
          <Text style={{ fontFamily: familias.corpoSemibold, fontSize: 14, color: cor.ink }}>
            +{fmtChap(d.total)} {unidade}
          </Text>
        </View>
      ))}
    </Cartao>
  );
}

function BarraDeProgressoDaObra({ obra }: { obra: Obra }) {
  const { cor } = useTema();
  if (!obra.lastChapter || obra.lastChapter <= 0) return null;
  const pct = Math.round(Math.max(0, Math.min(1, obra.chapter / obra.lastChapter)) * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Progresso da obra"
      accessibilityValue={{ min: 0, max: 100, now: pct, text: `${pct}%` }}
      style={{
        height: 8,
        borderRadius: raio.pequeno,
        borderWidth: borda.fina,
        borderColor: cor.linha,
        backgroundColor: cor.surface2,
        overflow: "hidden",
      }}
    >
      <View
        testID="progresso-da-obra"
        style={{
          width: `${pct}%`,
          height: "100%",
          backgroundColor: cor[tokensDeStatus[obra.status].cor],
        }}
      />
    </View>
  );
}

function ArquivarEApagar({
  arquivada,
  aoArquivar,
  aoApagar,
}: {
  arquivada: boolean;
  aoArquivar: () => void;
  aoApagar: () => void;
}) {
  const { cor } = useTema();
  const { fontScale } = useWindowDimensions();
  const empilhar = fontScale >= 1.3;
  const botao = (
    rotulo: string,
    tinta: string,
    fundoApertado: string,
    aoTocar: () => void,
    dica?: string
  ) => (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityHint={dica}
      style={{
        flexGrow: 1,
        flexBasis: empilhar ? "auto" : 0,
        minHeight: ALTURA_DO_CONTROLE,
        borderWidth: borda.padrao,
        borderColor: tinta,
        borderRadius: raio.pequeno,
        overflow: "hidden",
      }}
    >
      {({ pressed }) => (
        <View
          style={{
            flex: 1,
            minHeight: ALTURA_DO_CONTROLE - borda.padrao * 2,
            paddingHorizontal: espaco.apertado,
            paddingVertical: espaco.apertado,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? fundoApertado : "transparent",
          }}
        >
          <Text
            style={{
              textAlign: "center",
              fontFamily: familias.corpoBold,
              fontSize: 14,
              color: tinta,
            }}
          >
            {rotulo}
          </Text>
        </View>
      )}
    </Pressable>
  );
  return (
    <View
      testID="arquivar-e-apagar"
      style={{
        marginTop: espaco.apertado,
        paddingTop: espaco.padrao,
        borderTopWidth: borda.fina,
        borderTopColor: cor.linha,
        flexDirection: empilhar ? "column" : "row",
        gap: espaco.apertado,
      }}
    >
      {botao(
        arquivada ? "Desarquivar obra" : "Arquivar obra",
        cor.ink,
        cor.surface2,
        aoArquivar,
        arquivada
          ? "Volta para a estante, a Home e o Ler"
          : "Sai da estante, da Home e do Ler, e continua guardada"
      )}
      {botao("Apagar obra", cor.red, cor.msgMineBg, aoApagar)}
    </View>
  );
}
