import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { BotaoQueroComecar } from "@/componentes/BotaoQueroComecar";
import { Capa } from "@/componentes/Capa";
import { FichaDaMidia, type EstadoDaFicha } from "@/componentes/FichaDaMidia";
import { IconeBusca } from "@/componentes/Icones";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import type { NotaDaComunidade } from "@/nucleo/comunidade";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import { chaveDaMidia, indiceDaEstante, nomeDoTipo } from "@/nucleo/vinculo";
import { fonteDaDescoberta } from "@/recursos/descobrir/contexto";
import {
  emAlta,
  ficha,
  notasDaComunidade,
  populares,
  type ItemDaDescoberta,
} from "@/recursos/descobrir/servico";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

// ---------- a Descobrir (Passo 9e, ADR 0031) ----------
// A aba "Em alta" da web, sem o "Para você" (fica para o 9g): a busca no
// catálogo, o que está em alta nesta semana, as populares de sempre e a
// ficha de cada mídia — com o mesmo botão em todo lugar, que adiciona na
// Fila ou leva à obra que já está na estante.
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

export default function Descobrir() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const semana = useSecao(buscarEmAlta);
  const sempre = useSecao(buscarPopulares);
  const [obras, setObras] = useState<Obra[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [aberta, setAberta] = useState<ItemDaDescoberta | null>(null);
  const [estadoDaFicha, setEstadoDaFicha] = useState<EstadoDaFicha>({ tipo: "carregando" });
  const [notas, setNotas] = useState<Record<string, NotaDaComunidade>>({});
  // A trava contra o toque dobrado mora aqui, por MÍDIA: dois toques
  // rápidos leem a estante antes de qualquer gravação, e os dois passariam
  // pela conferência de repetido.
  const adicionando = useRef(new Set<string>());

  // A estante muda fora daqui (a obra adicionada, a apagada no detalhe):
  // ao voltar à aba, o "Ver na estante" tem de estar certo.
  const lerEstante = useCallback(async () => {
    if (!userId) return [];
    const todas = await (await obterRepositorio()).todas(userId);
    setObras(todas);
    return todas;
  }, [userId]);
  useFocusEffect(
    useCallback(() => {
      lerEstante().catch((erro: unknown) => registrar.erro("não foi possível ler a estante", erro));
    }, [lerEstante])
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
    setAberta(item);
    void carregarFicha(item);
  };

  const abrirNaEstante = (obra: Obra) => {
    setAberta(null);
    router.push({ pathname: "/obra/[id]", params: { id: obra.id } });
  };

  // ---------- adicionar na Fila ----------
  // A obra nasce como na web: nome e capa da mídia, capítulo 0, status
  // Fila, e o vínculo — que aqui já existe, porque as duas listas só trazem
  // mídia do catálogo. A gravação é local e entra na fila de sync, então
  // funciona sem rede.
  const adicionar = async (item: ItemDaDescoberta) => {
    if (!userId) return;
    const chave = chaveDaMidia(item);
    if (!chave || adicionando.current.has(chave)) return;
    adicionando.current.add(chave);
    try {
      // A estante pode ter mudado desde a última leitura: confere de novo.
      if (indiceDaEstante(await lerEstante()).obraDe(item)) return;
      const repo = await obterRepositorio();
      await repo.adicionar(userId, {
        name: item.titulo,
        tipo: nomeDoTipo(item.tipo),
        status: "comecar",
        coverUrl: item.capa_url,
        midiaId: item.midia_id,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setAviso(`"${item.titulo}" entrou na Fila.`);
      await lerEstante();
    } catch (erro) {
      registrar.erro("não foi possível adicionar da Descobrir", erro);
      setAviso("Não foi possível adicionar a obra. Tente de novo.");
    } finally {
      adicionando.current.delete(chave);
    }
  };

  const botao = (item: ItemDaDescoberta) => {
    const obra = indice.obraDe(item);
    return (
      <BotaoQueroComecar
        titulo={item.titulo}
        naEstante={Boolean(obra)}
        aoAdicionar={() => adicionar(item)}
        aoAbrir={() => obra && abrirNaEstante(obra)}
      />
    );
  };

  const obraDaFicha = aberta ? indice.obraDe(aberta) : null;
  const textoMenor = { fontSize: tipografia.meta.tamanho, color: cor.muted } as const;

  return (
    <Tela titulo="Descobrir">
      {aviso ? <AvisoComDesfazer texto={aviso} aoFechar={() => setAviso(null)} /> : null}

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
          paddingHorizontal: espaco.padrao,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pilula,
          backgroundColor: cor.surface,
        }}
      >
        <IconeBusca tamanho={18} cor={cor.muted} />
        <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.muted }}>
          Procurar mangá, anime, série, filme, livro…
        </Text>
      </Pressable>

      <TituloDeSecao>Em alta esta semana</TituloDeSecao>
      {semana.secao.estado === "pronta" && semana.secao.itens.length > 0 ? (
        <View style={{ gap: espaco.apertado }}>
          {semana.secao.itens.map((m) => (
            <View
              key={m.midia_id}
              style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}
            >
              {/* Dois alvos irmãos, e nunca um dentro do outro: o corpo abre
                  a ficha, o botão do fim adiciona. */}
              <Pressable
                onPress={() => abrirFicha(m)}
                accessibilityRole="button"
                accessibilityLabel={`Ver a ficha de ${m.titulo}`}
                style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espaco.padrao }}
              >
                <Capa url={m.capa_url} nome={m.titulo} largura={44} altura={60} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    numberOfLines={2}
                    style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
                  >
                    {m.titulo}
                  </Text>
                  <Text style={textoMenor}>
                    {m.n_pessoas} {m.n_pessoas === 1 ? "pessoa" : "pessoas"} esta semana ·{" "}
                    {tipoDe(m).label}
                  </Text>
                </View>
              </Pressable>
              {botao(m)}
            </View>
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
            <View style={{ gap: espaco.respiro }}>
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}>
                Ainda sem nada em alta
              </Text>
              <Text style={textoMenor}>
                Quando três ou mais pessoas mexerem na mesma obra numa semana, ela aparece aqui.
              </Text>
            </View>
          }
        />
      )}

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
              contentContainerStyle={{ gap: espaco.padrao, paddingVertical: espaco.respiro }}
            >
              {sempre.secao.itens.map((m) => (
                <View key={m.midia_id} style={{ width: 112, gap: espaco.respiro }}>
                  <Pressable
                    onPress={() => abrirFicha(m)}
                    accessibilityRole="button"
                    accessibilityLabel={`Ver a ficha de ${m.titulo}`}
                    style={{ gap: 2 }}
                  >
                    <Capa url={m.capa_url} nome={m.titulo} largura={112} altura={168} />
                    <Text
                      numberOfLines={2}
                      style={{
                        fontFamily: familias.corpoBold,
                        fontSize: 13,
                        color: cor.ink,
                        minHeight: 34,
                      }}
                    >
                      {m.titulo}
                    </Text>
                    {/* Duas linhas curtas, que nunca quebram feio. */}
                    <Text style={{ ...textoMenor, fontSize: 12 }}>
                      {m.n_pessoas} {m.n_pessoas === 1 ? "pessoa tem" : "pessoas têm"}
                    </Text>
                    {m.total !== null ? (
                      <Text style={{ ...textoMenor, fontSize: 12, fontFamily: familias.contador }}>
                        {fmtChap(m.total)} {tipoDe(m).unidade}
                      </Text>
                    ) : null}
                  </Pressable>
                  {botao(m)}
                </View>
              ))}
            </ScrollView>
          ) : (
            <EstadoDaSecao secao={sempre.secao} oQue="as populares" aoTentar={sempre.recarregar} />
          )}
        </>
      )}

      {aberta ? (
        <FichaDaMidia
          key={aberta.midia_id}
          item={aberta}
          estado={estadoDaFicha}
          nota={notas[aberta.midia_id] ?? null}
          minhaNota={obraDaFicha?.rating ?? null}
          naEstante={Boolean(obraDaFicha)}
          aoTentar={() => void carregarFicha(aberta)}
          aoAdicionar={() => adicionar(aberta)}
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
  if (secao.estado === "carregando") return <Text style={texto}>carregando {oQue}…</Text>;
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
          <Text style={{ fontFamily: familias.corpoExtrabold, color: cor.ink }}>
            Tentar novamente
          </Text>
        </Pressable>
      </View>
    );
  }
  return <>{vazio ?? null}</>;
}
