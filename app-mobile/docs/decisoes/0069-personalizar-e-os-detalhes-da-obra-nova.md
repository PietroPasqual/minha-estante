# 0069 — Personalizar (moldura, cores, status) e os detalhes da obra nova

Data: 2026-12-04
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16o. O dono pediu: "Já dá pra mudar as molduras
pelo app e pode adicionar mais algumas opções de customização como o
site e pode melhorar o que pode ser feito ao adicionar a obra". Até o
16n, o app só mostrava a moldura escolhida no site (ADR 0067).

## A decisão

1. **Uma tela, `app/personalizar.tsx`**, com os cartões "Foto e moldura"
   e "Ao lado do seu nome" das Configurações do site: a prévia no alto (o
   avatar vivo, o nome e o status), a moldura, a cor da moldura (só com
   moldura), a cor do perfil (`cor_destaque`) e o status. Cada toque
   grava na hora, como no site. Entra pelas Configurações → Aparência
   ("Moldura, cores e status") e pelo botão "Personalizar" do Perfil.
2. **O catálogo vem do site, gerado.** O `scripts/gerar-molduras.mjs`
   passa a copiar também `MOLDURAS` (id, nome, requisito) e o nome de
   cada cor da paleta para o `pacote.ts`. As regras de liberar
   (`recursos/molduras/catalogo.ts`) são as do `lib/molduras.js`: uma
   conquista, uma sequência de dias ou só de presente.
3. **A moldura guardada conta como liberada.** O aparelho guarda 182
   dias de leitura (ADR 0039); o site, a história inteira. Sem essa
   regra, quem ganhou a Chama há um ano a veria trancada no app.
   Consequência: quem troca para outra no app pode ver a de antes
   trancada (se o aparelho não enxerga o requisito) — volta pelo site.
4. **As de presente** (Soneca, Inverno) só aparecem para quem as ganhou:
   o app passa a ler `molduras_cedidas` (só a coluna `moldura`, só a
   própria conta pela RLS; falha vira lista vazia).
5. **O banco não confere requisito** (só o id da moldura e da cor): a
   conferência é a do app, como a do site. Ninguém ganha com burlar:
   é enfeite do próprio perfil.
6. **O status:** emoji, frase (1 a 60, uma linha) e prazo (hoje, 4 h,
   3 dias, 1 semana com 1 h de folga contra o relógio adiantado, ou para
   sempre), os CHECKs do banco. O emoji é escolhido entre oito, e não
   digitado: contar grafema pede o `Intl.Segmenter`, que o Hermes não
   garante. A sugestão "📖 lendo X" vem da obra em "Lendo agora". O
   Perfil mostra o status que vale ao lado do nome; o vencido some sem
   esperar o servidor.
7. **`salvarAparencia`** (servico.ts): grava só o pedido, confere campo
   a campo o que o servidor devolveu (o prazo pelo instante, porque volta
   como `+00:00`), guarda no aparelho e avisa o topo (`guardarAparencia`).
8. **Nova obra, "Mais detalhes"** (fechado por padrão, com a contagem do
   que já foi preenchido): nota, favorito, pasta, link, capa por
   endereço, capítulo inicial, temporada (só nos tipos que têm) e a
   anotação (privada ou no perfil) — o que o "Adicionar" da web aceita.
   Tudo é conferido **antes** de a obra entrar (`nucleo/novaObra.ts`, com
   os `conferir*` dos CHECKs); a capa vai no próprio `adicionar`, o resto
   pela porta das edições (`mudarCampos`, `mudarNota`), na obra já no
   aparelho. Se essa segunda gravação falhar, a tela fecha mesmo assim
   (a obra entrou; salvar de novo a duplicaria) e o erro vai ao registro.

## O que ficou de fora

- A **foto** e o **banner**: subir imagem pede o Storage, que o app não
  usa. Continuam no site.
- Os **blocos do perfil** (ordem e visibilidade das seções do site).

## Medido nesta execução

