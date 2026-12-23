# Lote — Simuladores públicos e vitrine de aquisição (`CASH-0119`–`CASH-0122`)

Estratégia de aquisição orgânica (**Product-Led SEO / utilidade imediata**) inspirada em distribuição de baixíssimo atrito: oferecer ferramentas financeiras públicas, gratuitas e sem login em `csharpcash.com.br/simuladores`, com acabamento visual de vitrine para atrair visitantes e converter naturalmente em contas do C#ASH — mantendo custo operacional **`$0/mês`**.

## Direção de produto e monetização

- **Objetivo de curto prazo:** gerar tráfego orgânico qualificado (Google, compartilhamento social e assistentes de IA) entregando valor real em menos de 10 segundos antes de pedir cadastro.
- **Conexão com monetização futura:** validar aquisição e retenção na v2 com usuários reais antes de ativar planos pagos (C#ASH Pro / créditos / Modo Casal / vertical MEI).
- **Custo de infraestrutura:** zero impacto em API, banco de dados ou sessões. Todos os simuladores executam 100% no cliente (Angular + Cloudflare Static Assets).

## Princípios obrigatórios da experiência (Vitrine)

Esta superfície é o **cartão de visitas público** do C#ASH. Cada tela do lote deve cumprir:

1. **Impacto visual imediato (Desktop e Mobile):**
   - Estética **Obsidian Violet** refinada, suporte completo a **tema escuro e tema claro**, tipografia tabular (`tabular-nums`) para valores monetários e hierarquia clara: *entrada rápida → resultado vivo → próximo passo*.
   - **Mobile-first real (`320px` a `430px`):** zero overflow horizontal, controles com alvo tátil mínimo de `44px–48px`, presets tocáveis em 1 toque, resultado principal sempre visível sem precisar caçar números no fim da página.
   - **Desktop (`1024px` a `1440px+`):** composição assimétrica equilibrada em duas colunas (controles interativos à esquerda + painel de resultado vivo fixo/sticky à direita com gráfico e resumo), máximo de leitura confortável sem espaços vazios.
2. **Animações fluidas e com propósito (respeitando `MovimentoService`):**
   - Entrada coreografada suave das seções (`240ms–320ms`, `cubic-bezier(0.22, 1, 0.36, 1)`).
   - Transição suave nos números de resultado, barras de progresso e destaque do cenário vencedor ao arrastar sliders ou tocar em presets.
   - Micro-feedback tátil (`scale(0.97)`) em chips e botões.
   - **Regra inegociável:** toda animação consulta `data-movimento` / `MovimentoService` (`reduzido` desativa deslocamentos e transições não essenciais preservando feedback e clareza).
3. **Acessibilidade WCAG 2.2 AA desde o desenho:**
   - Todo slider possui alternativa numérica/monetária editável sincronizada.
   - Todo gráfico possui alternativa textual/tabular acessível.
   - Regiões de resultado utilizam `aria-live="polite"` sem poluir leitores de tela durante digitação contínua.
   - Sem accordions (`details/summary`) como padrão de navegação — usar abas, painéis visíveis e presets claros.
4. **Privacidade e segurança:**
   - Nenhum dado digitado nos simuladores públicos é enviado ao backend nem gravado em cookies de sessão.
   - Nenhum segredo, token ou dependência de autenticação nas rotas `/simuladores/*`.
   - Reaproveitamento obrigatório de componentes de `shared/components` e `design-system/components`, sem importar `core/auth` ou `core/persistence` dentro de `shared/`.

## Mapa de tarefas e dependências

```mermaid
flowchart LR
    C119["CASH-0119 · Casca pública e vitrine (/simuladores)"] --> C120["CASH-0120 · Simulador de Objetivo e Reserva"]
    C119 --> C121["CASH-0121 · Simulador À vista vs. Parcelado"]
    C119 --> C122["CASH-0122 · Simulador Raio-X do Orçamento"]
```

- [CASH-0119 — Casca pública, roteamento sem login e vitrine de simuladores](../tarefas/CASH-0119.md)
- [CASH-0120 — Simulador público: Objetivo financeiro e reserva de emergência](../tarefas/CASH-0120.md)
- [CASH-0121 — Simulador público: À vista com desconto vs. Parcelado](../tarefas/CASH-0121.md)
- [CASH-0122 — Simulador público: Raio-X do orçamento e comprometimento da renda](../tarefas/CASH-0122.md)

## Critérios globais de aceite do lote

- Rotas `/simuladores`, `/simuladores/objetivo`, `/simuladores/avista-ou-parcelado` e `/simuladores/orcamento` acessíveis sem autenticação (inclusive em navegação direta e recarga F5).
- Fluxo de conversão limpo para `/entrar` (com opção de criar conta gratuita), sem quebrar `exigirSessaoGuard` nem `apenasVisitanteGuard` nas rotas privadas.
- Motores matemáticos puros 100% cobertos por testes unitários em `frontend/tests/` com precisão em centavos inteiros.
- Validação visual interativa no navegador em desktop (`1280×800` / `1440×900`) e mobile (`390×844` / `320px`), temas claro e escuro, `axe-core` sem violações automáticas e todos os gates da CI (`format:check`, `typecheck`, `lint`, `audit:codigo`, `test:unit`, `build`, `test:app`, `test:auth`).
