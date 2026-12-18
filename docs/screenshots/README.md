# Capturas da release

Os três PNGs do README são anexos da última GitHub Release estável, acessíveis por `releases/latest/download/<nome>`.

| Arquivo                      | Tela                                 |
| ---------------------------- | ------------------------------------ |
| `dashboard-1440-escuro.png`  | Dashboard desktop em tema escuro     |
| `dashboard-390-claro.png`    | Dashboard mobile em tema claro       |
| `transacoes-1440-escuro.png` | Transações no desktop em tema escuro |

Desde a v1.1.1, o **CD — Homologação Cloudflare** da branch release/vX.Y.Z executa o runner de demonstração sobre o candidato aprovado, antes da publicação, e arquiva a galeria com `galeria.json` vinculada a metadados, manifesto, branch, execução/tentativa e hashes dos PNGs. O Chromium usa loopback, perfil descartável e dados fictícios. O runner valida dimensões, estrutura, CRCs e limite de 1 MiB por PNG. As imagens ficam fora dos assets do Worker.

A CI de promoção confere candidato, recibo e galeria. O CD de produção baixa e valida os mesmos PNGs antes e depois da aprovação do Environment, sem gerar novas capturas. O registro confere hashes dos anexos antes da publicação da release. Falha na captura impede homologação elegível; falha no registro mantém a release estável anterior. Recuperar rascunhos sem sobrescrever versões publicadas; preferir os artefatos arquivados, retidos por 30 dias.

## Reproduzir e revisar

O antigo input ensaiar_capturas não existe no CD vigente. Para revisar a galeria de uma release, consulte o artefato cash-release-galeria-<SHA> do CD de homologação correspondente e confira seu recibo. Não publicar só para gerar imagens.

Após compilar, execute `npm --prefix frontend run demo:capturas` para a demonstração completa e capturas em .test-build/demo-*. Para apenas os três PNGs da galeria, use um diretório local descartável vazio em CASH_CAPTURAS_RELEASE. As asserções da demonstração continuam ativas. O runner encontra Chrome, Chromium ou Edge; CHROME_BIN permite indicar executável. Usar dados fictícios. Capturas de diagnóstico da CI são distintas da galeria pública.

## Evidência v1.1.1

[CD de homologação](https://github.com/maicongaldino/csharp-cash/actions/runs/49579493395), galeria 16899159512; [CD de produção](https://github.com/maicongaldino/csharp-cash/actions/runs/49581619059) reutilizou os PNGs, anexados à [release v1.1.1](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.1). [Guia operacional](../../brain/infraestrutura/publicacao.md).
