import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { sincronizarAgora } from "@/sync/useSincronizacao";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { BotaoQueroComecar } from "@/componentes/BotaoQueroComecar";
import { Capa } from "@/componentes/Capa";
import { FichaDaMidia, type EstadoDaFicha } from "@/componentes/FichaDaMidia";
import { IconeBusca } from "@/componentes/Icones";
import { CaixaVazia, LinhaEmoldurada } from "@/componentes/Moldura";
import { ParaVoce, type Aviso } from "@/componentes/ParaVoce";
import { Cartao } from "@/componentes/Cartao";
import { Esqueleto } from "@/componentes/Esqueleto";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import type { NotaDaComunidade } from "@/nucleo/comunidade";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import { chaveDaMidia, indiceDaEstante, nomeDoTipo } from "@/nucleo/vinculo";
import { fonteDaDescoberta, fontesDoParaVoce } from "@/recursos/descobrir/contexto";
import type { Item } from "@/recursos/descobrir/paraVoce";
import {
  emAlta,
  ficha,
  fichaDaSugestao,
  notasDaComunidade,
  populares,
  vincular,
  type ItemDaDescoberta,
} from "@/recursos/descobrir/servico";
import { ouvirEstante, versaoDaEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

// ---------- a Descobrir (Passos 9e e 9g, ADRs 0031 e 0033) ----------
// A aba "Em alta" da web: a busca no catálogo, o que está em alta nesta
// semana, as recomendadas para você, as populares de sempre e a ficha de
// cada mídia — com o mesmo botão em todo lugar, que adiciona na Fila ou leva
// à obra que já está na estante.
//
// Cada lista responde por si: a semana carregando, vazia ou quebrada não
// mexe na tira das populares, e vice-versa. A aba com metade do conteúdo
// é melhor que a aba vazia.
type Secao =
  { estado: "carregando" } | { estado: "erro" } | { estado: "pronta"; itens: ItemDaDescoberta[] };

function useSecao(buscar: () => Promise<ItemDaDescoberta[]>) {
  const [secao, setSecao] = useState<Secao>({ estado: "carregando" });
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let viva = true;
    buscar().then(
      (itens) => viva && setSecao({ estado: "pronta", itens }),
      (erro: unknown) => {
        registrar.aviso("a Descobrir não carregou uma lista", erro);
        if (viva) setSecao({ estado: "erro" });
      }
    );
    return () => {
      viva = false;
    };
  }, [buscar, tentativa]);
  const recarregar = useCallback(() => {
    setSecao({ estado: "carregando" });
    setTentativa((n) => n + 1);
  }, []);
  return { secao, recarregar };
}

const buscarEmAlta = () => emAlta(fonteDaDescoberta());
const buscarPopulares = () => populares(fonteDaDescoberta());

// O que se adiciona: a mídia de uma lista do banco (já vinculada) ou uma
// sugestão do catálogo, que se vincula na hora (o `adicionarDoCatalogo` da
// web).
type ParaAdicionar = {
  titulo: string;
  capa_url: string | null;
  tipo: string;
  midia_id: string | null;
  sugestao?: Item["sug"];
};

const daLista = (item: ItemDaDescoberta): ParaAdicionar => ({
  titulo: item.titulo,
  capa_url: item.capa_url,
  tipo: item.tipo,
  midia_id: item.midia_id,
});
const daSugestao = ({ sug, tipo }: Item): ParaAdicionar => ({
  titulo: sug.titulo,
  capa_url: sug.capa,
  tipo,
  midia_id: null,
  sugestao: sug,
});

// A ficha aberta: de uma lista (consulta o banco) ou de uma sugestão (chega
// pronta, com a nota do AniList).
type Aberta = { de: "lista"; item: ItemDaDescoberta } | { de: "sugestao"; item: Item };

