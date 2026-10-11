// Pastas persistem em colecoes; os membros continuam ligados pelo nome
// exato em obras.serie. A mesma linha conserva visibilidade e token.

import * as colecaoService from "../services/colecaoService";
import { eventoDeLista } from "../lib/feed";
import { guardaDeConta } from "../lib/conta";
import { nomesDasPastas, capaDaPastaValida } from "../lib/pastas";

let colecoesBuscadasEm = 0;

export const criarColecoesSlice = (set, get) => {
  let cargaDePastas = null;
  let movimentoDePastas = null;
  return {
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
    // A janela de 30s evita repetir a consulta entre estante, formulário
    // e tela de pastas. Uma carga forçada também atualiza outros dispositivos.
    //
    // Falha em SILÊNCIO, virando lista vazia. É a mesma escolha do
    // `quemEuSigo`: quem não rodou o listas-publicas.sql vê o controle
    // oferecendo publicar, e é a tentativa que avisa que não deu — não a
    // abertura da pasta, que não tem nada a ver com isso.
    carregarColecoes: async (forcar = false) => {
      const { user } = get();
      if (!user) return false;
      if (!forcar && get().colecoes && Date.now() - colecoesBuscadasEm < 30000) return true;
      colecoesBuscadasEm = Date.now();
      const minha = guardaDeConta(get);
      const antes = new Map((get().colecoes || []).map((c) => [c.nome, c]));
      try {
        const colecoes = await colecaoService.listarColecoes(user.id);
        if (!minha()) return false;
        // Uma leitura em voo não pode desfazer uma criação/publicação.
        const atuais = new Map((get().colecoes || []).map((c) => [c.nome, c]));
        const mescladas = new Map(colecoes.map((c) => [c.nome, c]));
        atuais.forEach((c, nome) => {
          if (antes.get(nome) !== c) mescladas.set(nome, c);
        });
        antes.forEach((_c, nome) => {
          if (!atuais.has(nome)) mescladas.delete(nome);
        });
        set({ colecoes: [...mescladas.values()] });
        return true;
      } catch (e) {
        if (minha()) {
          if (get().colecoes === null) set({ colecoes: [] });
          colecoesBuscadasEm = 0;
        }
        return false;
      }
    },

    // Incorpora as pastas legadas sem regravar nenhuma obra. Uma única
    // carga por sessão atende à estante, ao seletor e à tela de pastas.
    carregarPastas: (forcar = false) => {
      if (cargaDePastas?.minha()) return cargaDePastas.promessa;
      const user = get().user;
      if (!user) return Promise.resolve(false);
      const carga = { minha: guardaDeConta(get), promessa: null };
      const legadas = nomesDasPastas(get().obras, []);
      cargaDePastas = carga;
      carga.promessa = (async () => {
        try {
          if (!(await get().carregarColecoes(forcar)) || !carga.minha()) return false;
          while (carga.minha()) {
            const conhecidas = new Set((get().colecoes || []).map((c) => c.nome));
            const nomes = [...new Set([...legadas, ...nomesDasPastas(get().obras, [])])];
            const faltam = nomes.filter((nome) => !conhecidas.has(nome));
            if (!faltam.length) return true;
            const novas = await colecaoService.garantirPastas(user.id, faltam);
            if (!carga.minha()) return false;
            const linhas = new Map(novas.map((c) => [c.nome, c]));
            (get().colecoes || []).forEach((c) => linhas.set(c.nome, c));
            set({ colecoes: [...linhas.values()] });
            // Conflitos ignorados podem ser pastas criadas em outra aba.
            if (faltam.some((nome) => !linhas.has(nome))) {
              if (!(await get().carregarColecoes(true)) || !carga.minha()) return false;
              if (faltam.some((nome) => !(get().colecoes || []).some((c) => c.nome === nome)))
                return false;
            }
          }
          return false;
        } catch (e) {
          return false;
        } finally {
          if (cargaDePastas === carga) cargaDePastas = null;
        }
      })();
      return carga.promessa;
    },

    criarPasta: async (texto) => {
      const nome = texto.trim();
      if (!nome) return { erro: "Dê um nome para a pasta." };
      const { user } = get();
      if (!user) return { erro: "Entre na sua conta para criar uma pasta." };
      const minha = guardaDeConta(get);
      if (!(await get().carregarPastas()) || !minha())
        return { erro: "Não foi possível carregar as pastas. Tente novamente." };
      if (nomesDasPastas(get().obras, get().colecoes).includes(nome))
        return { erro: "Já existe uma pasta com esse nome." };
      if (get().colecaoOcupada.has(nome)) return { erro: "Esta pasta está sendo criada." };
      set({ colecaoOcupada: new Set(get().colecaoOcupada).add(nome) });
      try {
        let [linha] = await colecaoService.garantirPastas(user.id, [nome]);
        if (!minha()) return { erro: "A sessão mudou. Tente novamente." };
        // Outro dispositivo pode ter criado o mesmo nome entre as consultas.
        if (!linha)
          linha = (await colecaoService.listarColecoes(user.id)).find((c) => c.nome === nome);
        if (!minha()) return { erro: "A sessão mudou. Tente novamente." };
        if (!linha) throw new Error("Pasta não encontrada após criação");
        const sem = (get().colecoes || []).filter((c) => c.nome !== nome);
        set({ colecoes: [...sem, linha] });
        return { nome };
      } catch (e) {
        return { erro: "Não foi possível criar a pasta. Tente novamente." };
      } finally {
        if (minha()) {
          const restante = new Set(get().colecaoOcupada);
          restante.delete(nome);
          set({ colecaoOcupada: restante });
        }
      }
    },

    salvarOrganizacaoPasta: async (nome, mudanca) => {
      const user = get().user;
      if (!user) return { erro: "Entre na sua conta para organizar a pasta." };
      if (Object.hasOwn(mudanca, "capa_url") && !capaDaPastaValida(mudanca.capa_url))
        return { erro: "Use um link de imagem http ou https válido." };
      const minha = guardaDeConta(get);
      if (!(await get().carregarPastas()) || !minha())
        return { erro: "Não foi possível carregar a pasta. Tente novamente." };
      if (!get().colecoes?.some((c) => c.nome === nome)) return { erro: "Pasta não encontrada." };
      if (get().colecaoOcupada.has(nome)) return { erro: "Aguarde a gravação desta pasta." };
      const campos = {};
      if (Object.hasOwn(mudanca, "capa_url")) campos.capa_url = mudanca.capa_url || null;
      if (Array.isArray(mudanca.ordem_obras)) {
        const membros = new Set(
          get()
            .obras.filter((o) => o.serie === nome)
            .map((o) => o.id)
        );
        campos.ordem_obras = [...new Set(mudanca.ordem_obras)].filter((id) => membros.has(id));
      }
      set({ colecaoOcupada: new Set(get().colecaoOcupada).add(nome) });
      try {
        const linha = await colecaoService.salvarOrganizacaoPasta(user.id, nome, campos);
        if (!minha()) return { erro: "A sessão mudou. Tente novamente." };
        set({ colecoes: (get().colecoes || []).map((c) => (c.nome === nome ? linha : c)) });
        return { ok: true };
      } catch {
        return { erro: "Não foi possível salvar a organização. Tente novamente." };
      } finally {
        if (minha()) {
          const restantes = new Set(get().colecaoOcupada);
          restantes.delete(nome);
          set({ colecaoOcupada: restantes });
        }
      }
    },

    moverParaPasta: async (ids, destino) => {
      if (!get().user) return { erro: "Entre na sua conta para mover as obras." };
      if (movimentoDePastas?.()) return { erro: "Aguarde a movimentação em andamento." };
      const minha = guardaDeConta(get);
      movimentoDePastas = minha;
      try {
        // Consolida também a origem antes de tirar sua última obra.
        if (!(await get().carregarPastas()) || !minha())
          return { erro: "Não foi possível carregar as pastas. Tente novamente." };
        if (destino && !get().colecoes?.some((c) => c.nome === destino))
          return { erro: "A pasta de destino não foi encontrada." };
        const escolhidas = new Set(ids);
        const alvos = get().obras.filter(
          (o) => escolhidas.has(o.id) && (o.serie || null) !== (destino || null)
        );
        if (!alvos.length) return { erro: "As obras selecionadas já estão neste destino." };
        const movidas = await colecaoService.moverObrasParaPasta(
          alvos.map((o) => o.id),
          destino || null
        );
        if (!minha()) return { erro: "A sessão mudou. Tente novamente." };
        const respostas = new Map(movidas.map((o) => [o.id, o]));
        if (!respostas.size)
          return { erro: "Nenhuma obra foi movida. Atualize a estante e tente novamente." };
        get().definirObras(
          get().obras.map((o) => (respostas.has(o.id) ? { ...o, ...respostas.get(o.id) } : o))
        );
        set({ selecionadas: get().selecionadas.filter((id) => !respostas.has(id)) });
        get().mostrarToast(
          `${respostas.size} ${respostas.size === 1 ? "obra movida" : "obras movidas"}${destino ? ` para ${destino}` : " para fora das pastas"}.`
        );
        return { ok: true, quantidade: respostas.size };
      } catch {
        return { erro: "Não foi possível mover as obras. Confira sua conexão e tente novamente." };
      } finally {
        if (movimentoDePastas === minha) movimentoDePastas = null;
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
  };
};
