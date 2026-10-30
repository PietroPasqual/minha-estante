// ---------- As tabelas do Supabase, como tipo ----------
// O risco concreto deste app não é o React: é o banco. O cliente do
// Supabase recebe nomes de coluna como TEXTO — `.select("cover_url")`,
// `.eq("user_id", …)`, `.update({ chapter })` —, e um nome errado só
// aparece em produção. Nenhum dos 3133 testes pega, porque o cliente é
// dublê em todos eles.
//
// Este arquivo é a fonte de verdade do lado do JavaScript. Ele não roda:
// são só `@typedef`, lidos pelo `tsc --noEmit` (`npm run typecheck`) nos
// arquivos marcados com `// @ts-check`.
//
// ---------- de onde saíram estes nomes ----------
// O plano mandava ler `supabase/esquema-atual.sql`, e ele é mesmo o
// retrato mais completo — mas é um retrato de 01/08/2026, e o banco
// andou desde então. Conferido contra as migrações posteriores, três
// coisas nele estão DESATUALIZADAS:
//
//   1. `obras.notes` NÃO EXISTE MAIS. Saiu em
//      supabase/notas-remover-de-obras.sql e virou a tabela
//      `obras_notas` — a RLS é por linha, e as políticas de amigo
//      entregavam a anotação privada junto com o resto da obra.
//   2. `perfis.share_id` e `perfis.share_enabled` também saíram
//      (supabase/share-remover-do-perfis.sql), pelo mesmo motivo: a
//      política "perfil público" entregava o token do link para
//      qualquer pessoa logada. Hoje moram em `perfis_share`.
//   3. Faltam as colunas e tabelas criadas depois — `volumes`,
//      `releituras`, `finalizacoes`, `resenha`, `midia_id`,
//      `visibilidade`, `titulo`, `feed_tipos`, `metas`, `seguidores`…
//
// Nada disso foi corrigido lá: o escopo desta mudança é `app-react/`, e
// mexer no retrato do banco é outro trabalho, com outra conferência.
// Fica registrado aqui, que é onde alguém vai procurar.
//
// ---------- o que este arquivo NÃO cobre ainda ----------
// Só as tabelas que os três services verificados usam. Faltam
// `atividades`, `comentarios`, `curtidas_atividade`, `colecoes`,
// `midias`, `buscas`, `capas`, `mensagens`, `grupo_mensagens`,
// `leituras`, `metas` e `erros` — elas entram junto com o `// @ts-check`
// dos services que as usam, um por vez. Ver `jsconfig.json`.

/**
 * Uma linha da tabela `public.obras`.
 *
 * `notes` não está aqui de propósito: a anotação privada mudou de
 * tabela. Quem quer a obra COM a anotação usa `Obra`, logo abaixo.
 *
 * @typedef {object} ObraLinha
 * @property {string} id
 * @property {string} user_id
 * @property {string} name
 * @property {string|null} [link]
 * @property {number|null} [chapter]
 * @property {"lendo"|"comecar"|"em_pausa"|"dropado"|"finalizado"} status  o CHECK `obras_status_check` (status-dropado.sql)
 * @property {boolean} favorite
 * @property {number|null} [rating]
 * @property {string|null} [cover_url]
 * @property {string[]} tags  inclui a tag reservada `_arquivada`
 * @property {number|null} [last_chapter]
 * @property {number|null} [first_chapter]
 * @property {string|null} [serie]  nome da pasta/coleção
 * @property {string|null} [compartilhada_de]  de quem a obra foi importada
 * @property {"lancamento"|"finalizada"|"pausada"} pub_status
 * @property {"manga"|"serie"|"dorama"|"anime"|"filme"|"livro"} tipo
 * @property {number|null} [temporada]
 * @property {unknown} [volumes]  mapa capítulo→volume (jsonb)
 * @property {unknown} [releituras]  jsonb, default '[]'
 * @property {unknown} [finalizacoes]  jsonb, default '[]'
 * @property {string|null} [resenha]
 * @property {boolean} [resenha_spoiler]
 * @property {string|null} [midia_id]  vínculo com o catálogo (midias.sql)
 * @property {string} created_at
 * @property {string} updated_at
 */

