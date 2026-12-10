# 0031 — A Descobrir e o vínculo com o catálogo

Data: 2026-10-01
Situação: aceita. O teto proposto no ADR 0030, de que este passo dependia, foi aceito pelo dono em 01/10 (e subiu de novo no 9f).
Contexto do passo: Passo 9e do prompt mestre

## O que a produção disse (contagens agregadas, 01/10)

- **260 das 1.029 obras têm `midia_id`** (35 contas); o catálogo tem 233
  mídias. A Edge Function `catalogo-verificado` está publicada e ativa (v2).
- **"Em alta" está vazio de verdade**: a tabela `em_alta` tem zero linhas
  (o job de hora em hora existe), com 5 pessoas ativas em 7 dias — o piso é
  três pessoas na mesma obra. As duas funções exigem `auth.uid()`; chamadas
  sem sessão devolvem zero, e por isso a medida foi feita nas tabelas.
- **"Populares de sempre" tem 17 obras elegíveis** (a função mostra 10); a
  mais popular está em 7 estantes.
- 113 obras de mangá ou anime em leitura ou em pausa (o alvo aproximado da
  conferida de capítulos). Os gêneros do catálogo vêm em inglês: 31 nomes
  distintos.

## O recorte

O 9e proposto era "Descobrir, `midia_id` e as novidades de capítulo". O
diagnóstico partiu em três:

- **9e (este): a Descobrir e o vínculo.** As duas listas, a ficha da mídia,
  o botão que adiciona ou leva à obra, e o vínculo na Nova obra.
- **9f: as novidades de capítulo.** É a conferida diária da web
  (`conferirNovidades`): o `buscarCapitulos` com o cache do catálogo e
  três fontes cruzadas (MangaDex, AniList, MangaUpdates), a comparação de
  título, o "nunca rebaixar o total", a coluna `pub_status`, o registro
  dos totais conhecidos e o aviso do sistema. É rede, regra e agenda — um
  passo próprio.
- **9g: o "Para você".** Recomendações por gênero e por obra parecida
  (AniList e TMDB), com preferências e dispensas guardadas.

## Decisões

### As regras vêm da web, por vetor

`gerar-vinculo.mjs` (17 geradores agora) grava o que a web responde para:
`indiceDaEstante` e `chaveDaMidia` (`lib/vinculoCatalogo.js`), os ids que
o `paraMidia` manda (`lib/catalogo.js`), `seloDaComunidade`
(`lib/comunidade.js`), `PUB` (`lib/publicacao.js`), `cortar`/`resumo`
(`lib/sinopse.js`) e `emPortugues` (`lib/generos.js`). No app,
`emPortugues` é o `nomeDeGenero` que já existia com o "passa como veio"
da web — e o vetor confere isso nos 31 gêneros do catálogo de produção.

### "Já está na minha estante?" — o vínculo, ou o nome com o tipo

A pergunta de toda tela de descoberta. O `midia_id` ganha quando existe;
sem ele, o nome só vale junto do tipo (o mangá e o anime de "Vinland
Saga" são duas obras). Para isso o `midia_id` desce, mora no SQLite (a
migração do 9a) e sobe no insert — só uuid, porque é chave estrangeira e
um valor errado mataria a operação na quarentena. Sem vínculo, a coluna
nem vai, como na web.

### A tela