- `npm run conferir`: 142 suítes, 3 731 testes, linhas 95,15%. Novos:
  `personalizar-nucleo` (catálogo, status, detalhes), `personalizar-tela`
  (8); casos novos em `perfil-servico`, `perfil-tela`, `nova-tela`,
  `conta-tela`.
- Orçamento: iOS 5 431 605 bytes, Android 6 698 517 (+32 KiB nas duas);
  folga de 224 KiB. O teto não mudou.
- Prévia web (escuro): Personalizar inteiro, trocar para o Anel (o topo e
  a prévia trocam), publicar status, o Perfil com o status e o botão, a
  Nova obra com os detalhes abertos; sem erro de página.

## Rollback

Reverter o commit do Passo 16o: some a tela, o status no Perfil, a linha
nas Configurações, o "Mais detalhes" e as colunas de status no cabeçalho
de `perfis`. O pacote das molduras volta sem o catálogo.

## Complemento: o esqueleto, a prévia e o progresso das molduras (Fase 4, passo 2, 10/12)

- **Carregando, a tela mostra o esqueleto dela** no lugar da rodinha: o
  cartão da prévia com o avatar e três linhas, um título e quatro opções
  em grade. Tudo fica numa `View` com o nome "Carregando", que o leitor
  de tela lê e o teste espera sumir.
- **A prévia diz que é prévia:** "PRÉVIA DO PERFIL" em vermelho, no
  `rotulo` (11). A proposta dizia "ao vivo", mas a prévia mostra o que já
  está salvo, e não o que se digita.
- **O status na prévia fica na caixa do Perfil**: fundo `surface2`, faixa
  vermelha de 3 à esquerda e canto pequeno, como em `app/perfil.tsx`.
- **A moldura trancada mostra o progresso numa barrinha de 4** embaixo da
  dica, preenchida em dourado (só preenchimento, ADR 0062) sobre uma
  trilha em `linha`. A barrinha fica fora do leitor de tela; a dica
  continua com o "(1/10)".
- **As opções, os emojis e as cores respondem ao toque** numa `View` de
  dentro. O `Pressable` guarda o tamanho (48, 48×48 e 44), a borda, o
  papel e o estado.

### Testes

`personalizar-tela.test.tsx`: o esqueleto com o nome "Carregando", o
rótulo e a caixa do status na prévia, a barrinha da trancada (10% para
1 de 10) e nenhuma na liberada, e o fundo de toque na peça de dentro.

## Complemento: o esqueleto e o selo no seletor de capas (Fase 4, passo 4, 10/12)

- **Buscando, o seletor mostra quatro capas de esqueleto** numa `View`
  com o nome "Buscando capas", no tamanho exato da moldura (72×100: a capa
  de 64×92, o respiro de 2 e a borda de 2). Quando as capas chegam, nada
  pula. A rodinha sai do botão; ele fica com a lupa, "Procurando capas…" e
  o estado ocupado.
- **A capa escolhida ganha um selo ✓** de 20×20 no canto de cima, em
  vermelho com o ✓ em `sobreRed`, e uma borda fina na `surface` para não
  sumir numa capa vermelha. O selo fica fora do leitor de tela: o estado
  "selecionada" já diz isso. O ✓ tem o teto dos símbolos em caixa fixa.
- **A moldura tem 2 em todas as capas**, vermelha na escolhida e em
  `linha` nas outras. Antes a escolhida tinha 3 e empurrava a fileira.
- **O botão sobe para 48** e, como as miniaturas, responde ao toque numa
  `View` de dentro.
- Em 320, as quatro capas quebram em 3 + 1, como antes; o esqueleto quebra
  do mesmo jeito.

### Testes

`escolher-capa.test.tsx`: as quatro peças em "Buscando capas" no tamanho
da moldura e nenhuma rodinha, o selo só na escolhida, a mesma borda nas
duas, o botão com 48 e o toque na peça de dentro. `movimento-e-escala`
conta o ✓ entre os símbolos com teto.
