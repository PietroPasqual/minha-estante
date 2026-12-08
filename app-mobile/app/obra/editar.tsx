import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { Capa } from "@/componentes/Capa";
import { BotoesDeImagem, SEM_PERMISSAO_DA_CAMERA } from "@/componentes/BotoesDeImagem";
import { EscolherCapa } from "@/componentes/EscolherCapa";
import { clienteDeFotos } from "@/recursos/perfil/contexto";
import { enviarCapaDaObra } from "@/recursos/perfil/fotos";
import { escolherImagem, type Origem } from "@/recursos/perfil/seletor";
import { Chip } from "@/componentes/FiltrosDaEstante";
import { IconeBusca, IconeTipo } from "@/componentes/Icones";
import { Cartao } from "@/componentes/Cartao";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import {
  aoTrocarDeTipo,
  formularioDe,
  lerFormulario,
  numeroDoCampo,
  type Formulario,
} from "@/nucleo/edicao";
import { aOferecer, chaveDeGenero } from "@/nucleo/generos";
import type { Recusa } from "@/nucleo/limites";
import { acrescentarTag, pastasDaEstante, tagsDaEstante } from "@/nucleo/novaObra";
import { ehPublicacao, PUB } from "@/nucleo/publicacao";
import { capTravado } from "@/nucleo/releitura";
import { NOMES_DE_TIPO, TIPOS, tipoDe, type NomeDeTipo } from "@/nucleo/tipos";
import {
  deTexto,
  faixaDe,
  familiaDoMapa,
  normalizar,
  paraTexto,
  problemas,
  rotuloDe,
  totalDeVolumes,
  ultimoCapitulo,
} from "@/nucleo/volumes";
import { MINIMO_DE_LETRAS, buscarSugestoes } from "@/recursos/catalogo/buscar";
import { buscarVolumes, completarObra } from "@/recursos/catalogo/completar";
import { ambienteDaContagem, ambienteDoCatalogo } from "@/recursos/catalogo/contexto";
import { fonteDaDescoberta } from "@/recursos/descobrir/contexto";
import { vincular } from "@/recursos/descobrir/servico";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

