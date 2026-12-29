# Changelog

## v2.4.1 — 2026-12-29

### Documentação

- atualiza README para v2.4.0 e remove tarefas obsoletas de mobile nativo e script CDP (#158)

## v2.4.0 — 2026-12-28

### Novidades

- experiência mobile nativa, ícones PNG iOS/Android e instalação assistida (#153)

### Segurança e confiabilidade

- migra jornadas, autenticação/SignalR e simuladores para Playwright e substitui etapas CDP no CI (#155)
- adiciona Playwright (Fase 1) com Desktop Chrome, Android e Safari iOS (WebKit) (#154)

### Manutenção e qualidade

- bump wrangler in /frontend/tools/publicacao/wrangler (#129)
- bump postcss from 8.5.34 to 8.5.35 in /frontend (#131)
- bump angular-eslint (#130)

## v2.3.0 — 2026-12-28

### Outras alterações

- 📝 Atualizar README com Google OAuth direto, foto de perfil, Turnstile, Simuladores e Obsidian Mist (#150)
- ✨ Foto de perfil (importação Google + upload 128×128 WebP para qualquer conta) (#149)
- 🔐 Implementar OAuth Google direto no domínio próprio com id\_token do Supabase (#148)

## v2.2.0 — 2026-12-28

### Novidades

- adicionar Política de Privacidade, Termos de Serviço e avisos LGPD (CASH-0123) (#126)

### Documentação

- guia operacional de rotação de credenciais de banco (#133)

### Outras alterações

- 🔥 Remover bloco redundante Limites da carteira e componente indicador-resumo sem uso (#145)
- 💄 Lote 4: Autenticação (/entrar) e Simuladores (acabamento Obsidian Violet, mobile e ordem de media queries) (#144)
- 💄 Lote 3: Fixos, Carteira e Planejamento (2 colunas desktop, cortes de duplicação e Simulador sem modal aninhado) (#143)
- 💄 Lote 2: Dashboard e Transações (organização, cortes de redundância e 2 colunas desktop) (#142)
- 💄 Lote 1: Tema claro Obsidian Mist, Configurações, Perfil, Notificações e Shell (#141)
- 💄 Redesign Obsidian Violet e mobile-first (Fixos, Transações, Carteira e Planejamento) (#140)
- 💄 Redesenhar Dashboard com identidade Obsidian Violet, resumo rápido e mobile-first (#139)
- 🐛 Adicionar atualização ativa do PWA e evitar cache obsoleto no preview (#138)
- 💄 Polimento Obsidian Violet, modo claro e mobile-first (Dashboard, Fixos, Transações, Carteira e Planejamento) (#137)
- 💄 Renova tela de Configurações no padrão Obsidian Violet mobile-first (#136)
- 💄 Moderniza tela de carregamento Obsidian Violet e registra homologação (CASH-0126, CASH-0127) (#135)
- ✨ Login com Google (OAuth/PKCE), nome/apelido e Turnstile adaptativo (CASH-0126, CASH-0127) (#134)
- 👷 Automatiza aplicação de migrations idempotentes na CD de homologação e produção (#128)
- ✨ Exclusão definitiva de conta com confirmação por e-mail (CASH-0124) (#127)

## v2.1.0 — 2026-12-24

### Novidades

- contextualizar cadastro por origem do simulador e cobrir raiz autenticada (#123)
- direcionar raiz / para /simuladores quando deslogado (#122)
- vitrine pública e simuladores financeiros (CASH-0119 a CASH-0122) (#121)

## v2.0.1 — 2026-12-23

### Novidades

- separar máscara monetária e anúncio acessível (#118)

### Correções

- mascarar valores e organizar o menu da conta (#116)

### Manutenção e qualidade

- reconciliar atualizações do Dependabot (#117)

### Documentação

- criar tarefa CASH-0114 e registrar publicação da v2.0.0 (#115)

## v2.0.0 — 2026-12-23

### Novidades

- persistir chaves cifradas de Data Protection no PostgreSQL (container stateless) (#98)
- adicionar rotação de segredos, test:auth na CI e matriz operacional (#93)
- implementar Web autenticada, proxy e sync em memória (#92)
- ensaiar recuperação cifrada e migrations isoladas (#91)
- operações financeiras, outbox e SignalR (CASH-0100 e CASH-0101) (#87)
- fundação .NET e contratos financeiros (CASH-0098 e CASH-0099) (#86)

### Melhorias

- refinar UX do cadastro, validação ao vivo e tema claro (#102)

### Manutenção e qualidade

- configurar CASH\_API\_ORIGEM de produção no producao.jsonc (#104)
- retirar SQLite WASM/OPFS e backup local da Web (#95)
- unificar Cash.Application/Contracts e LF em .gitattributes (CASH-0112) (#90)
- alinhar pastas por responsabilidade e sufixos técnicos em inglês (CASH-0112) (#89)
- padronizar legibilidade, organização e testes da solução C# (CASH-0112) (#88)
- isolar workspace Angular e preservar entrega (CASH-0094–0097) (#85)
- consolidar Angular e Wrangler (#84)

### Documentação

- registrar rollback sem rebuild e recibo da CASH-0104 (#103)
- registrar ensaio SMTP, revogação e templates da CASH-0113 (#101)
- registrar container stateless, auditoria de logs e latência da CASH-0104 (#99)
- registrar homologação hospedada ponta a ponta da CASH-0104 (#97)
- aprovar ADR-0009 (Opção A) e documentar operação do backend (#94)
- consolidar aceite da v1.1.2 (#83)

### Outras alterações

- ✨ CASH-0113 Cadastro e recuperação de senha por código (#100)
- 🐛 fix(backend,cloudflare): reconhecer X-Forwarded-Proto HTTPS atrás de terminação TLS e sincronizar CASH\_API\_ORIGEM na homologação (#96)

## v1.1.2 — 2026-12-17

### Novidades

- isolar Environment de homologação

### Manutenção e qualidade

- retirar flag de transição (#80)

### Documentação

- encerrar CASH-0093

## v1.1.1 — 2026-12-15

### Manutenção e qualidade

- implementar Gitflow simplificado

## v1.1.0 — 2026-12-14

- Objetivo financeiro nomeado, projeção de aportes e simulador de cenários separado do plano salvo.
- Dashboard com navegação unificada por ícones, gráficos de evolução, gastos, tendências e indicadores, com alternativas textuais e filtros.
- Comparação de períodos equivalentes, análise por categoria e calendário de intensidade das despesas; distinção entre valores registrados e planejados.
- Indicadores de comprometimento da renda, gastos fixos e avulsos, saldo registrado e aporte planejado. Insights locais com explicações e ações.
- Melhorias de responsividade, foco, contraste automatizado, temas, animações e organização dos estilos e componentes.
- Melhorias de qualidade e desempenho, incluindo cenários automatizados de grandes históricos.
- Atualização protegida do banco local para o schema 6, preservando os dados existentes e o formato de backup criptografado `.cashbackup`. Guarde uma cópia externa antes de atualizar. A v1.0.0 não abre bancos já migrados para o schema 6; em caso de defeito, preservar o banco atual e preferir uma correção compatível com v6, sem downgrade automático.

## v1.0.0 — 2026-12-11

- Persistência financeira local em SQLite WASM e OPFS, com migrations e valores em centavos inteiros.
- PWA instalável com funcionamento offline após o primeiro carregamento e atualização sem recarga forçada.
- Tema Obsidian Violet com modos claro e escuro, navegação responsiva e suporte a teclado.
- Arquivamento de cartões com preservação dos vínculos históricos. Gastos fixos mantêm condições históricas e distinguem competência da data de pagamento.
- Backups externos em `.cashbackup` com AES-256-GCM. A pasta é opcional e a automação mantém cinco cópias verificadas em condições normais. Downloads manuais e cópias de emergência ficam fora da rotação.
- Restauração de `.cashbackup` e de backups `.db` anteriores, inclusive pela tela inicial quando o banco está corrompido.
- Publicação de arquivos estáticos pela Cloudflare com verificação de integridade. A galeria do README é gerada a partir do mesmo candidato homologado, usando dados fictícios.