/**
 * A obra como o resto do app a conhece: a linha da tabela mais a
 * anotação privada, que o `estanteService` junta e separa.
 *
 * `notes_publica` é a marca "esta anotação aparece no meu perfil": mora
 * na mesma linha de `obras_notas` que o texto, e por isso viaja junto
 * com ele — nunca na `obras`.
 *
 * @typedef {ObraLinha & { notes?: string|null, notes_publica?: boolean }} Obra
 */

/**
 * Uma linha de `public.obras_notas` — a anotação privada, na tabela
 * cuja única política é "só o dono".
 *
 * @typedef {object} ObraNota
 * @property {string} obra_id  também é a chave primária
 * @property {string} user_id
 * @property {string|null} [texto]
 * @property {boolean} [publica]  só a `estante_do_perfil` lê isto
 * @property {string} updated_at
 */

/**
 * Uma linha de `public.perfis`.
 *
 * `share_id` e `share_enabled` NÃO estão aqui: saíram para
 * `perfis_share`. O `perfilService` mescla os dois na leitura, então o
 * resto do app continua vendo um objeto só — ver `PerfilCompleto`.
 *
 * As dez últimas são da Fase 2 (supabase/perfil-fase-2.sql), todas
 * anuláveis, e nulo quer dizer "como era antes" — ver o cabeçalho
 * daquele arquivo.
 *
 * ---------- as colunas, e o que cada uma quer dizer ----------
 * `username` é o @nick. `visibilidade` governa perfil e feed;
 * `estante_visivel` governa obras e notas — são eixos separados.
 * `titulo` é o selo escolhido entre as conquistas, guardado por NOME
 * (ver o cabeçalho de `lib/conquistas.js`). `cor_destaque` é um id de
 * `lib/paletaPerfil.js`, e `destaques` são até 4 ids de obra na ordem
 * da vitrine.
 *
 * Da Fase 2: `banner_url` aponta para o bucket `banners` deste projeto;
 * `moldura` é um id de `lib/molduras.js`; `insignias` são até 3 ids de
 * conquista; o status são três colunas juntas, e sem `status_expira_em`
 * não há status; `lendo_agora` nulo quer dizer "escolha automática";
 * `obra_da_vez` é uuid de obra do dono; `lista_destaque` é o `share_id`
 * de uma coleção do dono; `ordem_modulos` são ids de
 * `features/perfil/modulos.js`.
 *
 * ---------- por que nenhuma descrição fica ao lado da tag ----------
 * Elas ficavam, e a lista era truncada: com descrição escrita depois do
 * nome da propriedade, o `tsc` parou de enxergar as três últimas —
 * `obra_da_vez`, `lista_destaque` e `ordem_modulos` — e acusou `TS2339`
 * no `socialService`, longe daqui. Um parágrafo solto entre as
 * `@property` fazia pior: apagava as dez de uma vez.
 *
 * Não sei dizer a regra exata do parser — outros typedefs DESTE arquivo
 * têm descrição ao lado da tag e funcionam. Então isto não virou teste,
 * porque eu não sei escrever a regra que ele conferiria, e um teste que
 * chuta a regra reprova código que funciona.
 *
 * O que guarda de verdade é o `npm run typecheck`, que foi quem pegou.
 * O que faltava era saber a causa quando ele acusa `TS2339` numa
 * propriedade que está escrita bem aqui — e é isso que este parágrafo
 * resolve. Se acontecer de novo: as `@property` viram lista corrida, sem
 * texto entre elas nem depois delas, e a explicação sobe para cá.
 *
 * @typedef {object} PerfilLinha
 * @property {string} user_id
 * @property {string|null} [display_name]
 * @property {string|null} [username]
 * @property {string|null} [avatar_url]
 * @property {string|null} [bio]
 * @property {"privado"|"amigos"|"publico"} [visibilidade]
 * @property {"privado"|"amigos"|"publico"} [estante_visivel]
 * @property {string|null} [titulo]
 * @property {string|null} [cor_destaque]
 * @property {string[]|null} [destaques]
 * @property {string[]} [feed_tipos]
 * @property {string|null} [banner_url]
 * @property {string|null} [moldura]
 * @property {string|null} [moldura_cor]
 * @property {string[]|null} [insignias]
 * @property {string|null} [status_emoji]
 * @property {string|null} [status_texto]
 * @property {string|null} [status_expira_em]
 * @property {string|null} [lendo_agora]
 * @property {string|null} [obra_da_vez]
 * @property {string|null} [lista_destaque]
 * @property {string[]|null} [ordem_modulos]
 * @property {boolean|null} [mostrar_nivel]
 */