export default function Descobrir() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const semana = useSecao(buscarEmAlta);
  const sempre = useSecao(buscarPopulares);
  const [obras, setObras] = useState<Obra[]>([]);
  // A estante ainda não lida não é estante vazia (ver `useParaVoce`).
  const [estanteLida, setEstanteLida] = useState(false);
  // E a que FALHOU também não é estante "chegando": sem isto, as
  // Recomendadas ficavam em "carregando" para sempre (ADR 0063).
  const [estanteFalhou, setEstanteFalhou] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const fontes = useMemo(() => fontesDoParaVoce(), []);
  const [estadoDaFicha, setEstadoDaFicha] = useState<EstadoDaFicha>({ tipo: "carregando" });
  const [notas, setNotas] = useState<Record<string, NotaDaComunidade>>({});
  // A trava contra o toque dobrado mora aqui, por MÍDIA: dois toques
  // rápidos leem a estante antes de qualquer gravação, e os dois passariam
  // pela conferência de repetido.
  const adicionando = useRef(new Set<string>());

  const [focada, setFocada] = useState(true);
  const versaoLidaRef = useRef<{ userId: string; versao: number } | null>(null);

  // A estante muda fora daqui (a obra adicionada, a apagada no detalhe):
  // ao voltar à aba, o "Ver na estante" tem de estar certo.
  const lerEstante = useCallback(async () => {
    if (!userId) return [];
    versaoLidaRef.current = { userId, versao: versaoDaEstante(userId) };
    const todas = await (await obterRepositorio()).todas(userId);
    setObras(todas);
    setEstanteLida(true);
    setEstanteFalhou(false);
    return todas;
  }, [userId]);
  const releitura = useCallback(() => {
    lerEstante().catch((erro: unknown) => {
      registrar.erro("não foi possível ler a estante", erro);
      setEstanteFalhou(true);
    });
  }, [lerEstante]);
  useFocusEffect(
    useCallback(() => {
      setFocada(true);
      if (userId) {
        const v = versaoDaEstante(userId);
        if (versaoLidaRef.current?.userId !== userId || versaoLidaRef.current.versao !== v) {
          releitura();
        }
      }
      return () => setFocada(false);
    }, [releitura, userId])
  );
  // Puxar: sincroniza, refaz o Em alta e as Populares e relê a estante (o Para
  // você sai dela).
  const recarregarSemana = semana.recarregar;
  const recarregarSempre = sempre.recarregar;
  const atualizar = useCallback(async () => {
    await sincronizarAgora();
    recarregarSemana();
    recarregarSempre();
    await lerEstante();
  }, [recarregarSemana, recarregarSempre, lerEstante]);
  // A descida da estante grava em segundo plano: quem acabou de entrar vê as
  // recomendações refeitas quando as obras chegam.
  useEffect(
    () =>
      ouvirEstante((dono) => {
        if (dono === userId) releitura();
      }),
    [releitura, userId]
  );

  const indice = useMemo(() => indiceDaEstante(obras), [obras]);

  const carregarFicha = useCallback(async (item: ItemDaDescoberta) => {
    setEstadoDaFicha({ tipo: "carregando" });
    const fonte = fonteDaDescoberta();
    try {
      setEstadoDaFicha({ tipo: "pronta", ficha: await ficha(fonte, item.midia_id) });
    } catch (erro) {
      registrar.aviso("a ficha não carregou", erro);
      setEstadoDaFicha({ tipo: "falhou" });
    }
    // A nota dos outros é enfeite: falhar não estraga a ficha.
    notasDaComunidade(fonte, [item.midia_id]).then(
      (novas) => setNotas((atuais) => ({ ...atuais, ...novas })),
      (erro: unknown) => registrar.aviso("a nota da comunidade não carregou", erro)
    );
  }, []);

  const abrirFicha = (item: ItemDaDescoberta) => {
    void Haptics.selectionAsync();
    setAberta({ de: "lista", item });
    void carregarFicha(item);
  };
  const abrirFichaDaSugestao = (item: Item) => {
    void Haptics.selectionAsync();
    setAberta({ de: "sugestao", item });
  };

  const abrirNaEstante = (obra: Obra) => {
    setAberta(null);
    router.push({ pathname: "/obra/[id]", params: { id: obra.id } });
  };

  // ---------- adicionar na Fila ----------
  // A obra nasce como na web: nome e capa da mídia, capítulo 0, status
  // Fila, e o vínculo. As listas do banco já trazem o vínculo; a sugestão
  // do "Para você" o busca agora (até oito segundos, e falhar não impede de
  // salvar — vínculo é enfeite). A gravação é local e entra na fila de
  // sync, então funciona sem rede.
  const adicionar = async (midia: ParaAdicionar) => {
    if (!userId) return;
    const chave = chaveDaMidia(midia);
    if (!chave || adicionando.current.has(chave)) return;
    // A trava vem ANTES do vínculo: é a janela mais larga para um segundo
    // toque.
    adicionando.current.add(chave);
    const travas = [chave];
    try {
      // A estante pode ter mudado desde a última leitura: confere de novo.
      if (indiceDaEstante(await lerEstante()).obraDe(midia)) return;
      const midiaId =
        midia.midia_id ??
        (midia.sugestao ? await vincular(fonteDaDescoberta(), midia.sugestao, midia.tipo) : null);
      if (midiaId && midiaId !== chave) {
        // O id pode revelar uma obra já salva com outro nome, ou um toque
        // em curso pela outra porta.
        if (adicionando.current.has(midiaId)) return;
        adicionando.current.add(midiaId);
        travas.push(midiaId);
        if (indiceDaEstante(await lerEstante()).obraDe({ ...midia, midia_id: midiaId })) return;
      }
      const repo = await obterRepositorio();
      await repo.adicionar(userId, {
        name: midia.titulo,
        tipo: nomeDoTipo(midia.tipo),
        status: "comecar",
        coverUrl: midia.capa_url,
        midiaId,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setAviso({ texto: `"${midia.titulo}" entrou na Fila.` });
      await lerEstante();
    } catch (erro) {
      registrar.erro("não foi possível adicionar da Descobrir", erro);
      setAviso({ texto: "Não foi possível adicionar a obra. Tente de novo." });
    } finally {
      for (const t of travas) adicionando.current.delete(t);
    }
  };

  const botao = (item: ItemDaDescoberta) => {
    const obra = indice.obraDe(item);
    return (
      <BotaoQueroComecar
        titulo={item.titulo}
        naEstante={Boolean(obra)}
        aoAdicionar={() => adicionar(daLista(item))}
        aoAbrir={() => obra && abrirNaEstante(obra)}
      />
    );
  };

  const obraDaFicha = !aberta
    ? null
    : aberta.de === "lista"
      ? indice.obraDe(aberta.item)
      : indice.obraDe({ titulo: aberta.item.sug.titulo, tipo: aberta.item.tipo });
  const textoMenor = { fontSize: tipografia.meta.tamanho, color: cor.muted } as const;

  return (
    <Tela titulo="Descobrir" naAba ativa={focada} aoAtualizar={atualizar}>
      {aviso ? (
        <AvisoComDesfazer
          // a chave troca o aviso inteiro: um novo não herda o tempo do velho
          key={aviso.texto}
          texto={aviso.texto}
          aoDesfazer={aviso.aoDesfazer}
          aoFechar={() => setAviso(null)}
        />
      ) : null}

      {/* ---------- a busca vem primeiro ----------
          É a mesma do "Nova obra": procura no catálogo, e escolher uma
          sugestão já vincula a obra a ele. */}
      <Pressable
        onPress={() => router.push("/obra/nova")}
        accessibilityRole="button"
        accessibilityLabel="Procurar uma obra no catálogo"
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: espaco.apertado,
          minHeight: 48,
          paddingLeft: 14,
          paddingRight: espaco.padrao,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.medio,
          backgroundColor: cor.surface,
        }}
      >
        <IconeBusca tamanho={18} cor={cor.muted} />
        {/* Uma linha só: quebrada em duas, a dica parecia um campo
            torto (primeiro APK, Passo 16a). */}
        <Text
          numberOfLines={1}
          style={{ flexShrink: 1, fontSize: tipografia.corpo.tamanho, color: cor.muted }}
        >
          Buscar mangá, anime, filme…
        </Text>
      </Pressable>

      <TituloDeSecao>Em alta esta semana</TituloDeSecao>
      {semana.secao.estado === "pronta" && semana.secao.itens.length > 0 ? (
        <View style={{ gap: espaco.apertado }}>
          {semana.secao.itens.map((m) => (
            <LinhaEmoldurada key={m.midia_id}>
              {/* Dois alvos irmãos, e nunca um dentro do outro: o corpo abre
                  a ficha, o botão do fim adiciona. */}
              <Pressable
                onPress={() => abrirFicha(m)}
                accessibilityRole="button"
                accessibilityLabel={`Ver a ficha de ${m.titulo}`}
                style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espaco.padrao }}
              >
                <Capa url={m.capa_url} nome={m.titulo} largura={56} altura={84} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    numberOfLines={2}
                    style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
                  >
                    {m.titulo}
                  </Text>
                  {/* Uma linha, como no site: o número e o tipo não
                      empurram a altura da linha. */}
                  <Text numberOfLines={1} style={{ ...textoMenor, fontFamily: familias.corpo }}>
                    {m.n_pessoas} {m.n_pessoas === 1 ? "pessoa" : "pessoas"} esta semana ·{" "}
                    {tipoDe(m).label}
                  </Text>
                </View>
              </Pressable>
              {botao(m)}
            </LinhaEmoldurada>
          ))}
        </View>
      ) : (
        <EstadoDaSecao
          secao={semana.secao}
          oQue="o que está em alta"
          aoTentar={semana.recarregar}
          vazio={
            // A semana vazia é o normal num app pequeno: o texto diz o que
            // falta ACONTECER, e aponta o que continua havendo na tela.
            <CaixaVazia
              compacta
              titulo="Ainda sem nada em alta"
              texto="Aparece quando três pessoas mexem na mesma obra na semana."
            />
          }
        />
      )}

      {/* ---------- "Para você" fica ENTRE as duas listas ----------
          Depois da semana, que é o assunto do momento, e antes das
          populares, que são a lista de sempre. A `key` é a conta: as
          preferências são lidas na montagem. */}
      {userId ? (
        <ParaVoce
          key={userId}
          userId={userId}
          obras={obras}
          esperandoEstante={!estanteLida}
          estanteFalhou={estanteFalhou}
          aoTentarDeNovo={releitura}
          fontes={fontes}
          aoAdicionar={(item) => adicionar(daSugestao(item))}
          aoAbrirFicha={abrirFichaDaSugestao}
          avisar={setAviso}
        />
      ) : null}

      {sempre.secao.estado === "pronta" && sempre.secao.itens.length === 0 ? null : (
        <>
          <TituloDeSecao>Populares de sempre</TituloDeSecao>
          {/* O subtítulo diz o número que ordena a lista: sem ele, a tira
              pareceria uma seleção de alguém. */}
          <Text style={textoMenor}>As dez obras que mais aparecem nas estantes.</Text>
          {sempre.secao.estado === "pronta" ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              accessibilityLabel="As obras mais populares de sempre"
              // A tira corre até a borda da tela, como o carrossel do Steely:
              // o cartão cortado na direita diz que ainda há mais para o lado.
              style={{ marginHorizontal: -espaco.margem }}
              contentContainerStyle={{
                gap: espaco.padrao,
                paddingVertical: espaco.respiro,
                paddingHorizontal: espaco.margem,
              }}
            >
              {sempre.secao.itens.map((m, posicao) => (
                <CartaoPopular
                  key={m.midia_id}
                  item={m}
                  posicao={posicao + 1}
                  aoAbrir={() => abrirFicha(m)}
                  botao={botao(m)}
                />
              ))}
            </ScrollView>
          ) : (
            <EstadoDaSecao secao={sempre.secao} oQue="as populares" aoTentar={sempre.recarregar} />
          )}
        </>
      )}

      {aberta?.de === "lista" ? (
        <FichaDaMidia
          key={aberta.item.midia_id}
          item={aberta.item}
          estado={estadoDaFicha}
          nota={notas[aberta.item.midia_id] ?? null}
          minhaNota={obraDaFicha?.rating ?? null}
          naEstante={Boolean(obraDaFicha)}
          aoTentar={() => void carregarFicha(aberta.item)}
          aoAdicionar={() => adicionar(daLista(aberta.item))}
          aoAbrirNaEstante={() => obraDaFicha && abrirNaEstante(obraDaFicha)}
          aoFechar={() => setAberta(null)}
        />
      ) : null}
      {aberta?.de === "sugestao" ? (
        <FichaDaMidia
          key={`${aberta.item.tipo}:${aberta.item.sug.id}`}
          item={{
            titulo: aberta.item.sug.titulo,
            capa_url: aberta.item.sug.capa,
            tipo: aberta.item.tipo,
          }}
          estado={{ tipo: "pronta", ficha: fichaDaSugestao(aberta.item.sug, aberta.item.tipo) }}
          nota={null}
          notaExterna={
            aberta.item.sug.nota && aberta.item.sug.nota > 0
              ? { valor: aberta.item.sug.nota, fonte: "AniList" }
              : null
          }
          minhaNota={obraDaFicha?.rating ?? null}
          naEstante={Boolean(obraDaFicha)}
          aoTentar={() => {}}
          aoAdicionar={() => adicionar(daSugestao(aberta.item))}
          aoAbrirNaEstante={() => obraDaFicha && abrirNaEstante(obraDaFicha)}
          aoFechar={() => setAberta(null)}
        />
      ) : null}
    </Tela>
  );
}

