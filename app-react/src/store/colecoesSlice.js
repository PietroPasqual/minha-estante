// Pastas persistem em colecoes; os membros continuam ligados pelo nome
// exato em obras.serie. A mesma linha conserva visibilidade e token.

import * as colecaoService from "../services/colecaoService";
import { eventoDeLista } from "../lib/feed";
import { guardaDeConta } from "../lib/conta";
import { nomesDasPastas } from "../lib/pastas";
import { trocarVarias } from "../lib/obras";
import { CONFIRMADO, RECUSADO } from "../lib/resultado-gravacao";

let colecoesBuscadasEm = 0;

export const criarColecoesSlice = (set, get) => {
  let cargaDePastas = null;
  // Nomes que o servidor disse não usar mais, por conta, com a hora da
  // resposta. A estante chama `carregarPastas` a cada mudança nas obras, e
  // um nome velho no aparelho seria perguntado de novo a cada capítulo
  // marcado; a mesma janela de 30s das `colecoes` vale aqui.
  const semUso = { conta: null, nomes: new Map() };
  const JANELA_SEM_USO_MS = 30000;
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
      if (semUso.conta !== user.id) Object.assign(semUso, { conta: user.id, nomes: new Map() });
      const descartada = (nome) =>
        Date.now() - (semUso.nomes.get(nome) ?? -Infinity) < JANELA_SEM_USO_MS;
      cargaDePastas = carga;
      carga.promessa = (async () => {
        try {
          if (!(await get().carregarColecoes(forcar)) || !carga.minha()) return false;
          while (carga.minha()) {
            const conhecidas = new Set((get().colecoes || []).map((c) => c.nome));
            const nomes = [...new Set([...legadas, ...nomesDasPastas(get().obras, [])])];
            const candidatas = nomes.filter((nome) => !conhecidas.has(nome) && !descartada(nome));
            if (!candidatas.length) return true;
            // As obras deste aparelho podem estar velhas (cache, outra aba,
            // eventos perdidos): só vira linha o nome que o servidor ainda
            // tem em alguma obra. Sem isso, uma pasta excluída em outro
            // aparelho voltava na próxima abertura deste.
            const emUso = await colecaoService.pastasEmUso(user.id, candidatas);
            if (!carga.minha()) return false;
            candidatas.forEach((nome) => emUso.has(nome) || semUso.nomes.set(nome, Date.now()));
            const faltam = candidatas.filter((nome) => emUso.has(nome));
            if (!faltam.length) continue;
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

    // ---------- Renomear uma pasta ----------
    // Não havia como: um nome digitado errado ("Temporadas de JoJo") só
    // saía apagando a pasta e montando outra, obra por obra.
    //
    // A ordem é a que mantém tudo de pé se algo falhar no meio:
    //   1. a LINHA muda de nome primeiro, levando o `share_id` — o link
    //      publicado continua funcionando;
    //   2. as obras que este aparelho vê mudam pelo `salvarCampos`, o
    //      caminho de sempre (sem conexão, vão para a fila);
    //   3. as que só o servidor vê (outro aparelho) mudam por lá.
    // Se o passo 2 ou 3 falhar, sobra obra com o nome antigo, e o
    // `carregarPastas` recria a pasta velha vazia: renomear de novo
    // termina o serviço, e nada se perde.
    renomearPasta: async (antigo, texto) => {
      const novo = (texto || "").trim();
      const { user } = get();
      if (!user || !antigo) return { erro: "Entre na sua conta para renomear." };
      if (!novo) return { erro: "Dê um nome para a pasta." };
      if (novo === antigo) return { ok: true };
      if (nomesDasPastas(get().obras, get().colecoes).includes(novo))
        return { erro: "Já existe uma pasta com esse nome." };
      if (get().colecaoOcupada.has(antigo)) return { erro: "Esta pasta está ocupada." };

      const minha = guardaDeConta(get);
      set({ colecaoOcupada: new Set(get().colecaoOcupada).add(antigo) });
      try {
        await colecaoService.renomearColecao(user.id, antigo, novo);
        if (!minha()) return { erro: "A sessão mudou. Tente novamente." };
        set({
          colecoes: (get().colecoes || []).map((c) =>
            c.nome === antigo ? { ...c, nome: novo } : c
          ),
        });

        const membros = get()
          .obras.filter((o) => o.serie === antigo)
          .map((o) => o.id);
        if (membros.length) {
          const mapa = Object.fromEntries(membros.map((id) => [id, { serie: novo }]));
          get().definirObras(trocarVarias(get().obras, mapa));
          const resultados = await Promise.all(
            membros.map((id) => get().salvarCampos(id, { serie: novo }, "campo Pasta"))
          );
          if (!minha()) return { erro: "A sessão mudou. Tente novamente." };
          if (resultados.some((r) => r === RECUSADO))
            return { erro: "Algumas obras não mudaram de pasta. Tente renomear de novo." };
        }
        await colecaoService.moverObrasDePasta(user.id, antigo, novo).catch(() => 0);
        if (!minha()) return { erro: "A sessão mudou. Tente novamente." };
        if (get().pastaAberta === antigo) get().abrirPasta(novo);
        return { ok: true };
      } catch (e) {
        return { erro: "Não foi possível renomear a pasta. Tente novamente." };
      } finally {
        if (minha()) {
          const restante = new Set(get().colecaoOcupada);
          restante.delete(antigo);
          set({ colecaoOcupada: restante });
        }
      }
    },

    // ---------- Excluir uma pasta ----------
    // Pedido do dono (13/10): não havia como apagar pasta nenhuma. A pasta
    // é a linha em `colecoes` MAIS o nome em `obras.serie` — e o
    // `carregarPastas` recria a linha de qualquer nome que ainda esteja
    // numa obra. Então apagar só a linha não adianta: as obras saem da
    // pasta primeiro (continuam na estante, sem pasta), e só depois a
    // linha vai embora.
    //
    // Nessa ordem a falha é segura: se a linha não puder ser apagada (sem
    // conexão), a pasta fica vazia e excluir de novo termina o serviço.
    // Na ordem contrária, uma obra ainda com o nome traria a pasta de
    // volta no próximo `carregarPastas`.
    //
    // As obras saem pelo `salvarCampos`, o caminho de sempre: sem conexão
    // a mudança vai para a fila do aparelho.
    excluirPasta: async (nome) => {
      const { user } = get();
      if (!user || !nome || get().colecaoOcupada.has(nome)) return { erro: "ocupada" };

      const minha = guardaDeConta(get);
      set({ colecaoOcupada: new Set(get().colecaoOcupada).add(nome) });
      try {
        const membros = get()
          .obras.filter((o) => o.serie === nome)
          .map((o) => o.id);
        // alguma saída ainda não chegou ao servidor (fila ou só memória)
        let pendentes = false;
        // obras que o servidor tinha na pasta e este aparelho não via
        let alheias = 0;
        if (membros.length) {
          const mapa = Object.fromEntries(membros.map((id) => [id, { serie: null }]));
          get().definirObras(trocarVarias(get().obras, mapa));
          const resultados = await Promise.all(
            membros.map((id) => get().salvarCampos(id, { serie: null }, "campo Pasta"))
          );
          if (!minha()) return { erro: "conta" };
          const recusadas = resultados.filter((r) => r === RECUSADO).length;
          if (recusadas) {
            get().mostrarToast(
              recusadas === 1
                ? "Uma obra não saiu da pasta, e ela continua. Tente de novo."
                : `${recusadas} obras não saíram da pasta, e ela continua. Tente de novo.`
            );
            return { erro: "obras" };
          }
          pendentes = resultados.some((r) => r !== CONFIRMADO);
        }

        // Uma carga de pastas que começou com o nome ainda nas obras o
        // guarda ("legadas") e recriaria a linha se voltasse depois de ela
        // sumir (achado do Codex no PR #348). Esperá-la basta: uma carga
        // nova já começa com as obras fora da pasta.
        await cargaDePastas?.promessa;
        if (!minha()) return { erro: "conta" };

        const linha = (get().colecoes || []).find((c) => c.nome === nome);
        try {
          // A linha só sai quando o SERVIDOR não tem mais obra na pasta.
          // Uma gravação que ficou na fila (PENDENTE) ou só na memória
          // (TEMPORARIO) ainda não chegou lá, e com a linha apagada outro
          // aparelho veria o nome nas obras e recriaria a pasta.
          if ((await colecaoService.pastasEmUso(user.id, [nome])).has(nome)) {
            if (pendentes) {
              if (minha())
                get().mostrarToast(
                  "As obras ainda estão saindo da pasta. Tente excluir de novo daqui a pouco."
                );
              return { erro: "obras" };
            }
            // Tudo deste aparelho chegou e ainda há obra na pasta: foi
            // posta nela em outro aparelho, e este não ficou sabendo (sem
            // eventos em segundo plano). Pedir para tentar de novo não
            // adiantaria nunca — sai pelo servidor, que é quem as vê
            // (revisão das correções do PR #348).
            if (!minha()) return { erro: "conta" };
            alheias = await colecaoService.tirarObrasDaPasta(user.id, nome);
          }
          await colecaoService.removerColecao(user.id, nome);
        } catch (e) {
          if (minha())
            get().mostrarToast(
              membros.length
                ? "As obras saíram da pasta, mas não foi possível excluí-la agora. Tente de novo."
                : "Não foi possível excluir a pasta agora. Tente de novo."
            );
          return { erro: "linha" };
        }
        // Publicada por link, ela foi anunciada no feed; o anúncio sai
        // junto, como no despublicar (ver `definirColecao`).
        if (linha?.visibilidade === "link")
          colecaoService.apagarEventosDaLista(user.id, nome).catch(() => {});
        if (!minha()) return { erro: "conta" };

        set({ colecoes: (get().colecoes || []).filter((c) => c.nome !== nome) });
        if (get().pastaAberta === nome) get().fecharPasta();
        const saidas = membros.length + alheias;
        get().mostrarToast(
          saidas === 0
            ? `Pasta "${nome}" excluída.`
            : saidas === 1
              ? `Pasta "${nome}" excluída. A obra ficou sem pasta.`
              : `Pasta "${nome}" excluída. As ${saidas} obras ficaram sem pasta.`
        );
        return { ok: true };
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