/**
 * O que o `nomesDe` entrega por pessoa: o recorte LEVE do perfil, o que
 * cabe ao lado de um nome numa lista. Nunca `undefined` — quem lê isto
 * desenha, e uma tela não trata ausência de campo.
 *
 * @typedef {object} NomeDePerfil
 * @property {string} nome
 * @property {string} nick
 * @property {string} avatarUrl
 * @property {string} bio
 * @property {string|null} estanteVisivel
 * @property {string|null} titulo
 * @property {string|null} cor
 * @property {string|null} moldura
 * @property {string|null} molduraCor
 * @property {string[]} insignias
 * @property {string|null} statusEmoji
 * @property {string|null} statusTexto
 * @property {string|null} statusExpiraEm  ISO; quem desenha compara com o relógio
 */

/**
 * O que o `aparenciaDe` entrega: a personalização INTEIRA de uma pessoa,
 * para as telas que mostram uma de cada vez (o perfil, a estante).
 *
 * É a irmã da `AparenciaPublica` — os mesmos campos, mais o
 * `statusExpiraEm`. A pública não o traz porque lá o corte já foi feito
 * pelo banco; aqui a tela compara com o relógio a cada desenho.
 *
 * @typedef {AparenciaPublica & { statusExpiraEm: string|null }} AparenciaDePerfil
 */

/**
 * O que a `aparencia_publica` entrega para quem abre o link `?share=`.
 *
 * Não é uma linha de `perfis`: é o recorte PÚBLICO dela, já normalizado
 * pelo `publicaService` — nomes em camelCase, nunca `undefined`, e o
 * status já filtrado pelo prazo dentro do banco.
 *
 * @typedef {object} AparenciaPublica
 * @property {string|null} titulo
 * @property {string|null} cor
 * @property {string[]} destaques
 * @property {string|null} banner
 * @property {string|null} moldura
 * @property {string|null} molduraCor
 * @property {string[]} insignias
 * @property {string|null} statusEmoji
 * @property {string|null} statusTexto
 * @property {string|null} lendoAgora
 * @property {string|null} obraDaVez
 * @property {string|null} listaDestaque
 * @property {string[]} ordemModulos
 * @property {boolean} mostrarNivel  falso só quando a pessoa desligou
 * @property {string|null} [visibilidade]  cru; passe por `visibilidadeDe`
 */

/**
 * Uma linha de `public.perfis_share` — o token do link público.
 *
 * @typedef {object} PerfilShare
 * @property {string} user_id
 * @property {string} share_id
 * @property {boolean} share_enabled
 */

/**
 * O que o `perfilService` entrega: o perfil com o token junto, que é a
 * forma que as telas sempre viram.
 *
 * @typedef {PerfilLinha & Partial<PerfilShare>} PerfilCompleto
 */

/**
 * Uma linha de `public.amizades`.
 *
 * `de` não tem default no banco — é a única coluna de dono do app sem
 * `auth.uid()`, e omiti-la faz a política de insert recusar.
 *
 * @typedef {object} Amizade
 * @property {string} id
 * @property {string} de
 * @property {string} para
 * @property {"pendente"|"aceita"} status
 * @property {string} created_at
 */

/**
 * Uma linha de `public.grupos`.
 *
 * @typedef {object} Grupo
 * @property {string} id
 * @property {string} nome
 * @property {string} dono
 * @property {string|null} [emoji]
 * @property {string} created_at
 * @property {string|null} [obra_nome]  a obra do clube (supabase/grupo-clube.sql)
 * @property {string|null} [obra_tipo]
 */

/**
 * Uma linha de `public.grupo_membros`. A chave primária é o par.
 *
 * @typedef {object} GrupoMembro
 * @property {string} grupo_id
 * @property {string} user_id
 * @property {"dono"|"membro"} papel
 * @property {string} entrou_em
 */

/**
 * Uma linha de `public.curtidas`. A chave primária é o par.
 *
 * @typedef {object} Curtida
 * @property {string} obra_id
 * @property {string} user_id
 * @property {string} created_at
 */