A aba "Em alta" da web, menos o "Para você": a busca no topo (leva à Nova
obra, que já procura no catálogo), "Em alta esta semana" em lista,
"Populares de sempre" em carrossel. Cada lista responde por si: carregando,
quebrada (com "Tentar novamente") ou vazia, com a frase da web. "Em alta"
vazio diz o que falta acontecer ("quando três ou mais pessoas mexerem na
mesma obra numa semana"); a tira das populares some quando não tem nada.

Cada item tem dois alvos irmãos: o corpo abre a ficha, o botão do fim
adiciona. O botão é um só em toda a Descobrir: "＋ Fila" (rótulo acessível
"Adicionar X na Fila") ou, se a mídia já está na estante, "Ver na estante".

### A ficha

Abre cheia com o que a lista sabia e completa com a linha de `midias`
(colunas por extenso: as de manutenção do catálogo ficam de fora). Sinopse
com "Ler mais", até seis gêneros em português, ano, situação, total, a
nota da comunidade escrita por extenso e a sua nota, se houver. Obra
adulta não tem sinopse nem gênero na descoberta. "Ainda não tem descrição"
e "não deu para buscar" são frases diferentes, e só a segunda oferece
tentar de novo. Abrir a ficha nunca escreve no catálogo.

### Adicionar

Como na web: nome e capa da mídia, capítulo 0, status Fila, e o vínculo.
A gravação é local e vai pela fila de sync — funciona sem rede. A
estante é relida no toque (a obra pode ter entrado por outro caminho
depois de a tela desenhar) e a trava contra o toque dobrado é por mídia,
na tela: o botão desligado sozinho não basta, porque dois toques no mesmo
quadro veem o mesmo estado.

### O vínculo na Nova obra

O `usarSugestao` da web: escolher uma sugestão manda os ids externos à
`catalogo-verificado` e **não espera**. Salvar usa o vínculo se ele já
chegou; senão, a obra vai sem ele — o estado de 769 das 1.029 obras, que
não atrapalha nada. Escolher de novo apaga o anterior na hora, e trocar o
tipo também (o vínculo é com o registro de um tipo). Toda falha — sem
rede, cota, resposta estranha, oito segundos sem resposta — vira "sem
vínculo", e nunca impede de salvar. A lógica mora fora do React
(`vinculoDaEscolha.ts`) para ter teste próprio; a tela tem o seu.

### O que NÃO entrou, e por quê

- **Escrever no cache compartilhado de busca** (`registrar_busca`): a web
  registra a escolha para a próxima pessoa não precisar ir à API. É a
  assimetria "ler sem contribuir" que o ADR 0017 deixou para o dono.
- **Vincular uma obra que já existe** (o `vincularExistente` da web): pede
  busca no catálogo dentro do editar, que o app não tem.
- **A nota da comunidade nos cards da estante**: a web mostra; aqui só na
  ficha. Entra quando o card ganhar espaço para ela.

## Custo

Bundle **+36,4 KiB por plataforma**, só JavaScript (iOS 4.628.011 bytes,
Android 5.895.322), medido numa cópia limpa. **Cabe no teto proposto no
ADR 0030** (folga de 65 KiB nas duas); no teto antigo, o iOS passaria por
38.011 bytes. Se o dono recusar o teto novo, este passo também não cabe.

## Mutações

Quarenta e uma. Na primeira rodada, cinco das trinta e oito escaparam e
ganharam caso: o corte de sinopse no fim exato de uma palavra (caso novo
no vetor), o erro com corpo no vínculo, escolher de novo depois de o
vínculo ter chegado, a releitura da estante no toque, e a troca de tipo
na Nova obra (que ganhou teste de tela, com mais três mutações). Uma
sexta era código morto — a guarda `if (enviando)` do botão, que lia o
estado do mesmo quadro — e saiu.

## Riscos

- Nada disto rodou num aparelho. A Descobrir montada tem teste com o
  roteador, o repositório e a fonte de mentira; a rolagem do carrossel e a
  folha da ficha num Android pequeno só se conferem no dedo.
- "Em alta" vai aparecer vazio para quase todo mundo enquanto o app for
  pequeno — é o dado, e a tela diz por quê.
- O vínculo depende da Edge Function e das fontes dela; quando falham, a
  obra salva sem vínculo e ninguém vê erro (de propósito, como na web). O
  app registra um aviso no log, sem dado da obra.

## Complemento: o rodapé fixo, as notas e o carregamento (Fase 2, passo 4, 09/12)

- **"Fechar" e o botão de adicionar ficam num rodapé fixo**, fora da
  rolagem, com uma linha fina em cima. Antes eles rolavam junto com a
  sinopse: depois do "Ler mais", a pessoa precisava rolar até o fim para
  fechar ou adicionar. A folha continua com no máximo 85% da altura, e só
  o miolo rola. O "Fechar" fica mais claro sob o dedo.
- **Cada nota é um selo** no amarelo das notas (`badgeRatingBg` com
  `badgeRatingInk`, um par que já passa AA nos dois temas), com o mesmo
  texto que diz de onde a nota veio.
- **O carregamento são três linhas de esqueleto** no lugar da sinopse, e
  não mais "carregando detalhes…" escrito. A frase continua como nome
  acessível do conjunto.
- **A folha não ganhou a alça no topo**, que a proposta pedia. A alça
  promete arrastar para fechar, e a folha não faz isso: fecha pelo
  "Fechar", pelo voltar ou tocando fora.

### Testes

`descobrir-tela.test.tsx`: as notas com o fundo e a tinta do selo; três
esqueletos com o nome "carregando detalhes…" (o teste que procurava a
frase escrita passa a procurá-la pelo nome); o rodapé fora da rolagem,
com "Fechar" e o botão de adicionar, mesmo com a sinopse inteira.
