import { Routes } from '@angular/router';
import { CascaPublicaComponent } from './components/casca-publica/casca-publica.component';

export const SIMULADORES_ROUTES: Routes = [
  {
    path: '',
    component: CascaPublicaComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Simuladores financeiros gratuitos · C#ASH',
        data: {
          descricao:
            'Simuladores financeiros gratuitos e sem cadastro do C#ASH: objetivo e reserva, à vista vs. parcelado e raio-x do orçamento.',
        },
        loadComponent: () =>
          import('./pages/vitrine-simuladores/vitrine-simuladores.page.component').then(
            (m) => m.VitrineSimuladoresPageComponent,
          ),
      },
      {
        path: 'objetivo',
        title: 'Simulador de Objetivo e Reserva · C#ASH',
        data: {
          descricao:
            'Calcule em quanto tempo alcança sua meta financeira ou reserva de emergência com aportes mensais e rendimento estimado.',
        },
        loadComponent: () =>
          import('./pages/simulador-objetivo/simulador-objetivo.page.component').then(
            (m) => m.SimuladorObjetivoPageComponent,
          ),
      },
      {
        path: 'avista-ou-parcelado',
        title: 'À vista com desconto ou Parcelado? · C#ASH',
        data: {
          descricao:
            'Compare desconto no Pix à vista contra parcelamento sem juros com o dinheiro rendendo e descubra o ponto de equilíbrio.',
        },
        loadComponent: () =>
          import('./pages/simulador-parcelamento/simulador-parcelamento.page.component').then(
            (m) => m.SimuladorParcelamentoPageComponent,
          ),
      },
      {
        path: 'orcamento',
        title: 'Raio-X do Orçamento · C#ASH',
        data: {
          descricao:
            'Veja quanto da sua renda está comprometida em gastos fixos, sua meta de economia e quanto sobra livre por semana.',
        },
        loadComponent: () =>
          import('./pages/simulador-orcamento/simulador-orcamento.page.component').then(
            (m) => m.SimuladorOrcamentoPageComponent,
          ),
      },
    ],
  },
];

export const LEGAL_PRIVACIDADE_ROUTES: Routes = [
  {
    path: '',
    component: CascaPublicaComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Política de Privacidade e Cookies · C#ASH',
        data: {
          documento: 'privacidade',
          descricao:
            'Saiba como o C#ASH trata seus dados conforme a LGPD, quais cookies são utilizados e como exercer seus direitos.',
        },
        loadComponent: () =>
          import('./pages/documento-legal/documento-legal.page.component').then(
            (m) => m.DocumentoLegalPageComponent,
          ),
      },
    ],
  },
];

export const LEGAL_TERMOS_ROUTES: Routes = [
  {
    path: '',
    component: CascaPublicaComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Termos de Serviço · C#ASH',
        data: {
          documento: 'termos',
          descricao:
            'Condições de uso, caráter estimativo dos simuladores e responsabilidades ao utilizar o C#ASH.',
        },
        loadComponent: () =>
          import('./pages/documento-legal/documento-legal.page.component').then(
            (m) => m.DocumentoLegalPageComponent,
          ),
      },
    ],
  },
];
