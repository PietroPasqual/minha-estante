import { useEffect, useMemo, useRef, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { useStore } from "../../store/useStore";
import { nomesDasPastas } from "../../lib/pastas";
import { guardaDeConta } from "../../lib/conta";
import {
  TIPOS,
  STATUS,
  statusLabel,
  tipoDe,
  normalizar as normalizarTexto,
} from "../../lib/helpers";
import { PUB, pubDe } from "../../lib/publicacao";
import {
  deTexto,
  paraTexto,
  normalizar,
  problemas,
  totalDeVolumes,
  ultimoCapitulo,
  faixaDe,
  rotuloDe,
  familiaDoMapa,
} from "../../lib/volumes";
import { resumo } from "../../lib/sinopse";
import { emPortugues, aOferecer } from "../../lib/generos";
import { TAG_ARQUIVO, tagsVisiveis, estaArquivada } from "../../lib/arquivo";
import { agruparTags, chaveTag, grafiaDaEstante, tagsParaGravar } from "../../lib/tags";
import { capTravado, statusTravado, avisoDeStatusTravado } from "../../lib/releitura";
import { IconeTipo, IconBusca, IconEnviar, IconChevronDir } from "../../components/Icons";
import { buscarCapitulos, buscarVolumes } from "../../services/capitulosService";
import { useSugestoes } from "../../hooks/useSugestoes";
import { enviarCapa } from "../../services/capaService";
import { vincular } from "../../services/midiasService";
import { registrarEscolha } from "../../services/buscaCompartilhadaService";
import { termoDeBusca } from "../../lib/buscaCache";
import Estrelas from "../../components/Estrelas";
import Capa from "../../components/Capa";
import Modal from "../../components/Modal";
import CampoPasta from "./CampoPasta";
import { focoAutomatico, ehCelular } from "../../lib/media";
import {
  chaveRascunhoObra,
  lerRascunhoObra,
  limparRascunhoObra,
  rascunhoMudou,
  salvarRascunhoObra,
} from "../../lib/rascunhoObra";
import "./estante.css";
import EscolherCapa from "./EscolherCapa";

// Tipos cuja fonte boa é o TMDB, e não o AniList (ver FONTES em
// capitulosService). O aviso continua existindo porque essa fonte
// depende de uma chave cadastrada no servidor: sem ela a Edge Function
// responde `semChave` e a busca cai no AniList, que é catálogo de
// animação japonesa e não conhece série ocidental nem filme comum.
const FONTE_TMDB = ["serie", "dorama", "filme"];

// ---------- Modal Nova obra / Editar ----------
// Cada campo é um estado controlado: nada de ler valores do DOM na hora
// de salvar, como o app antigo fazia com $("f-name").value.
export default function ObraForm() {
  const {
    formAberto,
    abrirForm,
    fecharForm,
    salvarObra,
    mostrarToast,
    fecharToast,
    user,
    obras,
    colecoes,
    carregarPastas,
  } = useCampos(
    "formAberto",
    "abrirForm",
    "fecharForm",
    "salvarObra",
    "mostrarToast",
    "fecharToast",
    "user",
    "obras",
    "colecoes",
    "carregarPastas"
  );
  const edit = formAberto && formAberto.id ? formAberto : null;
  // lido uma vez, como o próprio Modal faz: ver o clique fora, no JSX
  const [celular] = useState(ehCelular);
  // ---------- aberto sem obra, mas não em branco ----------
  // `edit` é a obra que EXISTE; sem id, o formulário é de obra nova. Só
  // que "nova" não quer dizer "vazia": a descoberta abre esta tela como
  // saída quando não dá para adicionar a obra direto (ver
  // `adicionarDoCatalogo`), e o que ela sabe da obra — nome, tipo, capa —
  // tem de chegar aqui, senão a pessoa redigita o que está à vista.
  //
  // Só os campos que uma mídia do catálogo tem: capítulo, nota e o resto
  // continuam saindo do `edit`, porque são da SUA leitura, e uma obra que
  // ainda não existe não tem leitura nenhuma.
  const inicial = useMemo(() => formAberto || {}, [formAberto]);
  const chaveRascunho = chaveRascunhoObra(user?.id, formAberto);
  // ---------- obra nova que chega na Fila começa no 0 ----------
  // O padrão do campo é 1 porque quem cadastra à mão quase sempre está
  // lendo. Mas a descoberta abre esta tela JÁ em Fila (quando não dá
  // para adicionar direto — ver `adicionarDoCatalogo`), e ali o 1
  // afirmava uma leitura que não aconteceu: a obra entrava na Fila "no
  // capítulo 1" e o diário a contava como começada. O caminho direto do
  // catálogo grava 0; este passa a nascer igual.
  const [valoresIniciais] = useState(() => ({
    tipo: inicial.tipo || "manga",
    nome: inicial.name || "",
    link: edit?.link || "",
    chap: edit?.chapter ?? (inicial.status === "comecar" ? 0 : 1),
    status: inicial.status || "lendo",
    fav: !!edit?.favorite,
    capa: inicial.cover_url || "",
    nota: edit?.rating ?? "",
    tags: tagsVisiveis(edit || {}).join(", "),
    pasta: inicial.serie || "",
    primeiro: edit?.first_chapter ?? "",
    ultimo: edit?.last_chapter ?? "",
    temporada: edit?.temporada ?? "",
    pub: pubDe(edit || {}),
    volumes: paraTexto(edit?.volumes),
    notas: edit?.notes || "",
    notasPublicas: !!edit?.notes_publica,
    midiaId: edit?.midia_id || null,
  }));
  const [rascunhoInicial] = useState(() => lerRascunhoObra(chaveRascunho));
  const valorInicial = (campo) =>
    rascunhoInicial && Object.hasOwn(rascunhoInicial, campo)
      ? rascunhoInicial[campo]
      : valoresIniciais[campo];

  const [tipo, setTipo] = useState(() => valorInicial("tipo"));
  const [nome, setNome] = useState(() => valorInicial("nome"));
  const [link, setLink] = useState(() => valorInicial("link"));
  const [chap, setChap] = useState(() => valorInicial("chap"));
  const [status, setStatus] = useState(() => valorInicial("status"));
  const [fav, setFav] = useState(() => valorInicial("fav"));
  const [mais, setMais] = useState(false);
  const [capa, setCapa] = useState(() => valorInicial("capa"));
  const [nota, setNota] = useState(() => valorInicial("nota"));
  // `tagsVisiveis` e não `tags`: a reservada `_arquivada` existe para
  // ficar escondida, e vinha parar dentro do campo de texto. Quem
  // editasse uma obra arquivada via "_arquivada" no meio das próprias
  // tags — e, ao mexer no campo, DESARQUIVAVA a obra sem querer.
  const [tags, setTags] = useState(() => valorInicial("tags"));
  const [pasta, setPasta] = useState(() => valorInicial("pasta"));
  const pastas = useMemo(
    () => nomesDasPastas([...obras, inicial], colecoes),
    [obras, inicial, colecoes]
  );
  useEffect(() => {
    carregarPastas();
  }, [carregarPastas]);
  const [primeiro, setPrimeiro] = useState(() => valorInicial("primeiro"));
  const [ultimo, setUltimo] = useState(() => valorInicial("ultimo"));
  const [temporada, setTemporada] = useState(() => valorInicial("temporada"));

  // ---------- a trava do status, aqui e agora ----------
  // Lê o total do CAMPO e não do que está gravado: este formulário é o
  // lugar onde se corrige "o mangá tem 151 e não 150", e a pessoa espera
  // que digitar isso já libere o status na mesma tela — sem salvar,
  // reabrir e tentar de novo.
  //
  // O capítulo, ao contrário, vem do que está GRAVADO. Se saísse do
  // campo, baixar o número à mão aqui viraria uma terceira saída da
  // trava — e é justamente essa saída que o fluxo de releitura existe
  // para fechar (ver o comentário do `capTravado`).
  //
  // `status` também vem do gravado: é o chip que estamos decidindo se
  // pode mudar, então usar o valor da tela faria a trava se abrir
  // sozinha ao primeiro clique.
  // ---------- marcar Finalizado aqui MOSTRA o número ir ao fim ----------
  // O card e o lote saltam o progresso na gravação, com Desfazer — lá a
  // pessoa não vê o número antes de ele mudar. Aqui ela vê: o campo do
  // capítulo está a poucos centímetros do chip, na mesma tela.
  //
  // Então o certo não é saltar escondido no `enviar` — é preencher o
  // campo NA HORA do clique. A pessoa vê 1 virar 357 antes de salvar,
  // pode corrigir por cima, e o Cancelar do formulário é o desfazer.
  // Nenhum toast, nenhuma janela de 5 segundos.
  //
  // É também por isso que a guarda 2 do `completarProgresso` continua
  // valendo para este caminho: quando o formulário manda `chapter`, o
  // número FOI visto e aceito por quem clicou.
  //
  // As mesmas guardas do `completarProgresso`, e pelos mesmos motivos:
  // só na travessia (quem já estava finalizado não recarimba), só com
  // total conhecido (`ultimo` é o campo, não o gravado — este
  // formulário é onde se corrige o total, e o número novo tem de valer
  // já), e nunca rebaixando.
  const escolherStatus = (k) => {
    setStatus(k);
    if (k !== "finalizado" || edit?.status === "finalizado") return;
    const fim = Number(ultimo);
    if (!(fim > 0)) return;
    if ((Number(chap) || 0) >= fim) return;
    setChap(fim);
  };

  const statusPreso = statusTravado({
    tipo,
    status: edit?.status,
    chapter: edit?.chapter,
    last_chapter: ultimo === "" ? null : Number(ultimo),
  });
  // O app antigo tinha este campo e a migração para React o deixou para
  // trás: a coluna passou a ficar sempre no default, e o badge "em hiato"
  // e o peso da roleta liam um dado que ninguém mais escrevia.
  const [pub, setPub] = useState(() => valorInicial("pub"));
  // guardado como texto enquanto se digita ("1:1-4, 2:5-10") e convertido
  // para lista só na hora de salvar: assim dá para digitar um mapa pela
  // metade sem o campo brigar a cada tecla
  const [volumes, setVolumes] = useState(() => valorInicial("volumes"));
  const [notas, setNotas] = useState(() => valorInicial("notas"));
  const [notasPublicas, setNotasPublicas] = useState(() => valorInicial("notasPublicas"));
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  // Uma pasta sendo criada pelo "Nova pasta" (CampoPasta). Salvar a obra
  // nesse meio-tempo a gravaria na pasta anterior, e a nova nasceria vazia.
  const [criandoPasta, setCriandoPasta] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [dica, setDica] = useState("");
  const capaRef = useRef(null);
  // Lido uma vez, na abertura: a regra não muda enquanto a folha está no
  // ar, e reler a cada desenho só daria trabalho ao matchMedia.
  const [foco] = useState(focoAutomatico);
  const [enviandoCapa, setEnviandoCapa] = useState(false);
  const [buscandoVols, setBuscandoVols] = useState(false);

  const escolherArquivo = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setEnviandoCapa(true);
    try {
      setCapa(await enviarCapa(file, user.id));
      mostrarToast("Capa enviada!");
    } catch (err) {
      mostrarToast(err.message);
    } finally {
      setEnviandoCapa(false);
    }
  };

  // via tipoDe, que cai em "mangá" no desconhecido: um tipo que o app não
  // conhece (backup importado, dado antigo) fazia TIPOS[tipo] vir undefined
  // e o formulário estourava em t.unidadeLonga — sem ErrorBoundary em volta,
  // levava a tela inteira junto.
  const t = tipoDe({ tipo });

  // ---------- vincular uma obra que JÁ existe ----------
  // As sugestões nasceram só para obra nova, e a consequência não era
  // óbvia: `midia_id` só podia ser gravado no instante da criação. Toda
  // obra cadastrada à mão, e toda obra que existia antes do catálogo,
  // ficava impossível de vincular para sempre — sem tela nenhuma que
  // pudesse consertar.
  //
  // Aqui a lista volta a aparecer na edição, mas só quando pedida. Ela
  // continua desligada por padrão pelo motivo de sempre: quem edita já
  // escolheu o título, e uma lista aparecendo sozinha por cima de um
  // formulário preenchido é o defeito que o `jaEscolhido` do hook existe
  // para evitar.
  const [vinculando, setVinculando] = useState(false);
  const {
    sugestoes,
    buscando: buscandoSug,
    espera: esperaSug,
    vazio: semSugestao,
    falhou: sugestaoFalhou,
    limpar: limparSugestoes,
  } = useSugestoes(nome, !edit || vinculando, tipo);

  // Gêneros que a obra escolhida tem. Ficam guardados até virarem tag ou
  // o formulário fechar — não são gravados em lugar nenhum enquanto isso.
  const [generosDoCatalogo, setGenerosDoCatalogo] = useState([]);
  const [sinopseCatalogo, setSinopseCatalogo] = useState("");
  const generosOferecidos = aOferecer(
    generosDoCatalogo,
    tags.split(",").map((s) => s.trim())
  );

  // Aviso antes de duplicar obra já existente na estante (mesmo nome + tipo).
  const repetida = useMemo(() => {
    if (edit) return null;
    const alvo = normalizarTexto(nome);
    if (!alvo) return null;
    return (
      (obras || []).find((o) => (o.tipo || "manga") === tipo && normalizarTexto(o.name) === alvo) ||
      null
    );
  }, [edit, nome, obras, tipo]);

  const capituloPreso = capTravado(edit);

  // Tags já usadas nas outras obras da estante, filtradas pelo fragmento atual.
  const suasTags = useMemo(() => {
    const pedacos = tags.split(",").map((s) => s.trim());
    const fragmento = chaveTag(pedacos[pedacos.length - 1] || "");
    const jaTem = new Set(pedacos.slice(0, -1).map(chaveTag).filter(Boolean));
    const doCatalogo = new Set(generosOferecidos.map(chaveTag));
    const outras = (obras || []).filter((o) => o.id !== edit?.id).map((o) => tagsVisiveis(o));
    return agruparTags(outras)
      .filter(({ tag }) => {
        const k = chaveTag(tag);
        if (!k || jaTem.has(k) || k === fragmento || doCatalogo.has(k)) return false;
        return !fragmento || k.includes(fragmento);
      })
      .sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag, "pt-BR"))
      .slice(0, 12)
      .map(({ tag }) => tag);
  }, [obras, edit?.id, tags, generosOferecidos]);

  const tagsPrevia = useMemo(
    () => [
      ...new Set(
        tags
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .filter((s) => s !== TAG_ARQUIVO)
      ),
    ],
    [tags]
  );

  const detalhesPreenchidos = [
    capa.trim(),
    nota !== "" && Number(nota) > 0,
    tags.trim(),
    String(primeiro).trim(),
    String(ultimo).trim(),
    volumes.trim(),
    t.temporadas && String(temporada).trim(),
    notas.trim(),
  ].filter(Boolean).length;

  const tagsDigitadas = () => {
    const escritas = tags
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((t) => t !== TAG_ARQUIVO);
    // ---------- tag nova entra na grafia da estante ----------
    // Aceitar "+ Drama" do catálogo numa estante que escreve "drama"
    // gravava uma segunda grafia da mesma tag. A nova sai como as outras
    // obras já escrevem; a que esta obra já tinha não é mexida
    // (lib/tags.js explica por quê).
    const outras = obras.filter((o) => o.id !== edit?.id);
    const finais = tagsParaGravar(tagsVisiveis(edit || {}), escritas, grafiaDaEstante(outras));
    return estaArquivada(edit || {}) ? [...finais, TAG_ARQUIVO] : finais;
  };

  const adicionarTag = (g) => {
    setTags((atual) => {
      const limpo = atual.trim().replace(/,\s*$/, "");
      return limpo ? `${limpo}, ${g}` : g;
    });
  };

  const acrescentarTagExistente = (g) => {
    setTags((atual) => {
      const prontas = atual
        .split(",")
        .map((s) => s.trim())
        .slice(0, -1)
        .filter(Boolean);
      return `${[...prontas, g].join(", ")}, `;
    });
  };

  // Vínculo com o catálogo canônico. Na edição ele começa com o que a
  // obra já tem — e agora pode passar de nulo para preenchido, pelo
  // `vincularExistente` mais abaixo.
  const [midiaId, setMidiaId] = useState(() => valorInicial("midiaId"));

  // ---------- rascunho contra saídas involuntárias ----------
  // Cada alteração vai para uma pequena gaveta local. Assim Escape,
  // arraste no celular, troca de rota, atualização da versão ou da aba
  // desmontam a tela, mas não o trabalho. O botão Cancelar continua sendo
  // a saída explícita: ele limpa a gaveta antes de fechar.
  const dadosRascunho = useMemo(
    () => ({
      tipo,
      nome,
      link,
      chap,
      status,
      fav,
      capa,
      nota,
      tags,
      pasta,
      primeiro,
      ultimo,
      temporada,
      pub,
      volumes,
      notas,
      notasPublicas,
      midiaId,
    }),
    [
      tipo,
      nome,
      link,
      chap,
      status,
      fav,
      capa,
      nota,
      tags,
      pasta,
      primeiro,
      ultimo,
      temporada,
      pub,
      volumes,
      notas,
      notasPublicas,
      midiaId,
    ]
  );

  // Vale para o rascunho e para o botão de limpar: os dois perguntam a
  // mesma coisa — "esta tela ainda está como abriu?".
  const alterado = rascunhoMudou(dadosRascunho, valoresIniciais);

  useEffect(() => {
    if (alterado) {
      salvarRascunhoObra(chaveRascunho, dadosRascunho);
    } else {
      limparRascunhoObra(chaveRascunho);
    }
  }, [alterado, chaveRascunho, dadosRascunho]);

  const cancelar = () => {
    limparRascunhoObra(chaveRascunho);
    fecharForm();
  };

  // Qual escolha está valendo. Sem isto, trocar de sugestão no meio do
  // caminho deixa o vínculo da ANTERIOR: a resposta da primeira chega
  // depois da segunda e grava o id da obra errada.
  const escolhaAtual = useRef(0);

  // ---------- apagar de uma vez o que ficou da vez passada ----------
  // A gaveta do rascunho devolve o preenchimento quando a tela fecha sem
  // querer — e devolve também o cadastro ABANDONADO dias atrás, que é o
  // mesmo mecanismo visto de outro ângulo. Foi o que o dono fotografou:
  // um filme carregando minuto, mapa de volumes e temporada herdados de
  // outra obra, campos que não são nem do tipo escolhido.
  //
  // Cancelar já apaga a gaveta, mas ele FECHA a tela: para recomeçar o
  // cadastro era preciso sair, reabrir e conferir se tinha ido mesmo.
  // Este botão faz a mesma limpeza sem perder a tela de vista.
  //
  // Volta ao estado de ABERTURA, e não a um branco absoluto. São três
  // aberturas e a regra serve às três: o cadastro em branco volta vazio
  // (abertura e branco são a mesma coisa ali), o formulário aberto pela
  // descoberta guarda o nome, o tipo e a capa que vieram do catálogo —
  // apagá-los faria a pessoa redigitar o que a tela anterior já sabia —
  // e a edição volta ao que está GRAVADO, em vez de esvaziar os campos
  // de uma obra que existe.
  const aplicarValores = (v) => {
    setTipo(v.tipo);
    setNome(v.nome);
    setLink(v.link);
    setChap(v.chap);
    setStatus(v.status);
    setFav(v.fav);
    setCapa(v.capa);
    setNota(v.nota);
    setTags(v.tags);
    setPasta(v.pasta);
    setPrimeiro(v.primeiro);
    setUltimo(v.ultimo);
    setTemporada(v.temporada);
    setPub(v.pub);
    setVolumes(v.volumes);
    setNotas(v.notas);
    setMidiaId(v.midiaId);
  };

  const limparTudo = () => {
    // O que estava na tela um instante atrás, para o Desfazer do aviso.
    // É o mesmo objeto que iria para a gaveta, então nenhum campo novo
    // pode nascer fora dele sem aparecer nos dois lugares.
    const antes = dadosRascunho;
    // Uma busca de catálogo em voo ainda responderia depois da limpeza e
    // gravaria o vínculo de uma obra que não está mais escrita aqui. É a
    // mesma vez do `usarSugestao`: virar a página cancela a anterior.
    escolhaAtual.current++;
    aplicarValores(valoresIniciais);
    setErro("");
    setDica("");
    setGenerosDoCatalogo([]);
    setSinopseCatalogo("");
    setVinculando(false);
    // Com o nome da abertura, e não vazio: na descoberta o campo volta a
    // ser exatamente o título que veio do catálogo, e sem avisar o hook a
    // lista de sugestões subiria por cima dele 600ms depois.
    limparSugestoes(valoresIniciais.nome || null);
    // A gaveta não é apagada aqui de propósito: o efeito acima já faz
    // isso ao ver a tela igual à abertura, e é dele a decisão — inclusive
    // a de gravar de novo se a pessoa tocar em Desfazer.
    mostrarToast(edit ? "Alterações desfeitas." : "Formulário limpo.", () => {
      fecharToast();
      aplicarValores(antes);
    });
  };

  // ---------- trocar o tipo não carrega o campo do tipo anterior ----------
  // O mesmo problema do rascunho, por outra porta: a pessoa começa a
  // cadastrar uma série, preenche o mapa de temporadas, percebe que o
  // que ela queria era o filme — e o mapa fica. Pior, o campo Temporada
  // SOME da tela quando o tipo não tem temporada, e o número continua no
  // estado: o `enviar` gravava temporada 2 num filme, invisível para
  // quem cadastrou e visível para tudo que lê a coluna depois.
  //
  // Só sai o que pertencia ao tipo VELHO. O nome, o link, a nota, as
  // tags e a capa são da obra em qualquer tipo, e quem troca de chip
  // está corrigindo a mídia, não recomeçando o cadastro — para recomeçar
  // existe o "Limpar tudo" logo acima.
  //
  // O total e o "atual" também ficam, e isso é escolha: o campo está à
  // vista, com o rótulo novo ("Minuto atual" no lugar de "Episódio
  // atual"), e apagar um número que a pessoa acabou de digitar é pior
  // que deixá-la corrigi-lo.
  const escolherTipo = (k) => {
    if (k === tipo) return;
    const agora = tipoDe({ tipo: k });
    setTipo(k);
    setSinopseCatalogo("");
    // Campo que o tipo novo nem desenha: sem isto ele salva escondido.
    if (!agora.temporadas) setTemporada("");
    // O mapa só sobrevive dentro da mesma família (ver `familiaDoMapa`):
    // série -> anime continua sendo temporada, mangá -> livro continua
    // sendo volume, e todo o resto muda de assunto.
    if (familiaDoMapa(k) !== familiaDoMapa(tipo)) setVolumes("");
    // O vínculo é com uma linha do catálogo que tem tipo próprio (o
    // `tipo` que o `vincular` manda): mantê-lo apontaria a obra nova para
    // o registro do mangá de mesmo nome. Some junto a busca em voo, pelo
    // mesmo motivo do `limparTudo`.
    if (midiaId) {
      escolhaAtual.current++;
      setMidiaId(null);
    }
  };

  // ---------- O mapa de temporadas, de graça ----------
  // O detalhe do TMDB já vem com quantos episódios tem cada temporada, na
  // MESMA resposta que traz o total. Montar esse mapa à mão é o trabalho
  // mais chato do formulário — são dez linhas para uma série longa — e a
  // fonte já sabe a resposta.
  //
  // Só preenche campo VAZIO. Mapa digitado é correção de quem assiste e
  // sabe onde a contagem da fonte não bate (temporada dividida em duas
  // partes, episódio especial contado ou não); sobrescrever seria apagar
  // um trabalho manual com um palpite.
  //
  // Por ref, e não pelo estado: a busca é assíncrona e quem começou a
  // digitar o mapa DURANTE a espera veria o que digitou sumir — o valor
  // que a closure guardou ainda seria o vazio de antes.
  //
  // A cópia é feita num efeito, e não direto no corpo do componente.
  // Escrever numa ref durante a renderização é o que a regra
  // `react-hooks/refs` proíbe, e com razão: em modo concorrente o React
  // pode renderizar sem chegar a mostrar o resultado, e a ref já teria
  // sido escrita. O efeito roda depois de cada renderização que valeu —
  // que é exatamente quando o valor passa a ser verdade na tela.
  const volumesRef = useRef(volumes);
  useEffect(() => {
    volumesRef.current = volumes;
  }, [volumes]);

  const preencherTemporadas = (r) => {
    const mapa = r && Array.isArray(r.temporadas) ? r.temporadas : [];
    if (!mapa.length || deTexto(volumesRef.current).length) return false;
    // Campo escondido não se preenche: seria a volta do dado invisível
    // que o `escolherTipo` existe para não deixar nascer. Na prática a
    // fonte não manda temporada para filme, mas a guarda é aqui e não na
    // expectativa sobre o TMDB.
    if (!familiaDoMapa(tipo)) return false;
    const txt = paraTexto(mapa);
    volumesRef.current = txt;
    setVolumes(txt);
    setMais(true);
    return true;
  };

  // ---------- de onde vem o gênero oferecido ----------
  // O dono relatou que filme e série não traziam tag. Não é o mesmo
  // caminho da importação (aquele passa pelo importador; este, pelo
  // catálogo), e a causa é outra: o gênero CHEGA e era largado aqui.
  //
  // A lista de sugestões do TMDB manda `generos: []` de propósito — a
  // busca dele só devolve `genre_ids` numérico, que não diz nada a
  // ninguém (ver lib/tmdb.js). Os gêneros por extenso só existem no
  // DETALHE, que é a busca que acontece ao escolher a obra; a função
  // `buscar-tmdb` já os entrega por nome e em português. Quem lia essa
  // resposta aproveitava total, situação e temporadas, e passava direto
  // pelo `generos`.
  //
  // Uma função só, usada pelos três caminhos (escolher a sugestão,
  // completar a contagem e o botão de busca): escrita em cada um, o
  // próximo caminho a nascer sairia sem ela — que é como este defeito
  // apareceu.
  const oferecerGeneros = (generos) => {
    if (!generos || !generos.length) return;
    setGenerosDoCatalogo(generos);
    // sem isto a pessoa nunca veria que existe gênero para pegar
    setMais(true);
  };

  // Completa o total quando a sugestão veio sem ele. Não usa o `nome` do
  // estado de propósito: o setNome desta mesma função ainda não valeu.
  const completarContagem = async (titulo, minhaVez) => {
    setBuscando(true);
    setDica("Procurando a contagem…");
    try {
      const r = await buscarCapitulos(titulo, tipo);
      if (escolhaAtual.current !== minhaVez) return; // já trocou de obra

      if (!r || !(r.total > 0)) {
        // O mapa pode ter vindo mesmo sem o total (série sem
        // `number_of_episodes` no TMDB), e vale por si só. O gênero
        // também: filme costuma cair aqui, porque o "total" dele são
        // minutos e o TMDB nem sempre traz a duração.
        preencherTemporadas(r);
        oferecerGeneros(r && r.generos);
        setDica(
          `"${titulo}" preenchido. A fonte não sabe quantos ${t.unidade} tem — preencha à mão.`
        );
        return;
      }
      setUltimo(String(Math.min(99999, r.total)));
      setMais(true);
      if (r.pub) setPub(r.pub);
      oferecerGeneros(r.generos);
      const temps = preencherTemporadas(r);
      setDica(
        `"${titulo}": ${r.aprox ? "~" : ""}${r.total} ${t.unidade}${temps ? ` + ${r.temporadas.length} temporadas` : ""} · ${r.estadoTxt}`
      );
    } catch (e) {
      if (escolhaAtual.current === minhaVez) {
        setDica(`"${titulo}" preenchido. A contagem não veio — preencha à mão.`);
      }
    } finally {
      setBuscando(false);
    }
  };

  // Preenche o formulário com a sugestão escolhida.
  const usarSugestao = (sug) => {
    setNome(sug.titulo);

    // Escolher de novo apaga o vínculo anterior na hora. Se a segunda
    // busca falhar, a obra salva SEM vínculo — e não com o da primeira,
    // que seria uma obra diferente.
    const minhaVez = ++escolhaAtual.current;
    setMidiaId(null);

    // Sai na frente e não é esperado: a pessoa continua preenchendo o
    // resto enquanto isso. Se ela salvar antes da resposta, a obra vai
    // sem vínculo — que é o mesmo estado de toda obra de hoje, e não
    // atrapalha nada.
    vincular(sug, tipo).then((id) => {
      if (id && escolhaAtual.current === minhaVez) setMidiaId(id);

      // ---------- o cache compartilhado aprende AQUI ----------
      // Escolher uma sugestão é o momento de maior sinal que existe: não
      // é "estas cinco apareceram", é "esta é a que a pessoa queria".
      // Guardar o termo apontando para esta obra é o que faz a próxima
      // pessoa que procurar o mesmo nome não precisar ir à API.
      //
      // Fora do `if` da vez: mesmo que a pessoa já tenha escolhido outra
      // sugestão nesse meio-tempo, ESTA escolha aconteceu, e o que se
      // registra é o fato, não o estado atual do formulário.
      if (id) {
        registrarEscolha({
          midiaId: id,
          termo: termoDeBusca(nome),
          tipo,
          total: sug.total,
          pub: sug.pub,
        });
      }
    });

    if (sug.total > 0) {
      setUltimo(String(sug.total));
      setMais(true);
    }
    if (sug.capa) setCapa(sug.capa);
    if (sug.pub) setPub(sug.pub);
    setSinopseCatalogo(sug.sinopse ? resumo(sug.sinopse, 180) : "");

    // ---------- "sem contagem" em obra que está no capítulo 618 ----------
    // O MangaDex deixa `lastChapter` NULO enquanto a obra está saindo —
    // justamente as que mais se acompanha. A lista não pode consertar
    // isso sozinha: descobrir o maior capítulo publicado custa uma
    // requisição POR OBRA, e seriam cinco a cada pausa de digitação.
    //
    // No toque são só uma, e a busca que o botão 🔎 já faz resolve —
    // ela tem o remendo do feed e ainda cruza com AniList e MangaUpdates.
    if (!(sug.total > 0)) completarContagem(sug.titulo, minhaVez);
    // Mangá chega com gênero já na sugestão; filme e série chegam sem, e
    // o deles vem do detalhe, pelo `completarContagem` acima.
    oferecerGeneros(sug.generos);
    // Com o título: o campo Nome acabou de virar exatamente este texto, e
    // sem avisar o hook a lista voltaria em 600ms como se nada tivesse
    // sido escolhido.
    limparSugestoes(sug.titulo);
    setDica(`"${sug.titulo}"${sug.total ? ` · ${sug.total} ${t.unidade}` : ""} preenchido.`);
  };

  // ---------- vincular sem reescrever nada ----------
  // Deliberadamente NÃO é o `usarSugestao`. Aquele preenche o formulário
  // inteiro — título, capa, contagem, situação, gêneros — porque a obra
  // está nascendo e não há o que preservar.
  //
  // Aqui há: quem edita já corrigiu o nome, escolheu a capa, ajustou o
  // capítulo final. Sobrescrever isso porque a pessoa quis ligar a obra
  // ao catálogo seria trocar o trabalho dela pelo palpite da fonte —
  // e ninguém pediu isso ao tocar em "vincular".
  //
  // Então esta função grava UMA coisa: o vínculo.
  const vincularExistente = (sug) => {
    const minhaVez = ++escolhaAtual.current;

    // A lista some na hora. `nome` e não `sug.titulo` porque o campo NÃO
    // muda: é o nome atual que o hook precisa reconhecer como pergunta
    // já respondida, senão a lista volta em 600ms.
    limparSugestoes(nome);
    setVinculando(false);
    setDica("Vinculando ao catálogo…");

    vincular(sug, tipo).then((id) => {
      if (escolhaAtual.current !== minhaVez) return;
      if (id) {
        setMidiaId(id);
        setDica(`Vinculada a "${sug.titulo}" no catálogo.`);
        registrarEscolha({
          midiaId: id,
          termo: termoDeBusca(nome),
          tipo,
          total: sug.total,
          pub: sug.pub,
        });
      } else {
        // `vincular` devolve null em toda falha (offline, catálogo fora
        // do ar, SQL não rodado) e nunca estoura — ver o cabeçalho do
        // midiasService. Sem aviso aqui, o toque simplesmente não faria
        // nada e pareceria defeito.
        setDica("Não consegui vincular agora. A obra salva do mesmo jeito.");
      }
    });
  };

  // Busca capítulos + capa nas APIs e preenche o formulário.
  const buscar = async () => {
    if (!nome.trim()) {
      setErro("Digite o nome primeiro.");
      return;
    }
    setBuscando(true);
    setDica("Procurando…");
    try {
      // `true` = "e a capa também". Este botão promete as duas coisas, e
      // sem isso uma linha do catálogo com número e sem capa encerrava a
      // busca antes da rede: a obra ficava impossível de ilustrar, por
      // mais que se apertasse. Ver `lerDoCatalogo`.
      const r = await buscarCapitulos(nome.trim(), tipo, true);
      if (!r) {
        // Série, dorama e filme agora têm o TMDB, então a mensagem deixou
        // de ser um pedido de desculpa pela ausência de fonte e virou o
        // que ajuda de verdade: o TMDB indexa muito pelo título
        // original, e é aí que a segunda tentativa costuma acertar.
        setDica(
          FONTE_TMDB.includes(tipo)
            ? `Não achei "${nome.trim()}". A base de série e filme é o TMDB, que acha melhor pelo título original — tente assim ou preencha à mão.`
            : `Não encontrei essa obra com certeza nas bases — preencha à mão o campo "${t.rotuloTotal}".`
        );
        return;
      }

      // vale mesmo no caso "incerto": as fontes discordam na CONTAGEM,
      // não em se a obra ainda está saindo
      if (r.pub) setPub(r.pub);

      if (r.incerto) {
        if (r.capa && !capa.trim()) setCapa(r.capa);
        setDica(
          `"${r.titulo}": as fontes discordam (${r.opcoes.join(" ou ")} ${t.unidade}) — confira e preencha à mão.`
        );
        mostrarToast(`"${r.titulo}" encontrado, mas a contagem ficou incerta.`);
        return;
      }

      let extra = "";
      if (r.capa && !capa.trim()) {
        setCapa(r.capa);
        extra = " + capa";
      }
      oferecerGeneros(r.generos);
      if (preencherTemporadas(r)) extra += ` + ${r.temporadas.length} temporadas`;

      // O total das APIs é o maior capítulo que AQUELA fonte tem, não
      // necessariamente o que a obra já publicou. Se o campo já tem um
      // número MAIOR — corrigido à mão ou achado antes — trocar seria
      // piorar. Nesse caso o app mostra os dois e deixa a escolha.
      const jaTem = ultimo === "" ? null : Number(ultimo);
      const rebaixaria = r.total > 0 && jaTem != null && !isNaN(jaTem) && r.total < jaTem;

      if (r.total > 0 && !rebaixaria) {
        setUltimo(String(Math.min(99999, r.total)));
        setMais(true);
      }

      setDica(
        rebaixaria
          ? `"${r.titulo}": a fonte só tem até ${r.total} ${t.unidade} e você já tem ${jaTem} — mantive o seu.${extra} · ${r.estadoTxt}`
          : r.total > 0
            ? `"${r.titulo}": ${r.aprox ? "~" : ""}${r.total} ${t.unidade}${extra} · ${r.estadoTxt}`
            : `"${r.titulo}" encontrado, mas sem contagem — preencha à mão.${extra}`
      );
      mostrarToast(`Dados de "${r.titulo}" preenchidos.`);
    } catch (e) {
      setDica("As bases não responderam agora. Tente de novo.");
    } finally {
      setBuscando(false);
    }
  };

  // recalculado a cada tecla, mas é uma expressão regular sobre um texto
  // curto — não vale um useMemo
  const mapaVolumes = normalizar(deTexto(volumes));
  const avisosVolume = problemas(mapaVolumes);
  // "Volumes" em mangá e livro, "Temporadas" em série, dorama e anime
  const rotuloVol = rotuloDe(tipo);
  // ---------- o campo que o tipo não precisa ----------
  // Hoje isto quer dizer "filme", e está escrito pela regra e não pelo
  // nome: um filme se conta em MINUTOS, não em partes, e o campo aparecia
  // ali pedindo "1:1-4, 2:5-10" de uma mídia que não tem volume nem
  // temporada nenhuma. Quem trouxer um tipo novo sem partes ganha o
  // mesmo tratamento sem mexer no JSX.
  //
  // O valor guardado NÃO é apagado junto. Esconder é decisão de tela;
  // apagar seria decisão sobre o dado de alguém, e um filme cadastrado
  // antes desta regra (ou importado de backup) perderia o mapa em
  // silêncio na primeira edição de qualquer outro campo. O que a troca de
  // tipo limpa continua sendo limpo no `escolherTipo`, onde a pessoa
  // está olhando.
  const familiaVol = familiaDoMapa(tipo);

  // O MangaDex guarda quais capítulos formam cada volume. Só serve para
  // mangá: o catálogo é de obra escrita, e série/anime usam temporada.
  const buscarMapaVolumes = async () => {
    if (!nome.trim()) {
      setErro("Digite o nome primeiro.");
      return;
    }
    setBuscandoVols(true);
    try {
      const r = await buscarVolumes(nome.trim());
      if (!r) {
        mostrarToast("Não achei os volumes dessa obra no MangaDex.");
        return;
      }
      setVolumes(paraTexto(r.mapa));
      mostrarToast(`${r.mapa.length} volumes de "${r.titulo}" preenchidos.`);
    } catch (e) {
      mostrarToast("O MangaDex não respondeu agora.");
    } finally {
      setBuscandoVols(false);
    }
  };

  const enviar = async () => {
    if (criandoPasta) return;
    if (!nome.trim()) {
      setErro("Dê um nome para a obra.");
      return;
    }
    if (pasta && !pastas.includes(pasta)) {
      setErro("Escolha uma pasta existente ou Sem pasta.");
      return;
    }
    setSalvando(true);
    // Registra a pasta antiga antes de mover a última obra dela. Assim
    // uma pasta legada não desaparece se a incorporação inicial falhar.
    // Só quando a obra SAI da pasta: ficar nela ou entrar numa outra não
    // esvazia nenhuma, e exigir a rede nesses casos travava a edição
    // offline (sem conexão as `colecoes` chegam vazias).
    const minha = guardaDeConta(useStore.getState);
    const precisaPreservar =
      Boolean(edit?.serie) &&
      edit.serie !== pasta &&
      !(colecoes || []).some((c) => c.nome === edit.serie);
    if (precisaPreservar && !(await carregarPastas())) {
      if (minha()) {
        setErro("Não foi possível carregar as pastas. Tente novamente.");
        setSalvando(false);
      }
      return;
    }
    if (!minha()) return;
    const salvou = await salvarObra({
      name: nome.trim(),
      link: link.trim(),
      chapter: Number(chap) || 0,
      status,
      favorite: fav,
      tipo,
      cover_url: capa.trim() || null,
      rating: nota === "" ? null : Number(nota),
      // O estado de arquivo é decidido pelo botão Arquivar, nunca pelo
      // que se digita aqui: a reservada é tirada do texto e recolocada
      // só se a obra já estava arquivada.
      tags: tagsDigitadas(),
      serie: pasta || null,
      first_chapter: primeiro === "" ? null : Number(primeiro),
      last_chapter: ultimo === "" ? null : Number(ultimo),
      temporada: temporada === "" ? null : Number(temporada),
      pub_status: pub,
      // nulo, e não lista vazia: obra sem volumes é a regra (todo
      // manhwa), e nulo diz "não tem" em vez de "tem zero"
      volumes: mapaVolumes.length ? mapaVolumes : null,
      // Campo ausente significa que a anotação pode não ter carregado.
      // Editar nome/progresso não deve apagar nem regravar esse texto,
      // inclusive quando outro aparelho o alterou após abrir o formulário.
      // A marca entra na MESMA condição, e o par viaja junto: o
      // `salvarNota` regrava a linha inteira, então mandar só um dos dois
      // apagaria o outro. Marcar sem mexer no texto também tem de chegar
      // ao banco — por isso o `||` e não só a comparação do texto.
      ...(!edit?.id ||
      notas.trim() !== (edit.notes || "").trim() ||
      notasPublicas !== !!edit.notes_publica
        ? { notes: notas.trim() || null, notes_publica: !!notas.trim() && notasPublicas }
        : {}),
      // O campo só entra quando HÁ vínculo, e isso não é estilo: se
      // este código subir antes de o `supabase/midias.sql` ser rodado,
      // a coluna `obras.midia_id` não existe e mandá-la (mesmo nula)
      // faria o PostgREST recusar o salvamento inteiro — todo mundo
      // sem conseguir gravar nada.
      //
      // A garantia é fechada: `midiaId` só deixa de ser nulo quando o
      // catálogo responde com uma linha de `midias`, e ela só existe se
      // o SQL foi rodado — o mesmo SQL que cria a coluna.
      ...(midiaId ? { midia_id: midiaId } : {}),
    });
    if (salvou !== false) limparRascunhoObra(chaveRascunho);
    setSalvando(false);
  };

  return (
    // ---------- `medio` e `form-obra`: o tamanho é do conteúdo ----------
    // São dezessete campos. Em 460px eles não cabem, e foi por isso que
    // metade nasceu atrás da gaveta "Mais detalhes". Acima de 900px o
    // modal vai a 720px e os campos a duas colunas — cabem todos, e a
    // gaveta some (por CSS; ver `.mais-campos` no index.css).
    // `campo-largo` marca quem não pode virar meia-coluna. A classe não
    // faz nada abaixo de 900px: no celular a folha continua idêntica.
    //
    // ---------- clicar fora fecha, mas só no PC ----------
    // Pedido do dono (30/09): no PC o formulário é uma caixa no meio da
    // tela, e clicar no fundo é o jeito natural de sair dela. Perder o
    // preenchimento não é mais o risco que era quando o clique fora foi
    // desligado: o rascunho guarda tudo (ver "rascunho contra saídas
    // involuntárias"), e reabrir traz de volta.
    //
    // No celular continua desligado: a folha ocupa quase a tela toda, e a
    // faixa de fundo que sobra no topo é onde o polegar esbarra ao rolar.
    <Modal
      onClose={fecharForm}
      className="medio form-obra"
      rotulo="Nova obra"
      fecharAoClicarFora={!celular}
    >
      <h2 className="display">{edit ? "Editar obra" : "Nova obra"}</h2>

      {/* ---------- a saída para o preenchimento herdado ----------
          Fica no alto, encostado no título, porque é ali que a pessoa
          percebe o problema: ela abre "Nova obra" e a tela já vem
          escrita. Embaixo, ao lado do Cancelar, seria uma terceira
          palavra em caixa alta na mesma fileira — e a fileira de baixo é
          onde mora a decisão de SALVAR, que é outra conversa.

          Desligado enquanto a tela está como abriu: sem isso ele fica
          prometendo uma limpeza que não tem o que limpar. */}
      <div className="form-limpar campo-largo">
        {rascunhoInicial && alterado && (
          <p className="form-rascunho-aviso" role="status">
            Voltei o que você tinha começado.
          </p>
        )}
        <button type="button" className="btn-limpar" onClick={limparTudo} disabled={!alterado}>
          {edit ? "Desfazer alterações" : "Limpar tudo"}
        </button>
      </div>

      <div className="field campo-largo">
        <span className="rotulo-grupo" id="g-tipo">
          Tipo de mídia
        </span>
        <div className="chips tipos" role="group" aria-labelledby="g-tipo">
          {Object.entries(TIPOS).map(([k, v]) => (
            <button
              type="button"
              key={k}
              className={`chip chip-tipo ${tipo === k ? "on" : ""}`}
              data-tipo={k}
              onClick={() => escolherTipo(k)}
            >
              <IconeTipo tipo={k} /> {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* A capa mora AO LADO do nome, e não escondida em "Mais detalhes":
          escolher uma sugestão do catálogo preenche a capa em segundo
          plano, e antes só dava para ver qual entrou depois de salvar.
          A miniatura é o próprio botão de enviar uma imagem do aparelho. */}
      <div className="obra-topo campo-largo">
        <button
          type="button"
          className="obra-topo-capa"
          onClick={() => capaRef.current?.click()}
          disabled={enviandoCapa}
          aria-label={enviandoCapa ? "Enviando a capa…" : "Escolher uma imagem de capa"}
          title="Toque para enviar uma imagem"
        >
          <Capa url={capa} nome={nome} tipo={tipo} alt="" />
        </button>
        <div className="field obra-topo-nome">
          <label htmlFor="f-name">Nome *</label>
          <input
            id="f-name"
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setErro("");
            }}
            placeholder="Ex.: Solo Leveling"
            {...foco}
          />
          {erro && <div className="field-error">{erro}</div>}
          {sugestoes.length > 0 && (
            <div className="sugestoes">
              {/* Diz de onde a lista vem e o que o toque faz: sem isso ela
                  parecia parte do formulário, e não uma escolha a fazer. */}
              <div className="sug-cabeca" aria-hidden="true">
                <span>Do catálogo</span>
                <span className="sug-cabeca-dica">
                  toque para {edit ? "vincular" : "preencher"}
                </span>
              </div>
              {sugestoes.map((sug) => (
                <button
                  type="button"
                  className="sug-item"
                  key={sug.id}
                  onClick={() => (edit ? vincularExistente(sug) : usarSugestao(sug))}
                >
                  {sug.capa ? (
                    <img className="sug-capa" src={sug.capa} alt="" loading="lazy" />
                  ) : (
                    <span className="sug-capa sug-ph display">{sug.titulo[0]}</span>
                  )}
                  <span className="sug-info">
                    <span className="sug-nome">{sug.titulo}</span>
                    {/* Pílulas, e não uma frase em fonte mono: o número,
                        o ano e o "finalizada" são coisas diferentes, e
                        juntos numa linha só um lia como continuação do
                        outro. */}
                    <span className="sug-meta">
                      {/* era "caps" fixo: anime e filme apareciam com a
                            unidade de mangá na hora de escolher */}
                      {sug.total ? (
                        <span className="sug-pilula forte">{`${sug.total} ${t.unidade}`}</span>
                      ) : (
                        <span className="sug-pilula vazia">sem contagem</span>
                      )}
                      {sug.ano ? <span className="sug-pilula">{sug.ano}</span> : null}
                      {sug.nota ? (
                        <span className="sug-pilula nota">{`★ ${sug.nota.toFixed(1)}`}</span>
                      ) : null}
                      {sug.pub === "finalizada" ? (
                        <span className="sug-pilula fim">finalizada</span>
                      ) : null}
                    </span>
                    {sug.sinopse && <span className="sug-sinopse">{resumo(sug.sinopse, 150)}</span>}
                    {sug.generos && sug.generos.length > 0 && (
                      <span className="sug-generos">
                        {/* três bastam para reconhecer a obra; cinco
                              empurrariam a lista para fora da tela no
                              celular, que é onde o app mais é usado */}
                        {sug.generos.slice(0, 3).map((g) => (
                          <span className="sug-genero" key={g}>
                            {emPortugues(g)}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <IconChevronDir className="sug-seta" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
          {buscandoSug && sugestoes.length === 0 && (
            <div className="fetch-hint">procurando sugestões…</div>
          )}
          {/* Sem isto, limite de requisição chega na tela igual a "não
                achei nada" — e a pessoa digita de novo, que é exatamente o
                que empurra o limite para frente. */}
          {!buscandoSug && esperaSug > 0 && sugestoes.length === 0 && (
            <div className="fetch-hint">
              O catálogo pediu uma pausa (muitas buscas seguidas). Tente de novo em {esperaSug}s —
              ou preencha à mão, que funciona igual.
            </div>
          )}
          {/* ---------- o catálogo respondeu e não tinha nada ----------
              Sem esta linha, "não achei" e "ainda não procurei" ficavam
              iguais na tela: a lista simplesmente não aparecia. O botão de
              buscar capa logo abaixo sempre disse o que aconteceu; a lista
              de sugestões, não.

              Depois da pausa de propósito: quando o catálogo pede espera,
              o motivo de não haver lista é o 429, não a obra faltar — e as
              duas mensagens ao mesmo tempo seriam contraditórias. */}
          {/* ---------- vincular uma obra que já existe ----------
              Só na edição, e só quando ainda não há vínculo. O vínculo é
              o que liga a obra ao catálogo compartilhado — é dele que saem
              a nota da comunidade e a comparação da trilha por identidade
              em vez de por nome.

              Ficava impossível de conseguir depois da criação: as
              sugestões eram desligadas na edição, então obra cadastrada à
              mão (ou anterior ao catálogo) nunca teria como ganhar um.

              O estado vinculado é mostrado em vez de escondido: sem isso
              não haveria como saber se a obra tem vínculo, e o botão
              reapareceria como se nada tivesse acontecido.

              "Fechar sugestões" e não "Cancelar": o formulário já tem um
              Cancelar no rodapé, e dois botões com o mesmo nome na mesma
              tela, fazendo coisas diferentes, é armadilha. Só apareceu
              porque o teste não conseguiu escolher entre os dois. */}
          {edit &&
            (midiaId ? (
              <p className="fetch-hint vinculo-ok">✓ Vinculada ao catálogo</p>
            ) : vinculando ? (
              <button type="button" className="btn-more" onClick={() => setVinculando(false)}>
                Fechar sugestões
              </button>
            ) : (
              <button type="button" className="btn-more" onClick={() => setVinculando(true)}>
                Vincular ao catálogo
              </button>
            ))}
          {/* ---------- a busca não respondeu ----------
              Série, dorama e filme já não caem para o catálogo de anime
              quando o TMDB falha (ver `tmdbBruto`): sem esta linha, a
              lista simplesmente não aparecia, e a pessoa não saberia se
              a obra falta ou se a busca parou. Depois da pausa, pelo
              mesmo motivo do "não achei" logo abaixo. */}
          {!buscandoSug && !esperaSug && sugestaoFalhou && sugestoes.length === 0 && (
            <div className="fetch-hint">
              Não foi possível buscar agora. Tente de novo em instantes — ou preencha à mão, que
              funciona igual.
            </div>
          )}
          {!buscandoSug && !esperaSug && semSugestao && (
            <div className="fetch-hint">
              Não achei &quot;{nome.trim()}&quot; no catálogo. Dá para preencher à mão — funciona
              igual, só não vem a capa nem a contagem.
            </div>
          )}

          <div className="capa-controles">
            <button type="button" className="btn-fetch" onClick={buscar} disabled={buscando}>
              <IconBusca />{" "}
              {buscando ? "Buscando…" : `Buscar ${t.rotuloTotal.toLowerCase()} e capa`}
            </button>
          </div>
          {dica && <div className="fetch-hint">{dica}</div>}
          {sinopseCatalogo && <p className="form-sinopse-catalogo">{sinopseCatalogo}</p>}
          {repetida && (
            <div className="form-aviso-duplicada" role="alert">
              <span>Essa obra já está na sua estante: “{repetida.name}”.</span>
              {abrirForm && (
                <button
                  type="button"
                  className="btn-abrir-duplicada"
                  onClick={() => {
                    limparRascunhoObra(chaveRascunho);
                    abrirForm(repetida);
                  }}
                >
                  Abrir
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="field">
        <label htmlFor="f-link">Link do site</label>
        <input
          id="f-link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Ex.: onde você acompanha"
        />
      </div>

      <div className="field">
        <label htmlFor="f-chap">{t.unidadeLonga} atual</label>
        <input
          id="f-chap"
          type="number"
          inputMode="numeric"
          min="0"
          value={chap}
          onChange={(e) => setChap(e.target.value)}
          disabled={capituloPreso}
        />
        {capituloPreso && (
          <span className="label-hint">
            Obra finalizada: para voltar a {t.infinitivo}, use o {t.reVerbo} no cartão.
          </span>
        )}
      </div>

      <div className="field campo-largo">
        <span className="rotulo-grupo" id="g-status">
          Status
        </span>
        <div className="chips status-obra" role="group" aria-labelledby="g-status">
          {Object.keys(STATUS).map((k) => (
            <button
              type="button"
              key={k}
              className={`chip c-${k} ${status === k ? "on" : ""}`}
              onClick={() => escolherStatus(k)}
              disabled={statusPreso && k !== edit.status}
              title={statusPreso ? avisoDeStatusTravado(edit) : undefined}
            >
              {statusLabel({ tipo }, k)}
            </button>
          ))}
        </div>
        {statusPreso && (
          <span className="label-hint">
            {avisoDeStatusTravado(edit)} O total ali embaixo continua editável.
          </span>
        )}
      </div>

      <div className="field">
        <span className="rotulo-grupo" id="g-destaque">
          Destaque
        </span>
        <div className="chips" role="group" aria-labelledby="g-destaque">
          <button
            type="button"
            className={`chip c-fav ${fav ? "on" : ""}`}
            onClick={() => setFav(!fav)}
          >
            {fav ? "★" : "☆"} Favoritar
          </button>
        </div>
      </div>

      <CampoPasta
        pasta={pasta}
        setPasta={setPasta}
        pastas={pastas}
        aoCriarPasta={setCriandoPasta}
      />

      <button type="button" className="btn-more" onClick={() => setMais(!mais)}>
        {mais ? "▴" : "▾"} Mais detalhes (
        {detalhesPreenchidos > 0
          ? `${detalhesPreenchidos} preenchido${detalhesPreenchidos === 1 ? "" : "s"}`
          : "capa, nota, tags…"}
        )
      </button>

      {/* ---------- a gaveta deixou de ser um `if` ----------
          Era `{mais && (…)}`: os campos não existiam até alguém abrir.
          Enquanto isso valesse, o PC não tinha como mostrá-los sem
          clicar — CSS não revela o que não está no DOM, e a regra do
          documento é que a diferença de PC não pode passar pelo JSX.

          Agora eles estão sempre no DOM e quem decide é o CSS: fechada,
          a gaveta é `display: none` (então nada dentro dela é focável
          pelo Tab, nem lido por leitor de tela); no celular ela abre e
          fecha no botão, exatamente como antes; acima de 900px ela está
          sempre aberta e o botão some.

          O estado `mais` continua existindo e continua sendo ligado
          pelas cinco buscas de catálogo que preenchem campo avançado —
          no PC elas viram inofensivas, porque lá já está tudo à vista. */}
      <div className={`mais-campos ${mais ? "aberto" : ""}`}>
        <div className="field campo-largo">
          <label htmlFor="f-cover">Capa (URL)</label>
          <input
            id="f-cover"
            value={capa}
            onChange={(e) => setCapa(e.target.value)}
            placeholder="https://…"
          />
          <div className="capa-controles">
            <button
              type="button"
              className="btn-fetch"
              onClick={() => capaRef.current?.click()}
              disabled={enviandoCapa}
            >
              <IconEnviar /> {enviandoCapa ? "enviando…" : "Enviar imagem"}
            </button>
            {capa && (
              <button type="button" className="btn-capa-limpar" onClick={() => setCapa("")}>
                ✕ limpar
              </button>
            )}
            <span className="capa-ou">ou cole a URL acima</span>
            <input
              ref={capaRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={escolherArquivo}
            />
          </div>
          <EscolherCapa nome={nome} tipo={tipo} atual={capa} aoEscolher={setCapa} />
        </div>
        <div className="field">
          <span className="rotulo-grupo" id="g-nota">
            Nota
          </span>
          <Estrelas valor={nota} onChange={setNota} rotuladoPor="g-nota" />
        </div>
        <div className="field">
          <label htmlFor="f-tags">
            Tags <span className="label-hint">(separadas por vírgula)</span>
          </label>
          <input
            id="f-tags"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="acao, fantasia"
          />
          {/* Gêneros do catálogo, oferecidos um a um. Nunca entram
                  sozinhos: tag é campo da pessoa, e despejar oito
                  rótulos do catálogo dentro dele misturaria os dois
                  eixos que o filtro combinado existe para separar. */}
          {generosOferecidos.length > 0 && (
            <div className="tags-sugeridas">
              <span className="label-hint">Do catálogo:</span>
              {generosOferecidos.map((g) => (
                <button type="button" className="tag-sug" key={g} onClick={() => adicionarTag(g)}>
                  + {g}
                </button>
              ))}
            </div>
          )}
          {suasTags.length > 0 && (
            <div className="tags-sugeridas">
              <span className="label-hint">Suas tags:</span>
              {suasTags.map((g) => (
                <button
                  type="button"
                  className="tag-sug"
                  key={g}
                  onClick={() => acrescentarTagExistente(g)}
                >
                  + {g}
                </button>
              ))}
            </div>
          )}
          {tagsPrevia.length > 0 && (
            <div className="tags-previa">
              {tagsPrevia.map((tag) => (
                <span className="tag-previa" key={tag}>
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor="f-first">
            {t.unidadeLonga} inicial <span className="label-hint">(se a obra não começa no 1)</span>
          </label>
          <input
            id="f-first"
            type="number"
            inputMode="numeric"
            min="0"
            value={primeiro}
            onChange={(e) => setPrimeiro(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="f-last">
            {t.rotuloTotal} <span className="label-hint">(ativa a barra de progresso)</span>
          </label>
          <input
            id="f-last"
            type="number"
            inputMode="numeric"
            min="0"
            value={ultimo}
            onChange={(e) => setUltimo(e.target.value)}
          />
        </div>
        {familiaVol && (
          <div className="field campo-largo">
            <label htmlFor="f-vols">
              {rotuloVol.plural} <span className="label-hint">(opcional)</span>
            </label>
            <input
              id="f-vols"
              value={volumes}
              onChange={(e) => setVolumes(e.target.value)}
              placeholder={rotuloVol.exemplo}
              aria-describedby="f-vols-ajuda"
            />
            {!t.temporadas && (
              <button
                type="button"
                className="btn-fetch"
                onClick={buscarMapaVolumes}
                disabled={buscandoVols}
              >
                <IconBusca /> {buscandoVols ? "Procurando…" : "Buscar volumes"}
              </button>
            )}
            <p className="campo-ajuda" id="f-vols-ajuda">
              {rotuloVol.um} por vírgula, no formato <code>{rotuloVol.formato}</code>. Cada faixa é
              escrita à parte porque {rotuloVol.plural.toLowerCase()} não têm tamanho fixo.
            </p>

            {avisosVolume.map((a) => (
              <p className="campo-aviso" key={a}>
                {a}
              </p>
            ))}

            {mapaVolumes.length > 0 && (
              <>
                <p className="campo-ajuda">
                  {totalDeVolumes(mapaVolumes)}{" "}
                  {totalDeVolumes(mapaVolumes) > 1
                    ? rotuloVol.plural.toLowerCase()
                    : rotuloVol.um.toLowerCase()}
                  , cobrindo até o {t.unidadeLonga.toLowerCase()} {ultimoCapitulo(mapaVolumes)}.
                </p>
                {/* o atalho que motivou o mapa: terminei um volume, o
                        app põe o capítulo no fim dele */}
                {!capituloPreso && (
                  <div className="vol-atalhos">
                    <span className="vol-atalhos-rotulo">Terminei {rotuloVol.oUm}:</span>
                    {mapaVolumes.map((f) => (
                      <button
                        type="button"
                        className="vol-btn"
                        key={f.v}
                        onClick={() => setChap(String(faixaDe(mapaVolumes, f.v).ate))}
                        title={`Marca o ${t.unidadeLonga.toLowerCase()} ${f.ate}`}
                      >
                        {f.v}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div className="field">
          <label htmlFor="f-pub">
            Situação da obra <span className="label-hint">(a busca preenche sozinha)</span>
          </label>
          {/* o wrap existe só para pendurar a seta, como em .status-wrap:
                  o select tem appearance:none para poder ter a mesma cara
                  dos outros campos, e aí a seta do navegador some junto */}
          <span className="select-wrap">
            <select id="f-pub" value={pub} onChange={(e) => setPub(e.target.value)}>
              {Object.entries(PUB).map(([chave, { label }]) => (
                <option key={chave} value={chave}>
                  {label}
                </option>
              ))}
            </select>
          </span>
        </div>
        {t.temporadas && (
          <div className="field">
            <label htmlFor="f-temp">Temporada</label>
            <input
              id="f-temp"
              type="number"
              inputMode="numeric"
              min="1"
              value={temporada}
              onChange={(e) => setTemporada(e.target.value)}
            />
            <span className="label-hint">
              Só se esta entrada for 1 temporada — deixe vazio para acompanhar todas juntas.
            </span>
            {mapaVolumes.length > 1 && String(temporada).trim() && (
              <div className="form-aviso-duplicada" role="alert">
                Esta obra já tem mapa de {mapaVolumes.length} temporadas. Deixe vazio para
                acompanhar todas juntas.
              </div>
            )}
          </div>
        )}
        <div className="field campo-largo">
          <label htmlFor="f-notes">Anotações</label>
          <textarea
            id="f-notes"
            rows="3"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
          />
          {/* ---------- publicar é um ato sobre ESTE texto ----------
              A marca fica colada no campo, e não numa tela de
              Configurações, porque é aqui que a pessoa está lendo o que
              escreveu. Uma chave distante publicaria de uma vez tudo que
              ela já escreveu achando que ninguém leria — inclusive o que
              escreveu há anos.

              Some quando não há texto: marcar "mostrar no perfil" num
              campo vazio é prometer sobre nada, e o que fosse marcado
              assim viraria uma permissão esquecida, esperando o dia em
              que alguém escrevesse ali. O `enviar` guarda a mesma regra
              (`!!notas.trim() && notasPublicas`), porque sumir da tela
              nunca foi garantia. */}
          {!!notas.trim() && (
            <label className="linha-marca" htmlFor="f-notes-publica">
              <input
                id="f-notes-publica"
                type="checkbox"
                checked={notasPublicas}
                onChange={(e) => setNotasPublicas(e.target.checked)}
              />
              <span>
                Mostrar esta anotação no meu perfil
                <span className="label-hint">
                  {" "}
                  — quem abre seu perfil no app passa a ler este texto. Sem isto, só você vê.
                </span>
              </span>
            </label>
          )}
        </div>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={cancelar}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={enviar}
          disabled={salvando || criandoPasta}
        >
          {salvando
            ? "Salvando…"
            : edit
              ? "Salvar alterações"
              : repetida
                ? "Adicionar mesmo assim"
                : "Adicionar"}
        </button>
      </div>
    </Modal>
  );
}
