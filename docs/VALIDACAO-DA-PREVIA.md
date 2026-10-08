# Conferência da prévia: sincronização e resultados de gravação

Roteiro de QA para o PR #337, empilhado sobre o PR #336. Este documento
não registra testes já realizados: cada item abaixo precisa de evidência
da revisão que está sendo conferida.

## Antes de entrar

- [ ] Registrar SHA completo, URL imutável da prévia e horário da conferência.
- [ ] Confirmar que o deploy do Cloudflare Pages terminou para esse SHA.
- [ ] Abrir a URL no navegador e registrar qual tela apareceu.
- [ ] Distinguir a tela de entrada do Estanty de uma barreira do Cloudflare
      Access ou WAF. Deploy aprovado não comprova acesso ao aplicativo.
- [ ] Se houver bloqueio, registrar a mensagem e parar nessa etapa; não
      desativar proteção nem tratar a senha do Estanty como acesso ao Cloudflare.
- [ ] Confirmar qual projeto Supabase a prévia usa antes de qualquer gravação.
      Uma URL de preview não garante um banco separado de produção.

## Com conta de teste e gravações autorizadas

Usar somente dados sintéticos identificáveis. Não executar SQL, publicar Edge
Functions ou alterar permissões como parte deste roteiro.

- [ ] Salvar uma obra online: confirmar sucesso e uma única obra após recarregar.
- [ ] Sem rede, editar progresso: conferir aviso de pendência; restaurar a rede
      e recarregar para conferir o resultado final, sem repetir a leitura.
- [ ] Criar uma obra offline e reconectar: conferir uma única obra, com os mesmos
      dados, inclusive anotações e edições feitas antes da sincronização.
- [ ] Em duas abas da mesma origem, conferir a sincronização sem duplicação.
      Não assumir ordenação estrita de criar/excluir em voo sem Web Locks.
- [ ] Ao sair da conta com operação pendente, conferir que avisos, temporizadores
      e Desfazer não alteram a conta que entrar depois.

## Casos que precisam de ambiente controlado

Recusa de gravação, resposta perdida após aceite, falta de espaço local e
lotes com sucesso parcial precisam de simulação controlada. Não provocar
essas falhas alterando políticas ou dados reais. Os testes automatizados
devem distinguir confirmação, pendência, recusa e salvamento parcial;
“salvo no aparelho” exige persistência local bem-sucedida.

## Registro do resultado

Anotar SHA, URL, navegador, conta de teste (sem senha), cenário, resultado
esperado e observado. Separar **aprovado**, **falhou**, **bloqueado** e
**não executado**. Não declarar o fluxo autenticado aprovado apenas porque
a tela de entrada abriu.
