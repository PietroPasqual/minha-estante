# 0080 — "Ler agora" na tela da obra

Data: 2026-12-08
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 3 do roteiro "Estanty mobile: o essencial". A
sessão de leitura só começava pela aba Ler, onde era preciso achar a obra
de novo na mesa ou na busca, mesmo para quem já estava na tela dela.

## O que mudou

- **O botão "Ler agora"** fica no cartão do contador, logo abaixo do
  `−`/número/`+1`. É a ação principal da tela (vermelho cheio). Na obra
  finalizada ele não aparece: o caminho continua sendo o Reler.
- **`recursos/sessao/lerAgora.ts`** decide, com a sessão guardada no
  aparelho, por um controle próprio (o mesmo `criarControleDaSessao` da
  aba Ler):
  - **sem sessão:** começa uma com a obra (`iniciarSessaoLeitura`);
  - **sessão só do cronômetro, sem obra:** põe a obra nela sem perguntar,
    como a aba Ler faz ao tocar numa obra da mesa;
  - **sessão da mesma obra:** não mexe;
  - **sessão de outra obra:** pede confirmação ("Trocar a leitura para
    X?"). Confirmada, troca a obra e **mantém o cronômetro**
    (`definirObraDaSessao`), como o "Trocar a obra" da aba Ler;
  - **sessão de mais de 24 h:** não mexe. A aba Ler já pergunta o que
    fazer com ela.
- Em todos os casos, menos na troca cancelada, a tela leva à aba Ler. A
  aba relê o SQLite ao ganhar foco, então a sessão nova aparece sem nada a
  mais.

### Por que manter o cronômetro na troca

A máquina tem também o caminho `confirmarTrocaSessao`, que começa uma
sessão nova e zera o tempo. O dono escolheu manter o cronômetro, como o
"Trocar a obra" da aba Ler: os dois lugares fazem a mesma coisa.

## Testes

- `ler-agora.test.ts`: os cinco casos acima e a troca confirmada, que
  mantém o `criadaEm` da sessão.
- `detalhe-tela.test.tsx`: sem sessão, o toque começa a sessão e abre a
  aba Ler; com outra obra, pergunta, e só troca ao confirmar; cancelar
  deixa a sessão como estava; a finalizada não tem o botão.

## Rollback

Reverter o commit. Nada no banco (a sessão já era guardada no aparelho),
nada de dependência nova.
