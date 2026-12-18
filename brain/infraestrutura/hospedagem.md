# Guia de operação e hospedagem do C#ASH

## Onde o app roda

| Ambiente | Endereço ou saída | Uso |
| --- | --- | --- |
| Desenvolvimento | http://localhost:4300/ | Edição local com Angular |
| Homologação | [C#ASH em baseweb](https://csharp-cash-homologacao.baseweb.workers.dev/) | Build de produção publicado pelo GitHub Actions |
| Artefato de raiz | `frontend/dist/csharp-cash/` | Arquivos estáticos que a Cloudflare publica |
| Produção oficial | Pendente de autorização | Futuro fluxo e credencial próprios |

O C#ASH é um SPA Angular que usa SQLite WASM e OPFS no navegador. O Worker da Cloudflare serve arquivos estáticos. Os dados financeiros pertencem à origem do navegador. Uma troca de domínio, porta ou protocolo exige exportar um backup externo criptografado `.cashbackup` na origem anterior e restaurá-lo na nova. Arquivos `.db` legados continuam aceitos na restauração, mas não são o formato padrão de exportação. Não limpar dados da origem anterior.

O primeiro deploy de homologação saiu pelo [Actions 47597973667](https://github.com/maicongaldino/csharp-cash/actions/runs/47597973667). O commit publicado foi `5a2f50b`. Depois da migração para `baseweb`, o novo endereço respondeu por HTTPS e a gravação e recarga offline passaram no Chrome em perfil descartável. A homologação com iPhone e a leitura com sintetizador de voz são verificações separadas.

## Rodar e desenvolver

Use Node.js `24.22.2`, a versão fixada na CI. Na raiz do repositório, execute:

```powershell
node --version
npm --version
npm --prefix frontend ci --strict-peer-deps --strict-allow-scripts
npm --prefix frontend start
```

Abra [localhost:4300](http://localhost:4300/). Um IP da rede local por HTTP pode carregar a página e ainda bloquear as APIs de armazenamento. Para testar a PWA em outro aparelho, use o endereço HTTPS de homologação. Navegadores e perfis diferentes mantêm bancos separados.

### Testar antes de enviar

```powershell
node tools/brain/validate.mjs
node --test tests/git-rules.test.mjs tests/brain.test.mjs
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run test:unit
Push-Location frontend
try { node --test tests/sqlite-migrations.test.mjs } finally { Pop-Location }
npm --prefix frontend run build -- --configuration production
npm --prefix frontend run test:app
```

O teste `test:app` abre o build em Chrome com perfil descartável e exercita rotas, navegação responsiva, armazenamento, backup, restauração e atualização offline. Para selecionar um navegador específico no Windows, indique o caminho instalado:

```powershell
$env:CHROME_BIN = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm --prefix frontend run test:smoke
```

Para revisar o candidato Cloudflare e gerar capturas:

```powershell
node tools/testes/executar-infraestrutura.mjs
node frontend/tools/publicacao/validar-pwa-candidato.mjs frontend/dist/csharp-cash
npm --prefix frontend run demo:capturas
```

Execute o build de raiz antes de `demo:capturas`. O runner informa a pasta em `frontend/.test-build`. A suíte unitária usa uma pasta exclusiva `frontend/.test-build/unit-*` e limpa só essa pasta. Use dados fictícios para capturas e testes.

### Conferir o pacote Cloudflare localmente

Na raiz, gere o build e instale o CLI isolado pelo lockfile. O dry run verifica o empacotamento e não precisa de token.

```powershell
npm --prefix frontend run build -- --configuration production
npm ci --prefix frontend/tools/publicacao/wrangler --ignore-scripts --no-fund --no-audit
npm --prefix frontend/tools/publicacao/wrangler audit --audit-level=low
Push-Location frontend/tools/publicacao/wrangler
try {
  & ./node_modules/.bin/wrangler.cmd deploy --config wrangler.jsonc --dry-run
} finally {
  Pop-Location
}
```

Em Linux e macOS, use `./node_modules/.bin/wrangler` no lugar de `wrangler.cmd`. O pacote isolado fixa o CLI e o lockfile. A atualização de dependências do deploy deve passar pela auditoria e pelo dry run antes de chegar à branch de homologação.

## Como o GitHub Actions publica

1. A CI instala a partir do lockfile e valida dependências, Brain, regras Git, tipagem, lint, testes unitários, migrations e SQLite WASM/OPFS.
2. Compila o app uma vez na raiz, verifica hashes e escopo da PWA, roda os testes no navegador, gera capturas somente quando solicitadas pela política, valida o pacote Cloudflare sem credenciais e arquiva o candidato.
3. O CD de homologação seleciona a CI aprovada da PR integrada, valida associação com o commit squash, árvore, identidade e integridade do artefato e reaproveita os mesmos bytes. Quando a seleção não for comprovada, a CI reutilizável valida um candidato de fallback. Consulte o [fluxo de CI/CD](ci-cd.md).
4. O job serializa publicações no Worker e consulta a ponta da branch imediatamente antes do deploy. Se a branch avançou, ignora o deploy antigo.
5. O CLI publica só os arquivos estáticos, marcando a versão com o SHA. O job então compara a raiz, a rota direta do Dashboard, os dois manifestos e o WASM servido com os bytes do artefato aprovado.

As Actions usadas pela CI e pelo job de deploy estão fixadas por SHA. O token Cloudflare é entregue somente ao passo que publica. A revisão da branch que pode publicar é importante porque os secrets estão no escopo do repositório e podem ser referenciados por workflows aprovados nele.

### Configuração no GitHub

| Nome | Onde cadastrar | Valor ou finalidade |
| --- | --- | --- |
| `CASH_DEPLOY_HOMOLOGACAO` | Actions Variables | `true` para habilitar a publicação. Remova ou mude para `false` para pausar |
| `CASH_HOMOLOGACAO_BRANCH` | Actions Variables, opcional | Legada: ignorada pela nova CI. Manter `develop` enquanto a antiga branch existir, para evitar deploy pelo workflow histórico. |
| `CASH_HOMOLOGACAO_SUBDOMINIO` | Actions Variables, opcional | `baseweb` por padrão. Defina apenas o sufixo da conta se ele mudar |
| `CLOUDFLARE_ACCOUNT_ID` | Actions Secrets | ID da conta Cloudflare |
| `CLOUDFLARE_API_TOKEN_HOMOLOGACAO` | Actions Secrets | Token de deploy para homologação. Depois de criar o Worker, use Editor restrito a `csharp-cash-homologacao` |
| `CLOUDFLARE_API_TOKEN_PRODUCAO` | Reservado | Credencial futura e separada para o fluxo de produção |

A CI aceita PRs para `develop` sem deploy. Um push à develop dispara o fluxo se o gate estiver ativo. O botão **Run workflow** depende da presença do workflow na branch padrão. Quando disponível, selecione develop e marque **publicar_homologacao**. Nenhum job atual publica a partir de `master`.

Cadastre o valor do token nos [Actions Secrets](https://github.com/maicongaldino/csharp-cash/settings/secrets/actions). As chaves sem segredo ficam em [Actions Variables](https://github.com/maicongaldino/csharp-cash/settings/variables/actions). O token inicial com Workers Admin é necessário para criar um Worker inexistente. Com ele criado, o token de atualizações pode usar o escopo individual. Se um token for exposto, revogue-o e substitua o secret. [Permissões da Cloudflare](https://developers.cloudflare.com/workers/authorization/)

## Conferir uma publicação

1. Em [Actions](https://github.com/maicongaldino/csharp-cash/actions), abra a execução do evento `push` ou manual do SHA que deseja validar. A execução da PR pode ter o mesmo código e pular a publicação.
2. Confirme os jobs **Validação da aplicação** e **Publicação de homologação na Cloudflare**. Se o job publicado foi marcado como ignorado pela mudança de ponta, abra a execução do SHA mais recente.
3. Em **Workers & Pages → csharp-cash-homologacao → Deployments**, confira a tag do SHA. A Cloudflare pode mostrar **Manually deployed** para um deploy via CLI do Actions.
4. Abra o [Dashboard](https://csharp-cash-homologacao.baseweb.workers.dev/dashboard) e uma rota direta em perfil de teste. Para verificar ponta a ponta, grave um dado fictício, espere a confirmação do app, desconecte a rede, recarregue e confira se o dado continua no navegador.
5. Se for trocar de origem, faça backup antes de mover. Em **Configurações → Restauração**, selecione o `.db`, confira o ambiente e confirme a substituição apenas no destino desejado.

## Diagnóstico e recuperação

| Sintoma | O que verificar |
| --- | --- |
| Deploy aparece como skipped | Gate, evento e branch selecionada, resultado da CI e eventual aviso de SHA antigo |
| Secret obrigatório ausente | Nome exato no GitHub, valor salvo e token do ambiente correto |
| Cloudflare retorna 401 ou 403 | Conta, expiração ou revogação do token e permissão sobre o Worker |
| HTTPS falha logo após mudança de subdomínio | **Workers & Pages → Account details → Subdomain**, DNS e propagação do certificado |
| Dashboard direto abre erro ou conteúdo inesperado | Fallback de SPA, build de raiz e etapa de comparação do artefato no Actions |
| SQLite não inicia no celular | URL por HTTPS válido, suporte a OPFS e Web Locks no navegador, tentativa em sessão normal |
| Falha só na comparação pós-deploy | O deploy pode ter sido aplicado. Compare a versão no painel Cloudflare, confira o domínio e avalie rollback |
| Banco aparenta vazio após trocar de URL | Exporte o `.db` da origem original, se acessível, e restaure no destino. Cada origem tem seu próprio banco |

### Pausar ou voltar uma versão

1. Mude `CASH_DEPLOY_HOMOLOGACAO` para `false` para impedir novos deploys. Confira se há execuções em andamento antes do rollback.
2. Se houver uma versão estável anterior, abra **Deployments**, identifique-a pelo SHA e acione **Rollback** no menu da versão. Caso haja só uma versão, prepare um build corrigido e reexecute a validação.
3. Após o rollback, confira HTTPS, rota direta, PWA e compatibilidade da versão com o banco local. Rollback do frontend não reverte migrations já executadas no navegador.
4. Se houver necessidade de recuperar dados, preserve a cópia atual e use o fluxo de [Backup e recuperação](backup-e-recuperacao.md).

[Rollback na Cloudflare](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) · [CI/CD do projeto](ci-cd.md)

## Revisão do fluxo — CASH-0050 a CASH-0059
Após a integração e o CI do novo workflow, somente develop poderá publicar homologação. A variável CASH_HOMOLOGACAO_BRANCH será ignorada e poderá ser removida administrativamente; CASH_DEPLOY_HOMOLOGACAO=true continua habilitando a publicação. Candidato cash-cloudflare-<SHA> inclui pasta csharp-cash e SHA256SUMS.txt como arquivo irmão, fora do conteúdo publicado. O artefato é arquivado mesmo em PR sem deploy; validação visual e publicação revalidam todos os arquivos. A publicação utiliza apenas a raiz Cloudflare; a portabilidade específica de Pages foi descontinuada por decisão do proprietário na PR #27. O restante do guia de operação permanece válido, salvo referências à branch anterior. Migração Wrangler e publicação de produção continuam pendentes.

O próximo candidato apresenta a identidade do build no footer, perfil e Sobre. Compare o SHA completo e a execução com o resumo do Actions; o recurso metadados-build.json também integra a verificação pós-deploy. Um build local não exibe identidade de CI. O endereço e o armazenamento permanecem inalterados.

## Migração Wrangler
A partir da integração de CASH-0052, a ferramenta ativa passa a ser Wrangler 4.171.0, com configuração explícita `frontend/tools/publicacao/wrangler/wrangler.jsonc` e lockfile fixado. Executar `node frontend/tools/publicacao/cache-cloudflare.mjs frontend/dist/csharp-cash` após build de raiz e antes do dry run. O job publica somente o Worker existente previsto pela configuração, sem alterar o endereço, e valida o conteúdo e Cache-Control do HTML, manifestos, Service Worker, SQLite WASM e bundles imutáveis. A primeira publicação real pela nova CI ainda precisa ser validada. Não remover a variável antiga antes de neutralizar a branch histórica; o workflow antigo ainda pode usar o fallback de branch. Produção segue bloqueada.

### Operação oficial e recuperação
Produção futura: Worker csharp-cash em origem própria. Após autorização e configuração, abrir PR de develop para branch padrão, preservar ancestralidade e árvore do candidato homologado; executar Validar e publicar release primeiro com publicação desmarcada. Para publicar, selecionar ID da execução real, versão exata e opção de publicação, com CASH_DEPLOY_PRODUCAO=true e token de produção já configurado para Worker existente. Release só registrada depois da verificação do site. Não habilitar agora. Em rollback, identificar SHAs da versão atual e anterior e executar `node tools/publicacao/validar-rollback.mjs SHA_ATUAL SHA_DESTINO` em clone completo. Qualquer divergência crítica bloqueia; mesmo se passar, preservar backup .db, testar cópia e compatibilidade PWA antes de acionar rollback no painel. Não reduzir número da próxima release nem restaurar dados automaticamente.

### Capturas e CI mais enxuta
A CI executa a demonstração com todos os testes sempre; imagens apenas em PRs visuais/de release ou execução manual com gerar_capturas. Para gerar imagens localmente, `npm --prefix frontend run demo:capturas`; para validar sem imagens, `npm --prefix frontend run demo:capturas -- --sem-capturas`. O job de build reutiliza a instalação existente. Auditoria npm completa e dry run de homologação continuam obrigatórios; dry run de produção em release, infraestrutura ou execução manual.

### Promoção do candidato aprovado
Após merge na develop, CD — Homologação Cloudflare verifica e reutiliza o artefato aprovado pela PR se a árvore e os pais corresponderem. Se faltar evidência, executa CI completa. O SHA mostrado na aplicação é o SHA do build, possivelmente o merge sintético da PR, não necessariamente o squash integrado. Recibo e resumo da CD vinculam ambos os SHAs, execução de origem e CD. Use o ID da CD bem-sucedida para validar release; execuções antigas com recibo esquema 1 continuam aceitas. O endereço, o banco local e a política de cache não mudam.

### Resultado da primeira promoção
CD 47749713996 publicou o candidato da CI 47749123636, build a4f70c1, commit integrado 308af6c. Fallback completo ignorado e recibo esquema 2 arquivado. Verificador HTTPS passa a conferir raiz, Dashboard por navegação, manifestos, WASM, metadados e bundles uma vez por recurso; retry em caso de falha. Em falha de seleção, consulte motivo seguro no log e execute CI completa automaticamente; se reexecução parcial não comprovar a tentativa, reexecute todos os jobs. Produção continua bloqueada.