/**
 * Uma linha de `public.denuncias` — ver supabase/denuncias.sql.
 *
 * Só o que o app LÊ está aqui, e a lista curta é a metade interessante:
 * a leitura é a das próprias denúncias, e `denunciante_id`,
 * `alvo_id`, `alvo_dono_id` e `detalhes` não são pedidos por ela. Quem
 * escreve tudo isso é a função `denunciar`, no banco, a partir do alvo
 * e do `auth.uid()` — nada vem da tela.
 *
 * @typedef {object} Denuncia
 * @property {string} id
 * @property {"perfil"|"obra"|"mensagem"|"mensagem_grupo"|"publicacao"|"comentario"} tipo_alvo
 * @property {string|null} alvo_titulo
 * @property {"spam"|"assedio"|"ofensivo"|"sexual"|"ilegal"|"enganosa"|"direitos"|"outro"} motivo
 * @property {"pendente"|"em_analise"|"resolvida"|"rejeitada"|"cancelada"} status
 * @property {string} created_at
 */

/**
 * Uma linha de `public.depoimentos` — ver supabase/depoimentos.sql.
 *
 * O que um amigo escreveu sobre alguém, e o que o dono decidiu sobre
 * isso. `status` nasce `pendente` por gatilho (o cliente não escolhe), o
 * dono só mexe nele, e o autor só mexe em `texto` — mexer volta a
 * `pendente`. `oculto` é o estado que ninguém escolheu: a amizade acabou.
 *
 * @typedef {object} Depoimento
 * @property {string} id
 * @property {string} autor_id
 * @property {string} dono_id
 * @property {string} texto
 * @property {"pendente"|"aprovado"|"recusado"|"oculto"} status
 * @property {string} created_at
 * @property {string} updated_at
 */

/**
 * Uma linha de `public.metas` — ver supabase/meta-semanal.sql.
 *
 * Uma linha por pessoa, criada na primeira gravação e nunca apagada: é
 * por isso que o `salvarMeta` usa `upsert` em vez de decidir entre
 * insert e update, o que exigiria uma leitura antes de cada capítulo
 * marcado.
 *
 * `semana` é a segunda-feira da semana corrente, em ISO — a chave que
 * faz o contador zerar sozinho na virada em vez de precisar de um job.
 *
 * @typedef {object} Meta
 * @property {string} user_id
 * @property {number} alvo
 * @property {string} semana
 * @property {number} lidos
 * @property {string} [updated_at]
 */

/**
 * Uma linha de `public.bloqueios` — ver supabase/bloqueio.sql.
 *
 * `bloqueador` NÃO está aqui, e a ausência é a regra: a política de
 * SELECT só entrega as linhas em que ele é o `auth.uid()` de quem
 * pergunta, então pedi-lo seria pedir de volta o que já se sabe. O
 * `meusBloqueios` não o busca por isso.
 *
 * A chave primária é o par, como em `seguidores`: bloquear duas vezes
 * não é um estado que exista.
 *
 * @typedef {object} Bloqueio
 * @property {string} bloqueado
 * @property {string} created_at
 */

/**
 * Uma linha de `public.molduras_cedidas` (`supabase/molduras-cedidas.sql`):
 * a moldura que o painel cedeu a uma conta, sem conquista. A conta só
 * LÊ as próprias linhas; ninguém escreve pela API. A chave primária é o
 * par, como em `seguidores`.
 *
 * @typedef {object} MolduraCedida
 * @property {string} user_id
 * @property {string} moldura
 * @property {string} cedida_em
 */

/**
 * Uma linha de `public.seguidores`. A chave primária é o par: seguir
 * duas vezes não é um estado que exista.
 *
 * @typedef {object} Seguidor
 * @property {string} seguidor
 * @property {string} seguido
 * @property {string} created_at
 */

/**
 * Uma linha de `public.visitas`.
 *
 * `total` é `bigint`: o PostgREST serializa isso como TEXTO em algumas
 * configurações, então quem for comparar precisa passar por `Number()`
 * — não por `typeof x === "number"`.
 *
 * @typedef {object} Visita
 * @property {string} dono
 * @property {number|string} total
 */

/**
 * Uma linha de `public.push_inscricoes` — uma por aparelho.
 *
 * @typedef {object} PushInscricao
 * @property {string} id
 * @property {string} user_id
 * @property {string} endpoint  é ele que tem a chave única
 * @property {string} p256dh
 * @property {string} auth
 * @property {string} created_at
 */