// O `EstadoDaSecao` da web: carregando, quebrada (com "Tentar novamente")
// ou vazia — cada uma com a frase que cabe.
function EstadoDaSecao({
  secao,
  oQue,
  aoTentar,
  vazio,
}: {
  secao: Secao;
  oQue: string;
  aoTentar: () => void;
  vazio?: React.ReactNode;
}) {
  const { cor } = useTema();
  const texto = { fontSize: tipografia.meta.tamanho, color: cor.muted } as const;
  if (secao.estado === "carregando") {
    return (
      <View
        accessibilityLabel={`Carregando ${oQue}`}
        style={{ flexDirection: "row", gap: espaco.padrao }}
      >
        <Esqueleto largura={LARGURA_DO_POPULAR} altura={210} arredondamento={raio.medio} />
        <Esqueleto largura={LARGURA_DO_POPULAR} altura={210} arredondamento={raio.medio} />
        <Esqueleto largura={LARGURA_DO_POPULAR} altura={210} arredondamento={raio.medio} />
      </View>
    );
  }
  if (secao.estado === "erro") {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <Text style={[texto, { flex: 1 }]}>Não foi possível carregar {oQue}.</Text>
        <Pressable
          onPress={aoTentar}
          accessibilityRole="button"
          accessibilityLabel={`Tentar carregar ${oQue} de novo`}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ fontFamily: familias.corpoBold, color: cor.ink }}>Tentar novamente</Text>
        </Pressable>
      </View>
    );
  }
  return <>{vazio ?? null}</>;
}

