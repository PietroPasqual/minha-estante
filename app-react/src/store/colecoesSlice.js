// ---------- Fatia: coleções publicadas ----------
// A sexta fatia, e ela nasceu separada de propósito. O lugar "natural"
// seria o estanteSlice — coleção é estante —, mas aquele arquivo já tem
// 766 linhas e é dívida anotada. Empurrar mais para dentro dele é piorar
// o que já está marcado para melhorar, e o useStore.js diz em voz alta
// que as fatias são ARQUIVOS, não fronteiras: o custo de uma a mais é o
// import, e o único risco real (duas fatias definindo a mesma chave)
// tem teste que o segura em fatias.test.js.
//
// ---------- o que mora aqui é pouco ----------
// Só as linhas da tabela `colecoes`, que existem apenas para as coleções
// já publicadas alguma vez. Quem é membro de qual coleção continua sendo
// derivado de `obras.serie` pelo lib/colecoes.js — esta fatia não guarda
// agrupamento nenhum.
//
// ---------- por que não é otimista ----------
// `alternarSeguir` vira a tela antes da rede, e está certo lá: seguir
// não produz nada que a pessoa precise ler. Publicar produz — o LINK, e
// só o servidor sabe o token. Mostrar "Publicada" e um espaço vazio no
// lugar do endereço seria pior do que meio segundo de espera. É o mesmo
// caminho do EstantePublicaCard, que também espera a resposta.

import * as colecaoService from "../services/colecaoService";
import { eventoDeLista } from "../lib/feed";
import { guardaDeConta } from "../lib/conta";

let colecoesBuscadasEm = 0;