/**
 * Uma linha de `public.midias` — o catálogo canônico, compartilhado
 * entre todas as contas. Nada aqui é de ninguém: a linha descreve a
 * OBRA, e o que cada pessoa fez com ela mora em `obras`.
 *
 * ---------- as colunas vieram de dois arquivos ----------
 * `supabase/midias.sql` criou a tabela; `supabase/busca-cache.sql`
 * acrescentou `total`, `pub`, `vezes_buscada` e `buscada_em` depois,
 * quando a `midias` passou a servir de cache de busca compartilhado.
 * Quem procurar só o primeiro arquivo não encontra as quatro últimas.
 *
 * ---------- `pub` nulo NÃO é "em lançamento" ----------
 * Em `obras`, `pub_status` tem default e o `pubDe` do lib/publicacao.js
 * trata o desconhecido como lançamento. Aqui a coluna é nullable e sem
 * default: nulo quer dizer que NINGUÉM confirmou a situação ainda, e
 * escrever "Em lançamento" por cima disso seria inventar o dado. A
 * mesma diferença vale para `total` e `ano`.
 *
 * @typedef {object} MidiaLinha
 * @property {string} id
 * @property {"manga"|"serie"|"dorama"|"anime"|"filme"|"livro"} tipo
 * @property {string} titulo
 * @property {string[]} titulo_alt  romaji, nativo, sinônimos
 * @property {string|null} [sinopse]  já limpa de HTML pelo app
 * @property {string|null} [capa_url]
 * @property {string[]} generos  em inglês ou português, como vieram
 * @property {number|null} [ano]
 * @property {"WINTER"|"SPRING"|"SUMMER"|"FALL"|null} [temporada_lancamento]
 * @property {boolean} adulto
 * @property {unknown} ids_externos  jsonb; todo valor é texto (ver catalogo.js)
 * @property {string|null} [fonte]  quem escreveu a linha primeiro
 * @property {number|null} [total]  capítulos/episódios/páginas conhecidos
 * @property {"lancamento"|"finalizada"|"pausada"|null} [pub]
 * @property {number} vezes_buscada
 * @property {string|null} [buscada_em]
 * @property {string} atualizado_em
 * @property {string} criado_em
 */

/**
 * O que a estante de um AMIGO devolve. Não é a obra inteira de
 * propósito: `select("*")` trazia a anotação privada junto, e o que a
 * interface não mostra também não deve descer (ver `COLUNAS_VISIVEIS`
 * no socialService).
 *
 * `nota` é a anotação que o dono MARCOU para aparecer no perfil. Vem da
 * `estante_do_perfil` já filtrada — a função só a devolve quando
 * `obras_notas.publica` é verdadeiro —, e é opcional porque some em dois
 * casos: obra sem marca, e banco onde o `notas-no-perfil.sql` ainda não
 * foi rodado.
 *
 * @typedef {Pick<ObraLinha, "id"|"user_id"|"name"|"chapter"|"last_chapter"|"status"|"tipo"|"cover_url"|"favorite"|"rating"|"tags"|"updated_at"> & { midia_id?: string|null, nota?: string|null }} ObraVisivel
 */

/**
 * O recorte que a Trilha e o Ranking pedem: só o que entra na
 * comparação de progresso.
 *
 * @typedef {Pick<ObraLinha, "user_id"|"chapter"|"status"|"updated_at">} ObraDeProgresso
 */

/**
 * O recorte da Trilha, que precisa do nome para desenhar a linha.
 *
 * @typedef {ObraDeProgresso & Pick<ObraLinha, "name"|"last_chapter"> & { midia_id?: string|null }} ObraDaTrilha
 */

/**
 * O recorte do ranking "Mangás/Manhwas" no cálculo local: o que a regra
 * de `pontosDeManga` (lib/ranking.js) olha, e nada além.
 *
 * @typedef {ObraDeProgresso & Pick<ObraLinha, "tipo"|"tags"|"last_chapter"|"finalizacoes">} ObraDoRankingDeMangas
 */

// Só `@typedef` moram aqui, e um módulo sem exportação nenhuma não é
// módulo — sem esta linha o `import("./tabelas")` dos services não
// enxerga nada.
export {};
