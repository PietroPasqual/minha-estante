import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { BotaoQueroComecar } from "@/componentes/BotaoQueroComecar";
import { Capa } from "@/componentes/Capa";
import { Cartao } from "@/componentes/Cartao";
import { BotaoDoCartao } from "@/componentes/CartoesDoPerfil";
import { Esqueleto } from "@/componentes/Esqueleto";
import { IconeTipo } from "@/componentes/Icones";
import { LinhaEmoldurada } from "@/componentes/Moldura";
import { TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import {
  GENEROS_PARA_COMECAR,
  QUANTOS_GENEROS,
  prepararPreferencias,
  type ObraDoGosto,
  type Preferencias,
} from "@/nucleo/gostos";
import { TIPOS, tipoDe, type NomeDeTipo } from "@/nucleo/tipos";
import type { FontesDoParaVoce, Item } from "@/recursos/descobrir/paraVoce";
import { gravarNaConta, lerDaConta } from "@/recursos/descobrir/preferencias";
import { useParaVoce } from "@/recursos/descobrir/useParaVoce";
import { registrar } from "@/seguranca/logger";

// ---------- "Recomendadas" (Passo 9g, ADR 0033) ----------
// O `ParaVoce.jsx` da web: a única lista da Descobrir que fala de VOCÊ. Lê
// a estante e diz, em cada card, a regra que o trouxe — e quando não há
// base, DIZ que não há, e convida a escolher gêneros.
export type Aviso = { texto: string; aoDesfazer?: () => void };

export function ParaVoce({
  userId,
  obras,
  esperandoEstante,
  estanteFalhou = false,
  aoTentarDeNovo,
  fontes,
  aoAdicionar,
  aoAbrirFicha,
  avisar,
}: {
  userId: string;
  obras: readonly ObraDoGosto[];
  esperandoEstante: boolean;
  // A leitura da estante falhou: a seção diz isso, em vez de "carregando"
  // para sempre (ADR 0063).
  estanteFalhou?: boolean;
  aoTentarDeNovo?: () => void;
  fontes: FontesDoParaVoce;
  aoAdicionar: (item: Item) => Promise<void>;
  aoAbrirFicha: (item: Item) => void;
  avisar: (aviso: Aviso) => void;
}) {
  const { cor } = useTema();
  // Lidas uma vez por conta (a tela monta isto com `key` = conta). Até lá,
  // a seção espera como espera a estante: decidir sobre "nada escolhido"
  // antes de ler seria mostrar o convite a quem já escolheu.
  const [prefs, setPrefs] = useState<Preferencias | null>(null);
  useEffect(() => {
    let viva = true;
    void lerDaConta(userId).then((lidas) => {
      if (viva) setPrefs(lidas);
    });
    return () => {
      viva = false;
    };
  }, [userId]);

  // O filtro é NA TELA: os tipos já chegaram todos juntos.
  const [filtroTipo, setFiltroTipo] = useState<NomeDeTipo | null>(null);

  const vazio = useMemo<readonly string[]>(() => [], []);
  const r = useParaVoce({
    obras,
    escolhidos: prefs?.generos ?? vazio,
    dispensadas: prefs?.dispensadas ?? vazio,
    filtroTipo,
    esperandoEstante: esperandoEstante || prefs === null,
    fontes,
  });

  // ---------- guardar, e só então dizer que guardou ----------
  // A tela muda na hora; se a gravação falhar, volta, e o aviso diz isso —
  // "não aparece mais aqui" só depois que o aparelho confirmou. Devolve o
  // que ficou guardado (ou `null`), para o "Desfazer" partir dele.
  const guardar = async (
    antes: Preferencias,
    mudanca: Partial<Preferencias>
  ): Promise<Preferencias | null> => {
    const depois = prepararPreferencias({ ...antes, ...mudanca });
    setPrefs(depois);
    try {
      await gravarNaConta(userId, depois);
      return depois;
    } catch (erro) {
      registrar.erro("não deu para guardar as preferências da descoberta", erro);
      setPrefs(antes);
      avisar({ texto: "Não foi possível guardar isso no aparelho. Tente de novo." });
      return null;
    }
  };

  // ---------- desfazer, e não "tem certeza?" ----------
  const dispensar = async (item: Item) => {
    if (!prefs) return;
    const id = String(item.sug.id);
    const depois = await guardar(prefs, { dispensadas: [...prefs.dispensadas, id] });
    if (!depois) return;
    avisar({
      texto: `"${item.sug.titulo}" não aparece mais aqui.`,
      aoDesfazer: () =>
        void guardar(depois, { dispensadas: depois.dispensadas.filter((d) => d !== id) }),
    });
  };

  const alternarGenero = (g: string) => {
    if (!prefs) return;
    const atual = prefs.generos;
    const generos = atual.includes(g) ? atual.filter((x) => x !== g) : [...atual, g];
    // Os dois MAIS RECENTES: quem marca um terceiro troca o mais antigo.
    void guardar(prefs, { generos: generos.slice(-QUANTOS_GENEROS) });
  };

  const textoMenor = { fontSize: tipografia.meta.tamanho, color: cor.muted } as const;
  const escolhidos = prefs?.generos ?? [];
  // Os mesmos chips no convite e no pé da lista de quem escolheu à mão. O
  // título da seção, logo acima, diz para que servem.
  const chips = () => (
    <View
      style={{ flexDirection: "row", flexWrap: "wrap", columnGap: espaco.apertado, rowGap: 10 }}
    >
      {GENEROS_PARA_COMECAR.map((g) => (
        <ChipLeve
          key={g}
          rotulo={g}
          ativo={escolhidos.includes(g)}
          aoTocar={() => alternarGenero(g)}
        />
      ))}
    </View>
  );

  // ---------- a estante não pôde ser lida ----------
  // Sem a estante, as sugestões repetiriam o que a pessoa já tem. A seção
  // diz o que houve e deixa tentar de novo (ADR 0063).
  if (estanteFalhou) {
    return (
      <View style={{ gap: espaco.apertado }}>
        <TituloDeSecao>Recomendadas</TituloDeSecao>
        <Text accessibilityRole="alert" style={textoMenor}>
          Não foi possível ler a sua estante neste aparelho, e sem ela as sugestões repetiriam o que
          você já tem.
        </Text>
        {aoTentarDeNovo ? <BotaoDoCartao rotulo="Tentar de novo" aoTocar={aoTentarDeNovo} /> : null}
      </View>
    );
  }

  // ---------- a estante (ou a gaveta) ainda não chegou ----------
  if (esperandoEstante || prefs === null) {
    return (
      <View style={{ gap: espaco.apertado }}>
        <TituloDeSecao>Recomendadas</TituloDeSecao>
        <Text style={textoMenor}>carregando as sugestões…</Text>
        {[0, 1].map((i) => (
          <View
            key={i}
            testID={`esqueleto-da-sugestao-${i}`}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <LinhaEmoldurada alinhar="flex-start">
              <Esqueleto largura={56} altura={84} arredondamento={raio.pequeno} />
              <View style={{ flex: 1, gap: espaco.apertado, paddingTop: espaco.respiro }}>
                <Esqueleto largura="80%" altura={16} arredondamento={raio.pequeno} />
                <Esqueleto largura="50%" altura={12} arredondamento={raio.pequeno} />
              </View>
              <Esqueleto largura={72} altura={44} arredondamento={raio.medio} />
            </LinhaEmoldurada>
          </View>
        ))}
      </View>
    );
  }

  // ---------- sem base: a seção convida, e não se chama "Recomendadas" ----------
  // Uma lista escolhida por ninguém não é recomendação nenhuma. "Dá para
  // pular", e não "veja as populares abaixo": a tira de baixo pode estar
  // vazia.
  if (!r.podeRecomendar) {
    return (
      <View style={{ gap: espaco.apertado }}>
        <TituloDeSecao>O que você quer ver por aqui?</TituloDeSecao>
        <Cartao discreto>
          <View
            testID="convite-do-para-voce"
            style={{ padding: espaco.padrao, gap: espaco.padrao }}
          >
            <Text style={textoMenor}>
              Escolha até {QUANTOS_GENEROS} gêneros e a lista aparece aqui. Dá para pular: nada mais
              nesta tela depende disso.
            </Text>
            {chips()}
          </View>
        </Cartao>
      </View>
    );
  }

  // "mangá/manhwa, anime e livro": vírgula entre os do meio, um "e" no fim.
  const nomes = r.tipos.map((t) => tipoDe({ tipo: t }).label.toLowerCase());
  const rotuloTipos =
    nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}` : nomes[0];
  const filtroAtivo = filtroTipo && r.tipos.includes(filtroTipo) ? filtroTipo : null;

  // ---------- e quando não houve o que perguntar, ela DIZ isso ----------
  // Em tipo NENHUM: aqui "Trocar" seria um botão morto.
  const nadaAPerguntar = r.tipos.length > 0 && r.tipos.every((t) => r.tiposSemPergunta.includes(t));
  const semPergunta = filtroAtivo ? r.tiposSemPergunta.includes(filtroAtivo) : nadaAPerguntar;
  const rotuloSemPergunta = filtroAtivo
    ? tipoDe({ tipo: filtroAtivo }).label.toLowerCase()
    : rotuloTipos;

  // A mesma frase seis vezes não é ênfase, é ruído: quando todos os cards
  // vêm da mesma regra, ela é dita uma vez, em cima.
  const motivos = [...new Set(r.itens.map((i) => i.motivo))];
  const motivoUnico = motivos.length === 1 ? (motivos[0] ?? null) : null;

  const botaoDeTexto = (rotulo: string, aoTocar: () => void, rotuloAcessivel?: string) => (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? rotulo}
      style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
    >
      <Text style={{ fontFamily: familias.corpoBold, color: cor.ink }}>{rotulo}</Text>
    </Pressable>
  );

  let corpo: React.ReactNode;
  if (semPergunta) {
    // Vem ANTES do erro e da pausa: os dois são da seção, e nenhum descreve
    // um tipo para o qual pergunta nenhuma saiu.
    corpo = (
      <Text style={textoMenor}>
        Nenhum gênero da sua estante existe no catálogo de {rotuloSemPergunta} — não houve o que
        perguntar aqui. Os outros tipos continuam valendo.
      </Text>
    );
  } else if (r.carregando) {
    corpo = <Text style={textoMenor}>carregando as sugestões…</Text>;
  } else if (r.erro) {
    corpo = (
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <Text style={[textoMenor, { flex: 1 }]}>Não foi possível carregar as sugestões.</Text>
        {botaoDeTexto("Tentar novamente", r.trocar, "Tentar carregar as sugestões de novo")}
      </View>
    );
  } else if (r.vazio && r.espera > 0) {
    // Pausa do catálogo NÃO é "você já tem tudo".
    corpo = (
      <Text style={textoMenor}>
        O catálogo pediu uma pausa de {r.espera}s. As sugestões voltam daqui a pouco.
      </Text>
    );
  } else if (r.vazio) {
    corpo = (
      <View style={{ gap: espaco.respiro }}>
        <Text style={textoMenor}>
          Sem sugestão nova por ora — você já tem (ou já dispensou) o que este gênero devolveu.
        </Text>
        {botaoDeTexto("Buscar novas sugestões", r.trocar)}
      </View>
    );
  } else {
    corpo = (
      <View style={{ gap: espaco.apertado }}>
        {r.itens.map((item) => (
          <Sugestao
            key={`${item.tipo}:${item.sug.id}`}
            item={item}
            motivo={motivoUnico ? null : item.motivo}
            aoAdicionar={() => aoAdicionar(item)}
            aoAbrirFicha={() => aoAbrirFicha(item)}
            aoDispensar={() => void dispensar(item)}
          />
        ))}
      </View>
    );
  }

  return (
    <View style={{ gap: espaco.apertado }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <View style={{ flex: 1 }}>
          <TituloDeSecao>Recomendadas</TituloDeSecao>
        </View>
        {/* Trocar gira as sementes e avança a página: é uma pergunta nova,
            e não a mesma esperando outra resposta. Some quando não há
            pergunta nenhuma a fazer. */}
        {!nadaAPerguntar ? (
          <Pressable
            onPress={r.trocar}
            disabled={r.carregando}
            accessibilityRole="button"
            accessibilityLabel="Trocar as sugestões"
            accessibilityState={{ disabled: r.carregando }}
            hitSlop={{ top: 6, bottom: 6 }}
            style={{
              minHeight: 32,
              justifyContent: "center",
              paddingHorizontal: espaco.padrao,
              borderWidth: borda.padrao,
              borderColor: cor.muted,
              borderRadius: raio.pequeno,
              backgroundColor: cor.surface,
              opacity: r.carregando ? 0.5 : 1,
            }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.ink }}>
              ↻ Trocar
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={textoMenor}>De {rotuloTipos}, a partir do que você já tem e avaliou bem.</Text>

      {r.tipos.length > 1 ? (
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", columnGap: espaco.apertado, rowGap: 10 }}
        >
          <ChipLeve rotulo="Todos" ativo={!filtroAtivo} aoTocar={() => setFiltroTipo(null)} />
          {r.tipos.map((t) => (
            <ChipLeve
              key={t}
              rotulo={TIPOS[t].label}
              icone={(tinta) => <IconeTipo tipo={t} tamanho={15} cor={tinta} />}
              ativo={filtroAtivo === t}
              aoTocar={() => setFiltroTipo(t)}
            />
          ))}
        </View>
      ) : null}

      {motivoUnico ? (
        <Text style={{ ...textoMenor, color: cor.ink, fontStyle: "italic" }}>{motivoUnico}</Text>
      ) : null}

      {corpo}

      {/* Os gêneros escolhidos à mão continuam trocáveis depois. */}
      {escolhidos.length > 0 ? chips() : null}
    </View>
  );
}

function Sugestao({
  item,
  motivo,
  aoAdicionar,
  aoAbrirFicha,
  aoDispensar,
}: {
  item: Item;
  motivo: string | null;
  aoAdicionar: () => Promise<void>;
  aoAbrirFicha: () => void;
  aoDispensar: () => void;
}) {
  const { cor } = useTema();
  const { sug, tipo } = item;
  const t = tipoDe({ tipo });
  const meta = [
    sug.total ? `${sug.total} ${t.unidade}` : null,
    sug.ano ? String(sug.ano) : null,
    sug.nota ? `★ ${sug.nota.toFixed(1)}` : null,
  ].filter(Boolean);
  const textoMenor = { fontSize: tipografia.meta.tamanho, color: cor.muted } as const;

  // ---------- a moldura do site, e as duas ações empilhadas (Passo 16c, ADR 0058) ----------
  // O `.pv-item` da web: adicionar em cima, dispensar embaixo e discreto —
  // recusar não pode ter o mesmo peso de aceitar. Lado a lado, o "＋ Fila"
  // e o ✕ espremiam o nome da obra.
  return (
    <LinhaEmoldurada alinhar="flex-start">
      {/* Três alvos irmãos: o corpo abre a ficha, o botão adiciona, o ✕
          dispensa. */}
      <Pressable
        onPress={aoAbrirFicha}
        accessibilityRole="button"
        accessibilityLabel={`Ver a ficha de ${sug.titulo}${motivo ? `. ${motivo}` : ""}`}
        style={{ flex: 1, flexDirection: "row", alignItems: "flex-start", gap: espaco.padrao }}
      >
        <Capa url={sug.capa} nome={sug.titulo} largura={56} altura={84} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            numberOfLines={2}
            style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
          >
            {sug.titulo}
          </Text>
          {meta.length > 0 ? (
            <Text numberOfLines={1} style={{ ...textoMenor, fontFamily: familias.corpo }}>
              {meta.join(" · ")}
            </Text>
          ) : null}
          {/* A razão de o cartão estar aqui não é cinza: é o app falando
              de você, e não mais um dado da obra. */}
          {motivo ? (
            <Text numberOfLines={2} style={{ ...textoMenor, color: cor.ink, fontStyle: "italic" }}>
              {motivo}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <View style={{ alignItems: "center", gap: 2 }}>
        <BotaoQueroComecar
          titulo={sug.titulo}
          naEstante={false}
          aoAdicionar={aoAdicionar}
          aoAbrir={() => {}}
        />
        {/* O ✕ é o contrapeso da recomendação: sem ele, a lista insiste na
            mesma obra toda vez. A frase inteira mora no rótulo acessível. */}
        <Pressable
          onPress={aoDispensar}
          accessibilityRole="button"
          accessibilityLabel={`Não tenho interesse em ${sug.titulo}`}
          style={{ minHeight: 40, minWidth: 44, justifyContent: "center", alignItems: "center" }}
        >
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.muted }}>✕</Text>
        </Pressable>
      </View>
    </LinhaEmoldurada>
  );
}

// ---------- o chip do gênero, leve (Passo 16c, ADR 0058; ADR 0062) ----------
// O `.chip` do Steely: a superfície com a linha fina e a letra apagada até
// ser escolhido; escolhido, cheio da tinta com a letra no papel, como o
// `.chip.on` do site e o `Chip` da Estante (ADR 0075). Era vermelho, e o
// vermelho ali não dizia nada (ADR 0058). O tracejado do site saiu com o
// resto do desenho antigo — a letra apagada já deixa os sete chips mais
// leves que as sugestões.
// O desenho tem 38 de altura; o toque, 48 (o `hitSlop`), e a fileira de
// baixo fica a 10 para os toques não se cruzarem.
function ChipLeve({
  rotulo,
  rotuloAcessivel,
  ativo,
  aoTocar,
  icone,
}: {
  rotulo: string;
  rotuloAcessivel?: string;
  ativo: boolean;
  aoTocar: () => void;
  icone?: (tinta: string) => React.ReactNode;
}) {
  const { cor } = useTema();
  const tinta = ativo ? cor.paper : cor.muted;
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? rotulo}
      accessibilityState={{ selected: ativo }}
      hitSlop={{ top: 5, bottom: 5 }}
      style={{
        minHeight: 38,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 14,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        backgroundColor: ativo ? cor.ink : cor.surface,
      }}
    >
      {icone ? icone(tinta) : null}
      <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: tinta }}>{rotulo}</Text>
    </Pressable>
  );
}
