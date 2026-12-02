// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');
const prettierPlugin = require('eslint-plugin-prettier');

module.exports = defineConfig([
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    plugins: { prettier: prettierPlugin },
    rules: {
      'prettier/prettier': 'error',
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
      '@angular-eslint/prefer-inject': 'off',
    },
  },
  {
    // Exceções temporárias da migração Angular 22; revisar na CASH-0013.
    // Preservar o comportamento anterior de formulários e componentes legados.
    files: [
      'src/app/app.component.ts',
      'src/app/core/layout/header/header.component.ts',
      'src/app/core/layout/shell/shell.component.ts',
      'src/app/features/carteira/pages/carteira.page.component.ts',
      'src/app/features/configuracoes/components/destino-backup/destino-backup.component.ts',
      'src/app/features/configuracoes/pages/configuracoes.page.component.ts',
      'src/app/features/dashboard/components/novo-gasto-modal/novo-gasto-modal.component.ts',
      'src/app/features/fixos/pages/fixos.page.component.ts',
      'src/app/features/planejamento/pages/planejamento.page.component.ts',
      'src/app/features/transacoes/pages/transacoes.page.component.ts',
      'src/app/shared/components/campo-formulario/campo-formulario.component.ts',
      'src/app/shared/components/categoria-select/categoria-select.component.ts',
      'src/app/shared/components/copias-seguranca/copias-seguranca.component.ts',
      'src/app/shared/components/input-data/input-data.component.ts',
      'src/app/shared/components/input-moeda/input-moeda.component.ts',
      'src/app/shared/components/mensagem-erro/mensagem-erro.component.ts',
      'src/app/shared/components/pagamento-select/pagamento-select.component.ts',
    ],
    rules: {
      '@angular-eslint/prefer-on-push-component-change-detection': 'off',
    },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      '@angular-eslint/template/prefer-control-flow': 'off',
      '@angular-eslint/template/label-has-associated-control': 'warn',
    },
  },
]);