export const criarColecoesSlice = (set, get) => ({
  // `null` é "ainda não busquei" e `[]` é "busquei e não há nenhuma".
  // A tela precisa separar os dois, como no feed: sem isso, o controle
  // apareceria dizendo "Publicar" para uma coleção que já está
  // publicada, no instante entre abrir a pasta e a resposta chegar.
  colecoes: null,

  // Os nomes das coleções com gravação em curso, para o botão de cada
  // uma — e só o dela — ficar desabilitado. Um único nome (ou um
  // booleano) travava QUALQUER outro botão enquanto uma gravação
  // qualquer estivesse em voo: publicar a lista A desabilitava também o
  // botão de remover a lista B, sem aviso nenhum de que o clique não
  // fez nada. Precisa ser um conjunto porque mais de uma pode estar em
  // voo ao mesmo tempo.
  colecaoOcupada: new Set(),

  // ---------- Carregar ----------
  // Preguiçoso: quem nunca abre uma pasta nunca paga esta consulta. A
  // janela de 30s é a mesma do `carregarSocial`, e serve para abrir e
  // fechar a pasta várias vezes não virar várias buscas.
  //
  // Falha em SILÊNCIO, virando lista vazia. É a mesma escolha do
  // `quemEuSigo`: quem não rodou o listas-publicas.sql vê o controle
  // oferecendo publicar, e é a tentativa que avisa que não deu — não a
  // abertura da pasta, que não tem nada a ver com isso.
  carregarColecoes: async (forcar = false) => {
    const { user } = get();
    if (!user) return;
    if (!forcar && get().colecoes && Date.now() - colecoesBuscadasEm < 30000) return;
    colecoesBuscadasEm = Date.now();
    const minha = guardaDeConta(get);
    try {
      const colecoes = await colecaoService.listarColecoes(user.id);
      if (minha()) set({ colecoes });
    } catch (e) {
      if (minha()) set({ colecoes: [] });
    }
  },

  // ---------- Escolher o estado de uma lista ----------
  // Era `alternarColecao`, um interruptor de dois estados. Com três
  // valores exclusivos não existe mais "o contrário do atual", então
  // quem chama diz o estado que quer — e continua sendo o STORE, e não
  // a tela, que decide o que isso implica (o que gravar, o que apagar
  // do feed, o que dizer quando falha).
  //
  // ---------- o feed só acompanha o `link` ----------
  // Publicar no perfil NÃO gera evento, e isso não é esquecimento. O
  // evento `listou` carrega o NOME da lista e vai para o feed de quem
  // segue; uma lista no perfil é visível para quem pode ver a ESTANTE,
  // que pode ser bem menos gente (perfil `publico` com estante
  // `amigos`, por exemplo). Anunciar seria contar o recorte para quem
  // não pode abri-lo — e o recorte é justamente o que se está
  // publicando (ver o cabeçalho do supabase/listas-no-perfil.sql).
  //
  // O feed não tem como filtrar isso sozinho: ele precisaria juntar
  // `colecoes`, cuja RLS é de dono por causa do `share_id`. O mesmo
  // beco que o `apagarEventosDaLista` descreve.
  definirColecao: async (nome, visibilidade) => {
    const { user, colecoes } = get();
    if (!user || !nome || get().colecaoOcupada.has(nome)) return;

    const lista = colecoes || [];
    const atual = lista.find((c) => c.nome === nome);
    const antes = (atual && atual.visibilidade) || "privada";
    if (antes === visibilidade) return;

    const minha = guardaDeConta(get);
    set({ colecaoOcupada: new Set(get().colecaoOcupada).add(nome) });
    try {
      const linha = await colecaoService.definirVisibilidadeColecao(user.id, nome, visibilidade);
      if (!minha()) return;

      // A resposta do banco é a verdade, inclusive sobre o token. Montar
      // a linha aqui na mão significaria inventar um `share_id` — e a
      // tela mostraria um endereço que não existe.
      //
      // Voltar para privada devolve `null` quando não havia linha: já
      // estava privada, e nesse caso não há o que guardar.
      const sem = (get().colecoes || []).filter((c) => c.nome !== nome);
      set({ colecoes: linha ? [...sem, linha] : sem });

      // ---------- o feed vem DEPOIS, e nunca atrapalha ----------
      // A gravação já aconteceu quando se chega aqui. Mesma ordem do
      // `publicarNoFeed` no estanteSlice, e pelo mesmo motivo: um
      // evento social que não sai é um evento social que não sai.
      if (visibilidade === "link") {
        get().publicarNoFeed(eventoDeLista(nome));
      } else if (antes === "link") {
        // Saiu do link — para privada OU para o perfil. Nos dois casos
        // o endereço anunciado parou de funcionar, e deixar "Ana
        // publicou a lista X" no feed de todo mundo é o que o bloco 4
        // do atividades.sql queria evitar. Ver o porquê de apagar (e
        // não esconder) em services/colecaoService.js.
        colecaoService.apagarEventosDaLista(user.id, nome).catch(() => {});
      }
    } catch (e) {
      if (!minha()) return;
      get().mostrarToast(
        visibilidade === "privada"
          ? "Não foi possível despublicar a lista."
          : "Não foi possível publicar a lista."
      );
    } finally {
      if (minha()) {
        const restante = new Set(get().colecaoOcupada);
        restante.delete(nome);
        set({ colecaoOcupada: restante });
      }
    }
  },

  // ---------- Apagar a linha ----------
  // Para a coleção órfã: a pasta foi renomeada ou encolheu, o link já não
  // entrega nada, e sem isto a pessoa ficaria com uma lista marcada como
  // publicada e sem tela onde desligar (a tela do controle é a da pasta,
  // e a pasta não existe mais).
  //
  // Também é o único jeito de matar o token de vez: despublicar guarda o
  // `share_id`, para republicar não furar o endereço já compartilhado.
  removerColecao: async (nome) => {
    const { user } = get();
    if (!user || !nome || get().colecaoOcupada.has(nome)) return;

    const minha = guardaDeConta(get);
    set({ colecaoOcupada: new Set(get().colecaoOcupada).add(nome) });
    try {
      await colecaoService.removerColecao(user.id, nome);
      if (!minha()) return;
      set({ colecoes: (get().colecoes || []).filter((c) => c.nome !== nome) });
    } catch (e) {
      if (minha()) get().mostrarToast("Não foi possível remover a lista.");
    } finally {
      if (minha()) {
        const restante = new Set(get().colecaoOcupada);
        restante.delete(nome);
        set({ colecaoOcupada: restante });
      }
    }
  },
});
