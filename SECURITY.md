# Política de segurança

O C#ASH ainda está em preparação para sua primeira versão estável. Não há promessa de suporte a versões antigas. Correções são avaliadas na linha de desenvolvimento e publicadas de maneira controlada.

## Reportar uma vulnerabilidade

Não abra uma issue pública contendo detalhes exploráveis, dados financeiros ou credenciais. Use a área [Security / Report a vulnerability](https://github.com/maicongaldino/csharp-cash/security/advisories/new) se a denúncia privada estiver habilitada. Caso não esteja, solicite um canal privado ao mantenedor sem revelar detalhes em público.

Inclua a versão/commit, navegador, sistema operacional, impacto e reprodução mínima com dados fictícios. Não teste contra usuários, não extraia registros de terceiros e não envie senhas ou backups reais.

## Limites e privacidade

O banco ativo reside no navegador; não existe backend de dados financeiros. O banco e as cópias locais de emergência não são criptografados em repouso. Backups externos novos utilizam criptografia e senha de recuperação. O usuário deve proteger seu dispositivo, manter backups externos e guardar a senha com segurança.

O pipeline não publica a partir de PRs externas. A CI usa permissões mínimas; a homologação e a produção têm fluxos separados e autorização específica. Logs e artefatos de CI do repositório público devem conter exclusivamente dados sintéticos.

Se uma credencial for identificada no histórico, revogue/rotacione imediatamente, avalie o uso e remova a exposição em coordenação com o mantenedor. Excluir um arquivo ou uma branch não revoga credenciais nem apaga cópias já obtidas.
