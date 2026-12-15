# Capturas da release

Os três PNGs do README são anexos da última GitHub Release estável, acessíveis por `releases/latest/download/<nome>`.

| Arquivo                      | Tela                                 |
| ---------------------------- | ------------------------------------ |
| `dashboard-1440-escuro.png`  | Dashboard desktop em tema escuro     |
| `dashboard-390-claro.png`    | Dashboard mobile em tema claro       |
| `transacoes-1440-escuro.png` | Transações no desktop em tema escuro |

O workflow **Validar e publicar release** executa o runner de demonstração após conferir o recibo, o SHA-256, a árvore, a versão e a autorização de produção. O Chromium abre o candidato homologado em loopback, com perfil descartável e banco exclusivamente fictício. Os PNGs ficam fora dos assets enviados à Cloudflare. O runner confere as dimensões, a estrutura e os CRCs dos blocos PNG e aplica um limite de 1 MiB por arquivo.

O deploy e a verificação HTTPS usam o mesmo candidato. O job de registro confere o SHA-256 dos PNGs gerados, anexa as imagens ao rascunho e confere os bytes baixados antes de marcar a nova release como latest. Em falha de captura, o deploy sequer começa. Em falha no registro dos anexos, a galeria pública anterior continua disponível. A reexecução pode atualizar os PNGs do mesmo rascunho. Releases publicadas permanecem intactas.

## Reproduzir e revisar

No workflow de release, `ensaiar_capturas=true` com `publicar_producao=false` valida as capturas em um candidato homologado sem publicar nem arquivar as imagens.

Após compilar, execute `npm run demo:capturas` para rodar a demonstração completa e gerar as capturas em `.test-build/demo-*`. Para reproduzir somente os três PNGs selecionados, crie um diretório local descartável vazio e indique seu caminho em `CASH_CAPTURAS_RELEASE`. As asserções da demonstração completa continuam ativas.

O runner encontra Chrome, Chromium ou Edge no sistema. Caso necessário, indique o executável com `CHROME_BIN`. Use somente os dados fictícios gerados pelo runner. As capturas de diagnóstico da CI são separadas da galeria pública.

## Evolução em revisão — CASH-0093

Na nova estratégia, o CD de homologação da branch release/vX.Y.Z gera os três PNGs sobre o candidato aprovado e arquiva uma galeria vinculada ao manifesto, metadados e recibo. O CD de produção baixa e verifica essa galeria antes da aprovação do Environment e novamente após aprovação, sem executar o runner de demonstração. Falha de captura impede homologação elegível; reexecução de publicação/registro reutiliza os PNGs arquivados. As instruções históricas acima representam a v1.1.0 até validação e ativação do novo fluxo.
