# C#ASH

**Controle financeiro pessoal no navegador.** Organize transações, despesas recorrentes, cartões e metas em uma PWA local-first que funciona offline após o primeiro carregamento.

**[Experimentar o C#ASH](https://csharp-cash.baseweb.workers.dev/)** · [Releases](https://github.com/maicongaldino/csharp-cash/releases) · [Homologação](https://csharp-cash-homologacao.baseweb.workers.dev/)

A versão estável está disponível no endereço principal. Use dados fictícios no ambiente público de homologação. Os dados de cada origem permanecem separados.

## Capturas da versão estável

A galeria usa dados fictícios e acompanha a última release estável publicada.

![Dashboard desktop em tema escuro, com despesas do período e transações recentes](https://github.com/maicongaldino/csharp-cash/releases/latest/download/dashboard-1440-escuro.png)

| Transações no desktop                                                                                                                                        | Dashboard mobile em tema claro                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Histórico de transações com filtros e valores fictícios](https://github.com/maicongaldino/csharp-cash/releases/latest/download/transacoes-1440-escuro.png) | ![Dashboard mobile com resumo financeiro e navegação inferior](https://github.com/maicongaldino/csharp-cash/releases/latest/download/dashboard-390-claro.png) |

## Funcionalidades

- **Dashboard** com indicadores, gráficos com alternativa em tabela e acompanhamento de metas.
- **Transações** com filtros, agrupamento por período, histórico paginado, gráficos e exportação CSV do recorte.
- **Gastos fixos** para organizar recorrências e registrar pagamentos.
- **Carteira e planejamento** com cartões, limites, movimentações vinculadas, renda e metas de economia.
- **Experiência responsiva** com temas claro e escuro, busca por atalhos e notificações calculadas localmente.

## Arquitetura local-first

A interface usa Angular standalone, TypeScript, Signals, CSS moderno, Tailwind CSS e ApexCharts. Em develop, o Tailwind 4.3.5 está homologado; estilos exclusivos ficam junto aos componentes e contratos compartilhados permanecem globais. A galeria acima continua sendo da release estável. Um Web Worker executa SQLite WASM com migrações SQL, transações e valores inteiros em centavos. O arquivo do banco fica no [OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system), no perfil do navegador e vinculado à origem do site.

```mermaid
flowchart LR
    A["Interface Angular"] --> B["Serviços e repositórios"]
    B --> C["Web Worker · SQLite WASM"]
    C --> D[("Banco no OPFS")]
    E["Service Worker da PWA"] --> F["Cache dos arquivos da aplicação"]
```

O C#ASH funciona sem conta ou servidor de aplicação. Em navegadores compatíveis, a PWA pode ser instalada e reaberta offline após o carregamento e o cache iniciais.

### Backup e recuperação

O backup externo usa arquivos `.cashbackup` criptografados com senha de recuperação. É possível baixar uma cópia manual ou, em navegadores com acesso a pastas, configurar a verificação automática durante o uso. A pasta é opcional e a política retém as cinco últimas cópias automáticas verificadas. A restauração também aceita arquivos `.db` legados.

A criptografia protege o backup externo. O banco ativo permanece no OPFS da origem, sem criptografia em repouso. Limpar os dados do site ou trocar de origem ou perfil pode interromper o acesso à base local. Consulte o [guia de backup e recuperação](brain/infraestrutura/backup-e-recuperacao.md).

## Executar localmente

| Ambiente         | Requisito                                                                                                                                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Referência do CI | Node.js **24.22.2** e npm **11.19.1**                                                                                                                                                                      |
| Execução local   | Node.js **22.22.3+** na linha 22, **24.15.0+** na linha 24 ou **26+**, conforme o lockfile. Use npm **11.19.1** ou uma versão compatível que aplique `--strict-allow-scripts` e a política `allowScripts`. |
| Navegador        | Contexto seguro (HTTPS ou localhost), WebAssembly, OPFS e Web Locks API para acesso exclusivo ao banco entre abas. Os runners locais de smoke e capturas usam Chrome, Chromium ou Edge compatível.         |

```bash
git clone --branch develop https://github.com/maicongaldino/csharp-cash.git
cd csharp-cash
npm --prefix frontend ci --strict-peer-deps --strict-allow-scripts
npm --prefix frontend start
```

Abra [localhost:4300](http://localhost:4300/). Para compilar o candidato de produção, execute `npm --prefix frontend run build -- --configuration production`.

## Qualidade e entrega

O GitHub Actions verifica regras do projeto, tipagem, lint, testes unitários e de migração, SQLite WASM/OPFS no navegador, fluxos offline, integridade da PWA, acessibilidade automatizada e dependências. O [CI da v1.1.1](https://github.com/maicongaldino/csharp-cash/actions/runs/49580119383) registrou 307 testes aprovados, 144 combinações responsivas e 112 cenários Axe sem violações automáticas. A [matriz de aceite da v1](brain/infraestrutura/aceite-v1.md) registra as verificações humanas de compatibilidade, acessibilidade, desempenho e rollback.

```mermaid
flowchart TD
    A["Pull request"] --> B["CI · testes e build"]
    B --> C["Develop · homologação contínua"]
    C --> D["Preparar release/vX.Y.Z"]
    D --> E["Homologação · candidato, recibo e galeria"]
    E --> F["PR e merge em master"]
    F --> G["CD automático · aprovação humana"]
    G --> H["Produção verificada · mesmo candidato"]
    H --> I["GitHub Release · pacote e galeria"]
    I --> J["PR de sincronização com develop"]
    J --> C
```

Consulte o [guia de publicação em homologação e produção](brain/infraestrutura/publicacao.md), os [controles de CI/CD](brain/infraestrutura/ci-cd.md) e o [fluxo de capturas](docs/screenshots/README.md).

## Projeto

[Project Brain](brain/INDEX.md) · [Changelog](CHANGELOG.md) · [Contribuição](CONTRIBUTING.md) · [Segurança](SECURITY.md) · [Licença MIT](LICENSE)
