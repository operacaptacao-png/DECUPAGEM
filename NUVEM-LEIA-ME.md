# Sincronização opcional — Meu Roteiro

Integração de interface com o Worker https://cenacurta-roteiros-api.costarevson.workers.dev e Cloudflare D1.

- Arquivos originais ficam em localStorage (`meu_roteiro_bd`).
- Sem clicar **Ativar nuvem grátis**, nenhum roteiro é enviado.
- Ao ativar a nuvem, é criada uma chave privada de recuperação. O hash SHA-256 é registrado no D1; a chave fica armazenada no navegador e deve ser copiada pelo usuário.
- O fluxo de retorno por chave faz uma fusão das versões locais e remotas. Se houver divergência, uma cópia local separada é criada, sem descartar o texto.
- Envios e exclusões pendentes são registrados no localStorage e retomados ao reconectar ou abrir o aplicativo.
- Servidor: 100 roteiros por chave, limite de conteúdo de 200 mil caracteres, até 10 versões anteriores por roteiro.
- A mensagem de healthcheck apenas confirma que o banco pode ser consultado. Para validar o conjunto, teste em dois navegadores com uma chave criada no primeiro.
- Limitação: scripts grandes, excesso de dados no localStorage ou o serviço fora do ar podem interromper a sincronização. Sempre mantenha backups exportados.
- Segurança: a chave é um segredo equivalente a senha. Quem a possuir poderá ler e modificar os projetos. Não a publique e não a compartilhe por chat. O conteúdo armazenado não é criptografado ponta a ponta.

**Teste manual sugerido**: abrir roteiros.html; criar roteiro sem nuvem, verificar que aparece local; ativar nuvem, copiar e confirmar chave; salvar e verificar status; abrir outro navegador, recuperar com chave e ver o roteiro; editar nos dois navegadores e confirmar que diferenças viram cópias; excluir roteiro e verificar exclusão remota; desconectar e conferir que os arquivos locais continuam acessíveis.