// ---------- editar a obra por inteiro (Passo 9h, ADR 0034) ----------
// O "Editar obra" da web (`ObraForm.jsx`), como tela própria: o detalhe já
// é longo, e aqui cabem os campos que ele não tinha — tipo, link, capa,
// capítulo inicial, situação, temporada e o mapa de volumes —, os dois
// botões que perguntam ao catálogo, e o vínculo para quem ainda não tem.
//
// Status, nota, favorito, anotação e resenha continuam no detalhe, onde
// já moram com as regras deles. Só sobe o que mudou (`lerFormulario`), e a
// porta única confere cada valor contra os CHECK do banco.
export default function EditarObra() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useUserId();
  const router = useRouter();
  const { cor } = useTema();
  const [obra, setObra] = useState<Obra | null>(null);
  const [daEstante, setDaEstante] = useState<Obra[]>([]);
  const [f, setF] = useState<Formulario | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [dica, setDica] = useState<string | null>(null);
  const [buscando, setBuscando] = useState<"total" | "volumes" | "sugestoes" | null>(null);
  const [sugestoes, setSugestoes] = useState<SugestaoComNota[] | null>(null);
  const [generos, setGeneros] = useState<string[]>([]);
  const [enviandoCapa, setEnviandoCapa] = useState(false);
  const [avisoDaCapa, setAvisoDaCapa] = useState<string | null>(null);
  // Qual pergunta ao catálogo está valendo: a resposta de uma busca
  // anterior (ou de antes de trocar o tipo) não escreve na tela de agora.
  const vez = useRef(0);

  useEffect(() => {
    let viva = true;
    void (async () => {
      try {
        if (!userId || !id) return;
        const repo = await obterRepositorio();
        const achada = await repo.porId(userId, id);
        if (!viva) return;
        setObra(achada);
        setF(achada ? formularioDe(achada) : null);
        if (typeof repo.todas === "function") {
          const lista = await repo.todas(userId).catch(() => []);
          if (viva && Array.isArray(lista)) setDaEstante(lista);
        }
      } catch (erro) {
        registrar.erro("não foi possível abrir a obra para editar", erro);
      } finally {
        if (viva) setCarregando(false);
      }
    })();
    return () => {
      viva = false;
    };
  }, [userId, id]);

  if (carregando) return <Tela titulo="Editar obra" />;
  if (!obra || !f) {
    return (
      <Tela titulo="Editar obra">
        <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.muted }}>
          Esta obra não está mais neste aparelho.
        </Text>
      </Tela>
    );
  }

  const mudar = (parte: Partial<Formulario>) => {
    setF((atual) => (atual ? { ...atual, ...parte } : atual));
    setRecusa(null);
  };

  const tipo = tipoDe({ tipo: f.tipo });
  const rotuloMapa = rotuloDe(f.tipo);
  const familia = familiaDoMapa(f.tipo);
  const mapa = normalizar(deTexto(f.volumes));
  const avisosDoMapa = problemas(mapa);
  const travado = capTravado(obra);
  const oferecidos = aOferecer(
    generos,
    f.tags.split(",").map((t) => t.trim())
  );
  const chavesDoCatalogo = new Set(oferecidos.map(chaveDeGenero));
  const suasTags = tagsDaEstante(
    daEstante.filter((o) => o.id !== obra.id),
    f.tags
  ).filter((t) => !chavesDoCatalogo.has(chaveDeGenero(t)));
  const tagsPrevia = [
    ...new Set(
      f.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    ),
  ];
  const lidoAtual = lerFormulario(obra, f);
  const alterado = "recusa" in lidoAtual || Object.keys(lidoAtual.campos).length > 0;
  const desfazerAlteracoes = () => {
    void Haptics.selectionAsync();
    vez.current += 1;
    setF(formularioDe(obra));
    setRecusa(null);
    setDica(null);
    setSugestoes(null);
    setGeneros([]);
    setAvisoDaCapa(null);
  };
  const erroDe = (campo: Recusa["campo"]) => (recusa?.campo === campo ? recusa.motivo : null);

  // ---------- trocar o tipo não carrega o campo do tipo anterior ----------
  const escolherTipo = (novo: NomeDeTipo) => {
    const limpar = aoTrocarDeTipo(f.tipo, novo);
    if (limpar.vinculo) vez.current += 1;
    mudar({
      tipo: novo,
      ...(limpar.temporada ? { temporada: "" } : {}),
      ...(limpar.volumes ? { volumes: "" } : {}),
      ...(limpar.vinculo ? { midiaId: null } : {}),
    });
    if (limpar.vinculo) setSugestoes(null);
  };

  // ---------- vincular sem reescrever nada ----------
  // O `vincularExistente` da web: grava UMA coisa, o vínculo. Quem edita
  // já corrigiu o nome e a capa, e trocar isso pelo palpite da fonte não
  // foi pedido.
  const procurarNoCatalogo = async () => {
    const minha = ++vez.current;
    setBuscando("sugestoes");
    setSugestoes(null);
    try {
      const lista = await buscarSugestoes(f.nome, f.tipo, await ambienteDoCatalogo());
      if (vez.current === minha) setSugestoes(lista);
    } catch (erro) {
      registrar.aviso("a busca no catálogo não respondeu", erro);
      if (vez.current === minha) setSugestoes([]);
    } finally {
      if (vez.current === minha) setBuscando(null);
    }
  };

  const vincularA = (s: SugestaoComNota) => {
    void Haptics.selectionAsync();
    const minha = ++vez.current;
    const tipoDaVez = f.tipo;
    setSugestoes(null);
    setDica("Vinculando ao catálogo…");
    void vincular(fonteDaDescoberta(), s, tipoDaVez).then((midiaId) => {
      if (vez.current !== minha) return;
      if (midiaId) {
        mudar({ midiaId });
        setDica(`Vinculada a "${s.titulo}" no catálogo. Salve para guardar.`);
      } else {
        setDica("Não consegui vincular agora. A obra salva do mesmo jeito.");
      }
    });
  };

  // ---------- a capa do aparelho ----------
  // Sobe para o balde `capas` e põe a URL no campo, como se tivesse sido
  // colada: ela só vale quando a pessoa salva a obra.
  const trocarCapa = async (origem: Origem) => {
    if (!userId || enviandoCapa) return;
    setAvisoDaCapa(null);
    setEnviandoCapa(true);
    try {
      const e = await escolherImagem(origem, [2, 3]);
      if (e.estado === "cancelada") return;
      if (e.estado === "sem-permissao") {
        setAvisoDaCapa(SEM_PERMISSAO_DA_CAMERA);
        return;
      }
      const r = await enviarCapaDaObra(clienteDeFotos(), userId, e.imagem);
      if (r.estado === "erro") setAvisoDaCapa(r.mensagem);
      else mudar({ capa: r.url ?? "" });
    } catch (erro) {
      registrar.aviso("não deu para enviar a capa", erro);
      setAvisoDaCapa("Não foi possível enviar a capa. Tente de novo.");
    } finally {
      setEnviandoCapa(false);
    }
  };

  // ---------- buscar total e capa ----------
  // As regras da web: a situação vem sempre; o total não REBAIXA o que já
  // está escrito (a fonte pode estar atrasada); capa e temporadas só
  // preenchem campo vazio (o que a pessoa escreveu vale mais).
  const buscarTotalECapa = async () => {
    const nome = f.nome.trim();
    if (nome.length < MINIMO_DE_LETRAS) {
      setRecusa({ campo: "nome", motivo: "Digite o nome primeiro." });
      return;
    }
    const minha = ++vez.current;
    setBuscando("total");
    setDica("Procurando…");
    try {
      const ambiente = { ...(await ambienteDoCatalogo()), ...ambienteDaContagem() };
      const r = await completarObra(nome, f.tipo, ambiente);
      if (vez.current !== minha) return;
      if (r.estado === "falhou") {
        setDica("As bases não responderam agora. Tente de novo.");
        return;
      }
      if (r.estado === "nao_achou") {
        setDica(
          `Não encontrei essa obra com certeza nas bases — preencha à mão o campo "${tipo.rotuloTotal}".`
        );
        return;
      }
      const d = r.valor;
      const parte: Partial<Formulario> = {};
      const extras: string[] = [];
      if (d.pub) parte.pub = d.pub;
      if (d.capa && !f.capa.trim()) {
        parte.capa = d.capa;
        extras.push("capa");
      }
      if (d.temporadas.length && familia === "temporada" && !deTexto(f.volumes).length) {
        parte.volumes = paraTexto(d.temporadas);
        extras.push(`${d.temporadas.length} temporadas`);
      }
      const jaTem = numeroDoCampo(f.total);
      const rebaixaria = d.total > 0 && jaTem !== null && d.total < jaTem;
      if (d.total > 0 && !rebaixaria) parte.total = String(Math.min(999_999, d.total));
      mudar(parte);
      setGeneros(d.generos);
      const mais = extras.length ? ` + ${extras.join(" + ")}` : "";
      setDica(
        rebaixaria
          ? `"${d.titulo}": a fonte só tem até ${d.total} ${tipo.unidade} e você já tem ${jaTem} — mantive o seu.${mais}`
          : d.total > 0
            ? `"${d.titulo}": ${d.aprox ? "~" : ""}${d.total} ${tipo.unidade}${mais}.`
            : `"${d.titulo}" encontrado, mas sem contagem — preencha à mão.${mais}`
      );
    } finally {
      if (vez.current === minha) setBuscando(null);
    }
  };

  // ---------- o mapa pronto do MangaDex ----------
  // Só para volume: série e anime usam temporada, e essa vem do TMDB.
  const buscarMapa = async () => {
    const nome = f.nome.trim();
    if (nome.length < MINIMO_DE_LETRAS) {
      setRecusa({ campo: "nome", motivo: "Digite o nome primeiro." });
      return;
    }
    const minha = ++vez.current;
    setBuscando("volumes");
    try {
      const r = await buscarVolumes(nome, await ambienteDoCatalogo());
      if (vez.current !== minha) return;
      if (r.estado === "achou") {
        mudar({ volumes: paraTexto(r.valor.mapa) });
        setDica(`${r.valor.mapa.length} volumes de "${r.valor.titulo}" preenchidos.`);
      } else {
        setDica(
          r.estado === "falhou"
            ? "O MangaDex não respondeu agora. Tente de novo."
            : "Não achei os volumes dessa obra no MangaDex."
        );
      }
    } finally {
      if (vez.current === minha) setBuscando(null);
    }
  };

  // ---------- salvar ----------
  const salvar = async () => {
    if (!userId || !id || salvando) return;
    const lido = lerFormulario(obra, f);
    if ("recusa" in lido) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setRecusa(lido.recusa);
      return;
    }
    if (Object.keys(lido.campos).length === 0) {
      router.back();
      return;
    }
    setSalvando(true);
    try {
      await (await obterRepositorio()).mudarCampos(userId, id, lido.campos);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (erro) {
      const dele = erro as { campo?: Recusa["campo"]; message?: string };
      if (dele.campo) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setRecusa({ campo: dele.campo, motivo: dele.message ?? "Não deu para salvar." });
      } else {
        registrar.erro("não foi possível salvar a edição da obra", erro);
        setRecusa({ campo: "nome", motivo: "Não deu para salvar. Tente de novo." });
      }
      setSalvando(false);
    }
  };

  const textoMenor = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };

  return (
    <>
      <Stack.Screen options={{ title: "Editar obra" }} />
      <Tela
        titulo="Editar obra"
        contentContainerStyle={{ paddingBottom: espaco.bloco }}
        rodape={
          <>
            <View style={{ flexDirection: "row", gap: espaco.padrao }}>
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
                style={{
                  minHeight: 48,
                  justifyContent: "center",
                  paddingHorizontal: 18,
                  borderWidth: borda.padrao,
                  borderColor: cor.ink,
                  borderRadius: raio.medio,
                  backgroundColor: cor.surface,
                }}
              >
                <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void salvar()}
                disabled={salvando}
                accessibilityRole="button"
                accessibilityState={{ disabled: salvando, busy: salvando }}
                style={{
                  flex: 1,
                  minHeight: 48,
                  justifyContent: "center",
                  alignItems: "center",
                  borderRadius: raio.medio,
                  backgroundColor: cor.red,
                }}
              >
                <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.sobreRed }}>
                  {salvando ? "Salvando…" : "Salvar alterações"}
                </Text>
              </Pressable>
            </View>
            <Text style={{ ...textoMenor, textAlign: "center" }}>
              Salva no aparelho na hora. Sobe sozinho quando houver rede.
            </Text>
          </>
        }
      >
        <BotaoDeApoio
          jeito="mais"
          rotulo="Desfazer alterações"
          desligado={!alterado || salvando}
          aoTocar={desfazerAlteracoes}
        />

        <TituloDeSecao>Tipo de mídia</TituloDeSecao>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
          {NOMES_DE_TIPO.map((t) => (
            <Chip
              key={t}
              rotulo={TIPOS[t].label}
              icone={(tinta) => <IconeTipo tipo={t} tamanho={16} cor={tinta} />}
              ativo={f.tipo === t}
              aoTocar={() => escolherTipo(t)}
            />
          ))}
        </View>

        <TituloDeSecao>Nome</TituloDeSecao>
        <Campo
          rotulo="Nome da obra"
          valor={f.nome}
          aoMudar={(nome) => mudar({ nome })}
          erro={erroDe("nome")}
        />
        {f.midiaId ? (
          <Text style={textoMenor}>✓ Vinculada ao catálogo</Text>
        ) : sugestoes ? (
          <Sugestoes
            lista={sugestoes}
            tipo={f.tipo}
            aoEscolher={vincularA}
            aoFechar={() => setSugestoes(null)}
          />
        ) : (
          <BotaoDeApoio
            jeito="mais"
            rotulo={buscando === "sugestoes" ? "Procurando…" : "Vincular ao catálogo"}
            dica="O vínculo liga a obra à ficha do catálogo e à nota da comunidade"
            desligado={buscando !== null || f.nome.trim().length < MINIMO_DE_LETRAS}
            aoTocar={() => void procurarNoCatalogo()}
          />
        )}
        <BotaoDeApoio
          jeito="busca"
          rotulo={
            buscando === "total" ? "Buscando…" : `Buscar ${tipo.rotuloTotal.toLowerCase()} e capa`
          }
          desligado={buscando !== null}
          aoTocar={() => void buscarTotalECapa()}
        />
        {dica ? (
          <Text accessibilityLiveRegion="polite" style={textoMenor}>
            {dica}
          </Text>
        ) : null}

        <TituloDeSecao>Onde você acompanha</TituloDeSecao>
        <Campo
          rotulo="Link do site"
          valor={f.link}
          aoMudar={(link) => mudar({ link })}
          dica="Ex.: o site onde você lê ou assiste"
          erro={erroDe("link")}
          semMaiuscula
        />

        <TituloDeSecao>Progresso</TituloDeSecao>
        <Numero
          rotulo={`${tipo.unidadeLonga} atual`}
          valor={f.capitulo}
          aoMudar={(capitulo) => mudar({ capitulo })}
          erro={erroDe("capitulo")}
          desligado={travado}
        />
        {travado ? (
          <Text style={textoMenor}>
            Obra finalizada: para voltar a {tipo.infinitivo}, use o {tipo.reVerbo} no detalhe.
          </Text>
        ) : null}
        <Numero
          rotulo={`${tipo.unidadeLonga} inicial (se não começa no 1)`}
          valor={f.primeiro}
          aoMudar={(primeiro) => mudar({ primeiro })}
          erro={erroDe("capituloInicial")}
        />
        <Numero
          rotulo={tipo.rotuloTotal}
          valor={f.total}
          aoMudar={(total) => mudar({ total })}
          erro={erroDe("capituloFinal")}
        />

        <TituloDeSecao>Situação da obra</TituloDeSecao>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
          {(Object.keys(PUB) as (keyof typeof PUB)[]).map((p) => (
            <Chip
              key={p}
              rotulo={PUB[p].label}
              ativo={f.pub === p}
              aoTocar={() => mudar({ pub: p })}
            />
          ))}
        </View>

        {tipo.temporadas ? (
          <View style={{ gap: espaco.respiro }}>
            <Numero
              rotulo="Temporada (se esta entrada é uma só)"
              valor={f.temporada}
              aoMudar={(temporada) => mudar({ temporada })}
              erro={erroDe("temporada")}
            />
            <Text style={textoMenor}>Deixe vazio para acompanhar todas as temporadas juntas.</Text>
            {mapa.length > 1 && f.temporada.trim() ? (
              <Text accessibilityRole="alert" style={{ ...textoMenor, color: cor.red }}>
                Esta obra tem mapa de {mapa.length} temporadas. Deixe vazio para acompanhar todas
                juntas.
              </Text>
            ) : null}
          </View>
        ) : null}

        {familia ? (
          <>
            <TituloDeSecao>{rotuloMapa.plural}</TituloDeSecao>
            <Campo
              rotulo={`Mapa de ${rotuloMapa.plural.toLowerCase()}`}
              valor={f.volumes}
              aoMudar={(volumes) => mudar({ volumes })}
              dica={rotuloMapa.exemplo}
              erro={erroDe("volumes")}
              semMaiuscula
              varias
            />
            <Text style={textoMenor}>
              {rotuloMapa.um} por vírgula, no formato {rotuloMapa.formato}. Cada faixa é escrita à
              parte porque {rotuloMapa.plural.toLowerCase()} não têm tamanho fixo.
            </Text>
            {avisosDoMapa.map((a) => (
              <Text key={a} accessibilityRole="alert" style={{ ...textoMenor, color: cor.red }}>
                {a}
              </Text>
            ))}
            {mapa.length > 0 ? (
              <>
                <Text style={textoMenor}>
                  {totalDeVolumes(mapa)}{" "}
                  {totalDeVolumes(mapa) > 1
                    ? rotuloMapa.plural.toLowerCase()
                    : rotuloMapa.um.toLowerCase()}
                  , cobrindo até o {tipo.unidadeLonga.toLowerCase()} {ultimoCapitulo(mapa)}.
                </Text>
                {travado ? null : (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
                    <Text style={[textoMenor, { alignSelf: "center" }]}>
                      Terminei {rotuloMapa.oUm}:
                    </Text>
                    {mapa.map((faixa) => (
                      <Chip
                        key={`${faixa.v}-${faixa.de}`}
                        rotulo={String(faixa.v)}
                        rotuloAcessivel={`Terminei ${rotuloMapa.oUm} ${faixa.v}: ${tipo.unidadeLonga.toLowerCase()} ${faixa.ate}`}
                        ativo={false}
                        aoTocar={() =>
                          mudar({ capitulo: String(faixaDe(mapa, faixa.v)?.ate ?? faixa.ate) })
                        }
                      />
                    ))}
                  </View>
                )}
              </>
            ) : null}
            {familia === "volume" ? (
              <BotaoDeApoio
                jeito="busca"
                rotulo={buscando === "volumes" ? "Procurando…" : "Buscar volumes no MangaDex"}
                desligado={buscando !== null}
                aoTocar={() => void buscarMapa()}
              />
            ) : null}
          </>
        ) : null}

        <TituloDeSecao>Capa</TituloDeSecao>
        <View style={{ flexDirection: "row", gap: espaco.padrao, alignItems: "flex-start" }}>
          <Capa url={f.capa.trim() || null} nome={f.nome} largura={60} altura={84} />
          <View style={{ flex: 1, gap: espaco.respiro }}>
            <Campo
              rotulo="Endereço da capa"
              valor={f.capa}
              aoMudar={(capa) => mudar({ capa })}
              dica="https://…"
              erro={erroDe("capa")}
              semMaiuscula
            />
            <BotoesDeImagem
              desligado={enviandoCapa}
              rotuloDaGaleria={enviandoCapa ? "Enviando…" : "Escolher da galeria"}
              aoEscolher={(o) => void trocarCapa(o)}
            />
            <EscolherCapa
              nome={f.nome}
              tipo={f.tipo}
              atual={f.capa.trim()}
              aoEscolher={(url) => mudar({ capa: url })}
            />
            {avisoDaCapa ? (
              <Text style={{ fontSize: 13, color: cor.red }} accessibilityRole="alert">
                {avisoDaCapa}
              </Text>
            ) : null}
            {f.capa ? (
              <BotaoDeApoio
                jeito="limpar"
                rotulo="✕ Tirar a capa"
                aoTocar={() => mudar({ capa: "" })}
              />
            ) : null}
          </View>
        </View>

        <TituloDeSecao>Tags e pasta</TituloDeSecao>
        <Campo
          rotulo="Tags, separadas por vírgula"
          valor={f.tags}
          aoMudar={(tags) => mudar({ tags })}
          dica="seinen, favorito do ano"
          erro={erroDe("tags")}
          semMaiuscula
        />
        {oferecidos.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
            <Text style={[textoMenor, { alignSelf: "center" }]}>Do catálogo:</Text>
            {oferecidos.map((g) => (
              <Chip
                key={g}
                rotulo={`+ ${g}`}
                rotuloAcessivel={`Acrescentar a tag ${g}`}
                ativo={false}
                aoTocar={() => {
                  const limpo = f.tags.trim().replace(/,\s*$/, "");
                  mudar({ tags: limpo ? `${limpo}, ${g}` : g });
                }}
              />
            ))}
          </View>
        ) : null}
        {suasTags.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
            <Text style={[textoMenor, { alignSelf: "center" }]}>Suas tags:</Text>
            {suasTags.map((t) => (
              <Chip
                key={t}
                rotulo={`+ ${t}`}
                rotuloAcessivel={`Acrescentar a tag ${t}`}
                ativo={false}
                aoTocar={() => {
                  void Haptics.selectionAsync();
                  mudar({ tags: acrescentarTag(f.tags, t) });
                }}
              />
            ))}
          </View>
        ) : null}
        {tagsPrevia.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {tagsPrevia.map((tag) => (
              <Text
                key={tag}
                style={{
                  fontFamily: familias.corpoBold,
                  fontSize: 12,
                  color: cor.ink,
                  backgroundColor: cor.surface2,
                  borderRadius: raio.pequeno,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  overflow: "hidden",
                }}
              >
                #{tag}
              </Text>
            ))}
          </View>
        ) : null}
        <Campo
          rotulo="Pasta ou coleção"
          valor={f.pasta}
          aoMudar={(pasta) => mudar({ pasta })}
          dica="Fate, Universo Marvel…"
          erro={erroDe("pasta")}
        />
        {(() => {
          const pastasOferecidas = pastasDaEstante(daEstante, f.pasta);
          if (pastasOferecidas.length === 0) return null;
          return (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
              <Text style={[textoMenor, { alignSelf: "center" }]}>Suas pastas:</Text>
              {pastasOferecidas.map((p) => (
                <Chip
                  key={p}
                  rotulo={p}
                  rotuloAcessivel={`Escolher pasta ${p}`}
                  ativo={false}
                  aoTocar={() => mudar({ pasta: p })}
                />
              ))}
            </View>
          );
        })()}
      </Tela>
    </>
  );
}