// ---------- o cartão das Populares (Passo 16c, ADR 0058) ----------
// O `.popular-card` do site: a capa, o nome e o botão num cartão (o do
// Steely desde a ADR 0062), e a posição no canto da capa — é ela que faz
// a tira se ler como um ranking, e não como um punhado de capas. O botão
// fica colado no pé: nome de uma, duas ou três linhas, os botões alinham.
// A posição não existe para o leitor de tela: a ordem da lista já a diz.
const LARGURA_DO_POPULAR = 140;
const CAPA_DO_POPULAR = LARGURA_DO_POPULAR - 2 * borda.padrao - 2 * 7;

function CartaoPopular({
  item,
  posicao,
  aoAbrir,
  botao,
}: {
  item: ItemDaDescoberta;
  posicao: number;
  aoAbrir: () => void;
  botao: React.ReactNode;
}) {
  const { cor } = useTema();
  const textoMenor = {
    fontSize: tipografia.meta.tamanho,
    fontFamily: familias.corpo,
    color: cor.muted,
  } as const;
  return (
    <Cartao arredondamento={raio.medio} style={{ width: LARGURA_DO_POPULAR, alignSelf: "stretch" }}>
      <View style={{ flexGrow: 1, padding: 7, gap: espaco.apertado }}>
        <Pressable
          onPress={aoAbrir}
          accessibilityRole="button"
          accessibilityLabel={`Ver a ficha de ${item.titulo}`}
          style={{ gap: 3 }}
        >
          <View>
            <Capa
              url={item.capa_url}
              nome={item.titulo}
              largura={CAPA_DO_POPULAR}
              altura={Math.round(CAPA_DO_POPULAR * 1.5)}
            />
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                position: "absolute",
                left: 0,
                bottom: 0,
                minWidth: 26,
                paddingHorizontal: 6,
                paddingVertical: 1,
                backgroundColor: cor.red,
                borderTopRightRadius: raio.medio,
                borderBottomLeftRadius: raio.medio,
                alignItems: "center",
              }}
            >
              <Text
                style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.sobreRed }}
              >
                {posicao}
              </Text>
            </View>
          </View>
          <Text
            numberOfLines={2}
            style={{
              fontFamily: familias.corpoBold,
              fontSize: 15,
              lineHeight: 18,
              color: cor.ink,
              minHeight: 36,
              marginTop: espaco.respiro,
            }}
          >
            {item.titulo}
          </Text>
          <Text numberOfLines={1} style={textoMenor}>
            {item.n_pessoas} {item.n_pessoas === 1 ? "pessoa tem" : "pessoas têm"}
          </Text>
          {item.total !== null ? (
            <Text numberOfLines={1} style={textoMenor}>
              {fmtChap(item.total)} {tipoDe(item).unidade}
            </Text>
          ) : null}
        </Pressable>
        <View style={{ flex: 1 }} />
        {botao}
      </View>
    </Cartao>
  );
}
