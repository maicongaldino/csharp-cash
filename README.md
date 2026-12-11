# C#ASH

![CI](https://github.com/maicongaldino/csharp-cash/actions/workflows/ci.yml/badge.svg?branch=develop) ![Homologação](https://github.com/maicongaldino/csharp-cash/actions/workflows/cd-homologacao.yml/badge.svg?branch=develop) [![Licença: MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-blue.svg)](LICENSE)

Controle financeiro pessoal que funciona diretamente no navegador, sem servidor de aplicação ou conta obrigatória.

O C#ASH é um projeto de portfólio frontend que combina organização financeira, persistência local e uma experiência instalável como PWA. O objetivo é manter os dados sob controle do usuário, inclusive quando não há conexão com a internet.

## Demonstração

[Experimentar a homologação](https://csharp-cash-homologacao.baseweb.workers.dev/) — ambiente de validação, ainda não é a versão estável. Use dados fictícios.

Capturas históricas com dados exclusivamente fictícios, geradas em um perfil de navegador descartável antes da adoção de Obsidian Violet. O runner atual gera as seis telas nos temas claro e escuro, inclusive em ultrawide. Para ver o candidato de qualidade mais recente já testado, consulte as [capturas do CI #245](https://github.com/maicongaldino/csharp-cash/actions/runs/47977299882/artifacts/16130594248), enquanto o artefato estiver disponível.

![Dashboard do C#ASH em desktop](docs/screenshots/dashboard-1440.png)

| Transações — desktop | Dashboard — mobile |
| --- | --- |
| ![Histórico de transações](docs/screenshots/transacoes-1440.png) | ![Dashboard em tela de 390 px](docs/screenshots/dashboard-390.png) |

Para reproduzir as capturas, consulte as [instruções de demonstração](docs/screenshots/README.md).

## Funcionalidades

- **Dashboard:** visão financeira, gráficos acessíveis por tabela de dados, acompanhamento de objetivos e insights baseados nos registros locais.
- **Navegação:** busca de páginas por Ctrl/Cmd + K, atalhos e interface responsiva.
- **Notificações:** situações financeiras identificadas localmente, leitura persistente, preferências por categoria e histórico limitado.
- **Transações:** cadastro e edição em diálogo adaptativo, modos Lista/Gráficos/Combinado, filtros interativos por categoria, pagamento e período, agrupamento diário/semanal/mensal, histórico paginado em 50 registros e exportação CSV integral do recorte.
- **Gastos fixos:** organização de despesas recorrentes e registro de pagamentos.
- **Carteira:** cartões personalizados, navegação por teclado e gestos, limites cadastrados e histórico de movimentações vinculadas.
- **Planejamento:** renda, metas de economia e acompanhamento do progresso.
- **Configurações:** backup, restauração e opções de instalação da PWA.

## Tecnologias

| Tecnologia | Responsabilidade |
| --- | --- |
| Angular 22.3.2 e TypeScript 6.0.3 | Interface standalone, rotas e estado reativo |
| Tailwind CSS 3.4 e componentes Angular do design system | Estilos e componentes de interface |
| SQLite WASM e OPFS | Persistência financeira local |
| Web Worker | Execução das operações de banco |
| ApexCharts | Visualização de informações financeiras |
| Angular Service Worker | Cache da aplicação e experiência offline |
| esbuild/Vite | Build e desenvolvimento |
| GitHub Actions | Validação automatizada e preparação de artefatos |

## Arquitetura

Organização por funcionalidades, com responsabilidades separadas entre interface, estado, regras de negócio e persistência.

```mermaid
flowchart TD
    UI["Componentes e rotas Angular"] --> S["Services e estado com Signals"]
    S --> R["Repositories"]
    R --> W["Web Worker"]
    W --> DB["SQLite WASM / OPFS"]
```

As operações financeiras usam valores inteiros em centavos, SQL parametrizado e transações. O estado é atualizado após confirmação da escrita. O acesso concorrente ao banco entre abas é controlado pela aplicação.

```text
src/app/
  core/           Infraestrutura, estado e serviços
  features/       Funcionalidades e rotas
  shared/         Recursos compartilhados
brain/            Documentação técnica e decisões
tests/            Testes automatizados
tools/            Scripts de desenvolvimento e validação
.github/workflows/ Integração contínua
```

## Executar localmente

Utilize Node.js 24.22.2 e npm 11.19.1, versões de referência do ambiente de CI. Para os smokes de navegador, utilize Chrome ou Chromium compatível.

```bash
git clone https://github.com/maicongaldino/csharp-cash.git
cd csharp-cash
npm ci --strict-peer-deps --strict-allow-scripts
npm start
```

Acesse http://localhost:4300/.

Para gerar o build de produção:

```bash
npm run build -- --configuration production
```

## Qualidade e testes

```bash
npm run brain:check
npm run test:rules
npm run test:coverage
node --test tests/sqlite-migrations.test.mjs
npm run test:smoke
npm run typecheck
npm run lint
npm run build -- --configuration production
npm run test:app
npm run demo:capturas -- --sem-capturas --axe
npm run test:publicacao
npm audit --audit-level=low
```

A CI verifica o build de raiz para Cloudflare Workers Static Assets, integridade da PWA, navegação direta por SPA e atualização offline. A cobertura reportada corresponde aos módulos empacotados pelos testes, não à totalidade das fontes Angular. O [protocolo de compatibilidade e rollback](brain/infraestrutura/compatibilidade-e-rollback.md) descreve testes reais adicionais com WebDriver e a matriz de aceite; Chrome, Edge e Firefox têm ensaios aprovados registrados no Brain; Safari macOS/iOS, instalação, permissões e download real, leitor de tela e dispositivos físicos ainda exigem verificação. O CI #245 comprovou rollback local de três builds em Chrome e benchmark até 100 mil transações, sem certificar todos os dispositivos nem a release final.

## Privacidade e recuperação

- Os dados financeiros ficam no armazenamento local da origem do navegador, sem sincronização com servidor.
- A experiência offline depende do primeiro carregamento bem-sucedido, do cache e do suporte do navegador.
- Novos backups externos utilizam `.cashbackup` criptografado com senha de recuperação; a restauração aceita também `.db` legado. O banco ativo e as cópias internas de emergência continuam locais, sem criptografia em repouso.
- A proteção automática é opcional, por pasta e a cada sessão desbloqueada, mantendo cinco cópias verificadas em condições normais. Sem acesso a pastas, use o download manual. Não há backup garantido com a aplicação fechada.
- Em caso de corrupção detectada, a tela inicial oferece restauração por arquivo. A recuperação valida o backup antes de abrir a nova base e preserva o banco danificado no navegador.
- Limpar dados do site, trocar de perfil ou mudar de origem pode impedir o acesso aos registros existentes. OPFS não substitui um backup externo.
- Utilize HTTPS ou localhost e um navegador compatível com as APIs de armazenamento necessárias.

## Hospedagem estática

Cloudflare Workers Static Assets é o único destino ativo, com Wrangler fixado pelo lockfile. A CI gera o candidato em `dist/csharp-cash/` e valida SPA, PWA, integridade dos recursos e segurança antes de publicar. A homologação é publicada exclusivamente por `develop` quando autorizada; produção exige release e autorização explícita. Consulte o [guia de hospedagem](brain/infraestrutura/hospedagem.md).

## Documentação e evolução

- [Project Brain](brain/INDEX.md): visão, decisões, padrões e tarefas.
- [Persistência](brain/arquitetura/persistencia.md) e [backup e recuperação](brain/infraestrutura/backup-e-recuperacao.md).
- [CI/CD](brain/infraestrutura/ci-cd.md) e [roadmap](brain/roadmap/mvp.md).
- [Obsidian Violet](brain/design-system/obsidian-violet.md): identidade visual vigente.
- [Changelog](CHANGELOG.md): alterações em preparação para a primeira versão estável.

O projeto permanece exclusivamente frontend; backend e sincronização remota não fazem parte deste escopo.

## Contribuição

Consulte os [padrões do projeto](brain/padroes/INDEX.md). Utilize português brasileiro claro no código de negócio, preserve termos técnicos consolidados e mantenha os testes e a documentação atualizados.

Leia o [guia de contribuição](CONTRIBUTING.md) e a [política de segurança](SECURITY.md).

## Licença

O código e a documentação próprios do projeto são disponibilizados sob a [licença MIT](LICENSE). Componentes e dependências de terceiros mantêm suas licenças. A marca C#ASH não é licenciada como marca comercial pela MIT.