// ---------- o erro fica colado no campo ----------
function Campo({
  rotulo,
  valor,
  aoMudar,
  dica,
  erro,
  semMaiuscula,
  varias,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (t: string) => void;
  dica?: string;
  erro: string | null;
  semMaiuscula?: boolean;
  varias?: boolean;
}) {
  const { cor } = useTema();
  return (
    <View style={{ gap: espaco.respiro }}>
      <TextInput
        value={valor}
        onChangeText={aoMudar}
        placeholder={dica}
        placeholderTextColor={cor.muted}
        accessibilityLabel={rotulo}
        autoCapitalize={semMaiuscula ? "none" : "sentences"}
        autoCorrect={!semMaiuscula}
        multiline={varias}
        style={{
          minHeight: 48,
          borderWidth: erro ? borda.enfase : borda.padrao,
          borderColor: erro ? cor.red : cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: cor.surface,
          paddingHorizontal: espaco.padrao,
          paddingVertical: espaco.apertado,
          fontFamily: familias.corpo,
          fontSize: tipografia.corpo.tamanho,
          color: cor.ink,
        }}
      />
      {erro ? (
        <Text
          accessibilityRole="alert"
          style={{ fontSize: tipografia.meta.tamanho, color: cor.red }}
        >
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

function Numero({
  rotulo,
  valor,
  aoMudar,
  erro,
  desligado,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (t: string) => void;
  erro: string | null;
  desligado?: boolean;
}) {
  const { cor } = useTema();
  return (
    <View style={{ gap: espaco.respiro }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          {rotulo}
        </Text>
        <TextInput
          value={valor}
          onChangeText={aoMudar}
          editable={!desligado}
          keyboardType="decimal-pad"
          placeholder="—"
          placeholderTextColor={cor.muted}
          accessibilityLabel={rotulo}
          accessibilityState={{ disabled: Boolean(desligado) }}
          style={{
            minWidth: 88,
            minHeight: 44,
            textAlign: "center",
            borderWidth: erro ? borda.enfase : borda.padrao,
            borderColor: erro ? cor.red : cor.ink,
            borderRadius: raio.pequeno,
            backgroundColor: desligado ? cor.disabledBg : cor.surface,
            fontFamily: familias.contador,
            fontSize: 16,
            color: desligado ? cor.muted : cor.ink,
          }}
        />
      </View>
      {erro ? (
        <Text
          accessibilityRole="alert"
          style={{ fontSize: tipografia.meta.tamanho, color: cor.red }}
        >
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

// ---------- os botões de apoio do formulário (ADR 0075) ----------
// Eram só a letra em negrito, sem borda: "Vincular ao catálogo" se lia
// como o título de uma seção. Agora são os três botões que o formulário
// do site usa, todos com a letra em caixa alta, peso 800, 12:
//   - "busca": o `.btn-fetch` — a borda cheia na tinta, a superfície e a
//     lupa do site (`IconBusca`, Passo 16d, ADR 0059). Buscar o total e a
//     capa, buscar os volumes.
//   - "mais": o `.btn-more` — tracejado, na largura toda, a letra apagada.
//     É conversa sobre o formulário, e não um campo dele: vincular ao
//     catálogo, fechar as sugestões. O tracejado do site é a tinta a 40%;
//     aqui é a `contorno`, que passa dos 3:1 de um controle (ADR 0070) nos
//     dois temas e fica no mesmo cinza.
//   - "limpar": o `.btn-capa-limpar` — a borda e a letra no vermelho, que
//     ali quer dizer "tirar" (ADR 0058).
// Desligado, fica a 45%, como o `BotaoDeAcao`.
type JeitoDoBotao = "busca" | "mais" | "limpar";

function BotaoDeApoio({
  rotulo,
  jeito,
  dica,
  desligado,
  aoTocar,
}: {
  rotulo: string;
  jeito: JeitoDoBotao;
  dica?: string;
  desligado?: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  const tinta = jeito === "mais" ? cor.muted : jeito === "limpar" ? cor.red : cor.ink;
  return (
    <Pressable
      onPress={aoTocar}
      disabled={desligado}
      accessibilityRole="button"
      accessibilityHint={dica}
      accessibilityState={{ disabled: Boolean(desligado) }}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        alignSelf: jeito === "mais" ? "stretch" : "flex-start",
        paddingHorizontal: 14,
        borderWidth: borda.padrao,
        borderStyle: jeito === "mais" ? "dashed" : "solid",
        borderColor: jeito === "mais" ? cor.contorno : jeito === "limpar" ? cor.red : cor.ink,
        borderRadius: raio.medio,
        backgroundColor: jeito === "mais" ? "transparent" : cor.surface,
        opacity: desligado ? 0.45 : pressed ? 0.85 : 1,
      })}
    >
      {jeito === "busca" ? <IconeBusca tamanho={14} cor={tinta} /> : null}
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 12,
          letterSpacing: 0.4,
          textTransform: "uppercase",
          color: tinta,
          // Na fonte grande do sistema, o texto quebra dentro da caixa em
          // vez de empurrar a lupa ou passar da borda.
          flexShrink: 1,
          textAlign: "center",
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

// "Fechar sugestões", e não "Cancelar": a tela já tem um Cancelar, e dois
// botões com o mesmo nome fazendo coisas diferentes é armadilha (a web
// aprendeu isso num teste).
function Sugestoes({
  lista,
  tipo,
  aoEscolher,
  aoFechar,
}: {
  lista: SugestaoComNota[];
  tipo: NomeDeTipo;
  aoEscolher: (s: SugestaoComNota) => void;
  aoFechar: () => void;
}) {
  const { cor } = useTema();
  return (
    <View style={{ gap: espaco.apertado }}>
      {lista.length === 0 ? (
        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
          Não achei essa obra no catálogo. Ela continua funcionando igual sem vínculo.
        </Text>
      ) : (
        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          Do catálogo — toque para vincular (nada mais muda):
        </Text>
      )}
      {lista.map((s) => {
        const meta = [
          s.ano,
          s.total > 0 ? `${s.total} ${TIPOS[tipo].unidade}` : null,
          s.pub && ehPublicacao(s.pub) ? PUB[s.pub].label : null,
          ...(Array.isArray(s.generos) ? s.generos.slice(0, 2) : []),
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <Cartao key={s.id}>
            <Pressable
              onPress={() => aoEscolher(s)}
              accessibilityRole="button"
              accessibilityLabel={`Vincular a ${s.titulo}${s.ano ? `, de ${s.ano}` : ""}`}
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: espaco.padrao,
                padding: espaco.apertado,
              }}
            >
              <Capa url={s.capa} nome={s.titulo} largura={40} altura={56} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  numberOfLines={2}
                  style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}
                >
                  {s.titulo}
                </Text>
                <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
                  {meta || "sem detalhes"}
                </Text>
                {s.sinopse ? (
                  <Text
                    numberOfLines={2}
                    style={{ fontSize: 13, lineHeight: 18, color: cor.muted }}
                  >
                    {s.sinopse}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          </Cartao>
        );
      })}
      <BotaoDeApoio jeito="mais" rotulo="Fechar sugestões" aoTocar={aoFechar} />
    </View>
  );
}
