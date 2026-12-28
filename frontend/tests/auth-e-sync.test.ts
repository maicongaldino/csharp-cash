import { senhaValida } from '../src/app/features/autenticacao/pages/conta.js';
import {
  nomeUsuarioValido,
  normalizarNomeUsuario,
} from '../src/app/shared/utils/nome-usuario.util.js';
import '@angular/compiler';
import { Injector, NgZone, runInInjectionContext } from '@angular/core';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  ADAPTADOR_SESSAO,
  ErroAutenticacao,
  type AdaptadorSessao,
} from '../src/app/core/auth/sessao.model.js';
import { SessaoService } from '../src/app/core/auth/sessao.service.js';
import {
  ClienteHttpWebService,
  ErroHttpApi,
  FETCH_HTTP,
  lerCookiePorNome,
  type FetchHttpFn,
} from '../src/app/core/http/cliente-http.js';
import { AcessoFinanceiroRemotoService } from '../src/app/core/http/acesso-financeiro-remoto.service.js';
import type { CadastrosContaDto, HistoricoDto } from '../src/app/core/http/contratos-api.js';
import {
  competenciaParaDataApi,
  criarPayloadCartao,
  criarPayloadFixo,
  criarPayloadPagamento,
  criarPayloadPlano,
  criarPayloadTransacao,
  dataApiParaCompetencia,
  mapearEstadoRemoto,
  meioDaApi,
  meioParaApi,
} from '../src/app/core/http/mapeador-financeiro.js';
import {
  QUADRO_HANDSHAKE_SIGNALR,
  QUADRO_PING_SIGNALR,
  SEPARADOR_QUADRO_SIGNALR,
  decodificarQuadrosSignalR,
} from '../src/app/core/sync/protocolo-signalr.js';
import {
  FABRICA_WEBSOCKET,
  SincronizacaoService,
  resolverUrlHubMesmaOrigem,
  type SocketTempoReal,
} from '../src/app/core/sync/sincronizacao.service.js';
import { AdaptadorSessaoWebService } from '../src/app/platform/web/adaptador-sessao-web.service.js';

function criarZonaSincrona(): NgZone {
  return {
    run: <T>(fn: () => T) => fn(),
    runOutsideAngular: <T>(fn: () => T) => fn(),
  } as unknown as NgZone;
}

test('mapeadorFinanceiro_QuandoCadastrosVaziosEComVigencias_DeveConverterEmCentavosEHistorico', () => {
  assert.equal(competenciaParaDataApi('2026-12'), '2026-12-01');
  assert.equal(dataApiParaCompetencia('2026-12-01'), '2026-12');
  assert.deepEqual(meioParaApi('PIX'), { meio: 'pix', cartao: null });
  assert.deepEqual(meioParaApi('DINHEIRO'), { meio: 'dinheiro', cartao: null });
  assert.deepEqual(meioParaApi('c-1'), { meio: 'cartao', cartao: 'c-1' });
  assert.equal(meioDaApi('pix', null), 'PIX');
  assert.equal(meioDaApi('dinheiro', null), 'DINHEIRO');
  assert.equal(meioDaApi('cartao', 'c-1'), 'c-1');

  const vazio = mapearEstadoRemoto(
    { geracao: 'g-1', revisao: 0, planejamento: null, cartoes: [], condicoes: [] },
    [],
    new Map(),
    new Map(),
  );
  assert.equal(vazio.dados.cartoes.length, 0);
  assert.equal(vazio.dados.fixos.length, 0);
  assert.equal(vazio.dados.transacoes.length, 0);
  assert.equal(vazio.dados.config.metaEconomiaPorcentagem, 10);
  assert.equal(vazio.versoes.planoVersao, 0);

  const completo = mapearEstadoRemoto(
    {
      geracao: 'g-1',
      revisao: 5,
      planejamento: {
        id: 'p-1',
        versao: 2,
        rendaCentavos: 500000,
        guardadoCentavos: 120050,
        objetivoCentavos: 1000000,
        percentual: 20,
        nomeObjetivo: 'Reserva',
      },
      cartoes: [{ id: 'c-1', versao: 3, nome: 'Nubank', arquivado: false, limiteCentavos: 350000 }],
      condicoes: [
        {
          id: 'f-1',
          versao: 2,
          descricao: 'Aluguel',
          categoria: 'Casa',
          dia: 5,
          centavos: 150000,
          inicio: '2026-01-01',
          fim: null,
        },
        {
          id: 'f-1',
          versao: 2,
          descricao: 'Aluguel reajustado',
          categoria: 'Casa',
          dia: 5,
          centavos: 165000,
          inicio: '2026-06-01',
          fim: '2026-12-01',
        },
      ],
    },
    [
      {
        id: 't-1',
        versao: 1,
        tipo: 'despesa',
        descricao: 'Aluguel reajustado',
        categoria: 'Casa',
        centavos: 165000,
        data: '2026-06-05',
        meio: 'cartao',
        cartao: 'c-1',
        fixo: 'f-1',
        competencia: '2026-06-01',
      },
    ],
    new Map([['c-1', '#112233']]),
    new Map([['f-1', 'DINHEIRO']]),
  );

  assert.equal(completo.dados.config.rendaMensal, 5000);
  assert.equal(completo.dados.config.dinheiroGuardadoAtual, 1200.5);
  assert.equal(completo.dados.cartoes[0]?.cor, '#112233');
  assert.equal(completo.dados.cartoes[0]?.limite, 3500);
  assert.equal(completo.dados.fixos.length, 1);
  assert.equal(completo.dados.fixos[0]?.valor, 1650);
  assert.equal(completo.dados.fixos[0]?.vigenteDesde, '2026-06');
  assert.equal(completo.dados.fixos[0]?.vigenteAte, '2026-12');
  assert.equal(completo.dados.fixos[0]?.historico?.[0]?.vigenteAte, '2026-05');
  assert.equal(completo.dados.transacoes[0]?.metodoPagamento, 'c-1');
  assert.equal(completo.dados.transacoes[0]?.competenciaFixo, '2026-06');

  const payloadCartao = criarPayloadCartao(completo.dados.cartoes[0]!, 3, 'k-1');
  assert.equal(payloadCartao.limiteCentavos, 350000);
  const payloadPlano = criarPayloadPlano(completo.dados.config, 'p-1', 2, 'k-2');
  assert.equal(payloadPlano.guardadoCentavos, 120050);
  const payloadFixo = criarPayloadFixo(completo.dados.fixos[0]!, 2, 'k-3');
  assert.equal(payloadFixo.inicio, '2026-06-01');
  const payloadPagamento = criarPayloadPagamento(completo.dados.transacoes[0]!, 2, 'k-4');
  assert.equal(payloadPagamento.meio, 'cartao');
  assert.equal(payloadPagamento.cartao, 'c-1');
  const payloadTransacao = criarPayloadTransacao(
    { ...completo.dados.transacoes[0]!, origemFixoId: undefined, metodoPagamento: 'PIX' },
    'k-5',
  );
  assert.equal(payloadTransacao.meio, 'pix');
  assert.equal(payloadTransacao.cartao, null);
});

test('protocoloSignalR_QuandoRecebeHandshakePingAvisoEEncerramento_DeveDecodificarQuadros', () => {
  const pacote =
    [
      '{}',
      '{"type":6}',
      JSON.stringify({
        type: 1,
        target: 'ContaAlterada',
        arguments: [{ nome: 'ContaAlterada', versao: 1, id: 'e-1', geracao: 'g-1', revisao: 7 }],
      }),
      '{"type":7,"error":"Sessao expirada"}',
    ].join(SEPARADOR_QUADRO_SIGNALR) + SEPARADOR_QUADRO_SIGNALR;

  const eventos = decodificarQuadrosSignalR(pacote, true);
  assert.equal(eventos.length, 4);
  assert.deepEqual(eventos[0], { tipo: 'handshake_ok' });
  assert.deepEqual(eventos[1], { tipo: 'ping' });
  assert.deepEqual(eventos[2], {
    tipo: 'conta_alterada',
    aviso: { nome: 'ContaAlterada', versao: 1, id: 'e-1', geracao: 'g-1', revisao: 7 },
  });
  assert.deepEqual(eventos[3], { tipo: 'encerrado', erro: 'Sessao expirada' });
  assert.equal(
    resolverUrlHubMesmaOrigem({ protocol: 'https:', host: 'app.cash.invalid' }),
    'wss://app.cash.invalid/hub/avisos',
  );
  assert.equal(lerCookiePorNome('a=1; XSRF-TOKEN=tok%3D123; b=2', 'XSRF-TOKEN'), 'tok=123');
});

test('AdaptadorSessaoWeb_QuandoEntraReemiteCsrfEDistingueErrosESai_DeveCumprirAdr0010', async () => {
  const chamadas: { url: string; metodo: string; csrf: string | null }[] = [];
  let autenticado = false;
  let csrfAtual = 'csrf-pre-login';

  const fetchMock: FetchHttpFn = async (url, init) => {
    const headers = new Headers(init?.headers);
    chamadas.push({ url, metodo: init?.method ?? 'GET', csrf: headers.get('x-xsrf-token') });

    if (url === '/auth/csrf') {
      return new Response(null, { status: 204 });
    }
    if (url === '/auth/entrar') {
      const corpo = JSON.parse(String(init?.body)) as { email: string; senha: string };
      if (corpo.senha === 'errada') return new Response(null, { status: 401 });
      if (headers.get('x-xsrf-token') !== csrfAtual) return new Response(null, { status: 403 });
      autenticado = true;
      csrfAtual = 'csrf-pos-login';
      return new Response(null, { status: 204 });
    }
    if (url === '/api/sessao/') {
      if (!autenticado) return new Response(null, { status: 401 });
      return new Response(JSON.stringify({ usuario: 'u-1', antiforgery: csrfAtual }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url === '/api/sessao/sair') {
      if (headers.get('x-xsrf-token') !== 'csrf-pos-login') {
        return new Response(null, { status: 403 });
      }
      autenticado = false;
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 503 });
  };

  const injetor = Injector.create({
    providers: [
      { provide: FETCH_HTTP, useValue: fetchMock },
      ClienteHttpWebService,
      AdaptadorSessaoWebService,
    ],
  });

  const http = injetor.get(ClienteHttpWebService);
  const adaptador = injetor.get(AdaptadorSessaoWebService);

  // URL absoluta e access_token na query devem ser rejeitados no cliente.
  await assert.rejects(() => http.requisitar('https://externo.invalid/api'), ErroHttpApi);
  await assert.rejects(() => http.requisitar('/hub/avisos?access_token=abc'), ErroHttpApi);

  http.definirAntiforgery('csrf-pre-login');
  await assert.rejects(
    () => adaptador.entrar('pessoa@exemplo.invalid', 'errada'),
    (erro: unknown) => erro instanceof ErroAutenticacao && erro.codigo === 'credenciais_invalidas',
  );

  const sessao = await adaptador.entrar('pessoa@exemplo.invalid', 'correta');
  assert.equal(sessao.usuario, 'u-1');

  // Sair deve usar o token antiforgery reemitido após o login.
  await adaptador.sair(true);
  const chamadaSaida = chamadas.find((c) => c.url === '/api/sessao/sair');
  assert.equal(chamadaSaida?.csrf, 'csrf-pos-login');
  assert.equal(await adaptador.consultar(), null);
});

test('AcessoFinanceiroRemotoESincronizacao_QuandoOperaEmMemoria_DeveIsolarContasReconciliarEBloquearLegado', async () => {
  let geracaoServidor = 'g-1';
  let revisaoServidor = 1;
  let usuarioAtual = 'conta-a';
  let cartoesServidor: CadastrosContaDto['cartoes'] = [];

  const fetchMock: FetchHttpFn = async (url, init) => {
    const headers = new Headers(init?.headers);
    const etag = `"${geracaoServidor}-${revisaoServidor}"`;

    if (url === '/api/v1/cadastros') {
      if (headers.get('if-none-match') === etag) {
        return new Response(null, { status: 304, headers: { ETag: etag } });
      }
      const cadastros: CadastrosContaDto = {
        geracao: geracaoServidor,
        revisao: revisaoServidor,
        planejamento: null,
        cartoes: cartoesServidor,
        condicoes: [],
      };
      return new Response(JSON.stringify(cadastros), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: etag },
      });
    }

    if (url.startsWith('/api/v1/transacoes?')) {
      if (headers.get('if-none-match') === etag) {
        return new Response(null, { status: 304, headers: { ETag: etag } });
      }
      const historico: HistoricoDto = {
        geracao: geracaoServidor,
        revisao: revisaoServidor,
        receitasCentavos: 0,
        despesasCentavos: 0,
        quantidade: 0,
        itens: [],
      };
      return new Response(JSON.stringify(historico), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: etag },
      });
    }

    if (url === '/api/v1/cartoes' && init?.method === 'POST') {
      const corpo = JSON.parse(String(init.body)) as {
        id: string;
        nome: string;
        arquivado: boolean;
        limiteCentavos: number | null;
      };
      revisaoServidor += 1;
      cartoesServidor = [
        {
          id: corpo.id,
          versao: 1,
          nome: corpo.nome,
          arquivado: corpo.arquivado,
          limiteCentavos: corpo.limiteCentavos,
        },
      ];
      return new Response(JSON.stringify({ id: corpo.id, versao: 1, revisao: revisaoServidor }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(null, { status: 404 });
  };

  let adaptadorAutenticado = true;
  const adaptadorStub: AdaptadorSessao = {
    consultar: async () => (adaptadorAutenticado ? { usuario: usuarioAtual } : null),
    entrar: async () => {
      adaptadorAutenticado = true;
      return { usuario: usuarioAtual };
    },
    renovar: async () => adaptadorAutenticado,
    sair: async () => {
      adaptadorAutenticado = false;
    },
    solicitarExclusaoConta: async () => undefined,
    confirmarExclusaoConta: async () => {
      adaptadorAutenticado = false;
    },
  };

  const enviadosSocket: string[] = [];
  const sockets: SocketTempoReal[] = [];
  const fabricaSocket = (): SocketTempoReal => {
    const socket: SocketTempoReal = {
      readyState: 1,
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
      send: (dados: string) => enviadosSocket.push(dados),
      close: () => undefined,
    };
    sockets.push(socket);
    return socket;
  };

  const injetor = Injector.create({
    providers: [
      { provide: FETCH_HTTP, useValue: fetchMock },
      { provide: ADAPTADOR_SESSAO, useValue: adaptadorStub },
      { provide: FABRICA_WEBSOCKET, useValue: fabricaSocket },
      { provide: NgZone, useValue: criarZonaSincrona() },
      ClienteHttpWebService,
      SessaoService,
      AcessoFinanceiroRemotoService,
      SincronizacaoService,
    ],
  });

  const sessao = injetor.get(SessaoService);
  const http = injetor.get(ClienteHttpWebService);
  const acesso = injetor.get(AcessoFinanceiroRemotoService);
  const sync = injetor.get(SincronizacaoService);
  http.definirAntiforgery('csrf-valido');

  // Sem sessão restaurada, deve bloquear carregamento e envios.
  await assert.rejects(() => acesso.carregar(), ErroAutenticacao);

  assert.equal(await sessao.restaurar(), 'autenticada');
  const inicial = await acesso.carregar();
  assert.equal(inicial.cartoes.length, 0);
  assert.equal(acesso.geracaoConta(), 'g-1');
  assert.equal(acesso.revisaoConta(), 1);

  // Leitura condicional 304 preserva snapshot sem erro.
  const emCacheMemoria = await acesso.carregar();
  assert.equal(emCacheMemoria.cartoes.length, 0);

  // Escrita atualiza revisão e versão.
  await acesso.cartoes.salvar({ id: 'c-1', nome: 'Inter', cor: '#f97316', limite: 2000 });
  assert.equal(acesso.revisaoConta(), 2);

  // Simula atualização remota + troca de geração (ADR-0009) via SignalR.
  const aplicacoes: { cartoes: number; trocaGeracao: boolean }[] = [];
  const locationAnterior = globalThis.location;
  Object.defineProperty(globalThis, 'location', {
    value: { protocol: 'https:', host: 'app.cash.invalid' },
    configurable: true,
  });
  try {
    runInInjectionContext(injetor, () => {
      sync.conectar((dados, trocaGeracao) => {
        aplicacoes.push({ cartoes: dados.cartoes.length, trocaGeracao });
      });
    });

    const ultimoSocket = sockets[0];
    assert.ok(ultimoSocket);
    ultimoSocket.onopen?.(new Event('open'));
    assert.equal(enviadosSocket[0], QUADRO_HANDSHAKE_SIGNALR);

    ultimoSocket.onmessage?.({ data: '{}' + SEPARADOR_QUADRO_SIGNALR } as MessageEvent<string>);
    assert.equal(sync.estado(), 'conectado');

    ultimoSocket.onmessage?.({ data: QUADRO_PING_SIGNALR } as MessageEvent<string>);
    assert.equal(enviadosSocket[1], QUADRO_PING_SIGNALR);

    geracaoServidor = 'g-2';
    revisaoServidor = 1;
    cartoesServidor = [];
    await sync.reconciliarAgora(true);
    assert.equal(aplicacoes.length, 1);
    assert.equal(aplicacoes[0]?.trocaGeracao, true);
    assert.equal(aplicacoes[0]?.cartoes, 0);
  } finally {
    sync.desconectar();
    Object.defineProperty(globalThis, 'location', {
      value: locationAnterior,
      configurable: true,
    });
  }

  // Troca de conta limpa completamente o estado anterior.
  try {
    await sessao.sair(false);
    acesso.limparEstado();
    usuarioAtual = 'conta-b';
    assert.equal(acesso.geracaoConta(), null);
    await assert.rejects(() => acesso.carregar(), ErroAutenticacao);
  } finally {
    sessao.ngOnDestroy();
  }
});
test('Novas senhas contam caracteres Unicode e respeitam o limite em bytes', () => {
  assert.equal(senhaValida(' '.repeat(15)), false);
  assert.equal(senhaValida('a'.repeat(13) + '🌙'), false);
  assert.equal(senhaValida('a'.repeat(14) + '🌙'), true);
  assert.equal(senhaValida('á'.repeat(36)), true);
  assert.equal(senhaValida('á'.repeat(37)), false);
});

test('AdaptadorSessaoWebService_ExclusaoConta_DeveEnviarCsrfTratarErrosELimparSessao', async () => {
  let tentativasSolicitar = 0;
  const fetchMock: FetchHttpFn = async (url, init) => {
    const headers = new Headers(init?.headers);
    if (headers.get('x-xsrf-token') !== 'csrf-ativo') {
      return new Response(null, { status: 403 });
    }
    if (url === '/api/sessao/excluir-conta/solicitar') {
      tentativasSolicitar += 1;
      return new Response(null, { status: tentativasSolicitar === 1 ? 202 : 429 });
    }
    if (url === '/api/sessao/excluir-conta/confirmar') {
      const corpo = JSON.parse(String(init?.body ?? '{}')) as { codigo?: string };
      return new Response(null, { status: corpo.codigo === '12345678' ? 204 : 400 });
    }
    return new Response(null, { status: 404 });
  };

  const injetor = Injector.create({
    providers: [
      { provide: FETCH_HTTP, useValue: fetchMock },
      ClienteHttpWebService,
      AdaptadorSessaoWebService,
    ],
  });

  const http = injetor.get(ClienteHttpWebService);
  const adaptador = injetor.get(AdaptadorSessaoWebService);
  http.definirAntiforgery('csrf-ativo');

  await adaptador.solicitarExclusaoConta();
  await assert.rejects(
    () => adaptador.solicitarExclusaoConta(),
    (erro: unknown) => erro instanceof ErroAutenticacao && erro.codigo === 'limite_excedido',
  );
  await assert.rejects(
    () => adaptador.confirmarExclusaoConta('000000'),
    (erro: unknown) => erro instanceof ErroAutenticacao && erro.codigo === 'codigo_invalido',
  );
  await adaptador.confirmarExclusaoConta('12345678');
});

test('nomeUsuario_DeveNormalizarEValidarLimitesOpcionalmente', () => {
  assert.equal(normalizarNomeUsuario('  Ana   Maria  '), 'Ana Maria');
  assert.equal(nomeUsuarioValido(''), true);
  assert.equal(nomeUsuarioValido('A'), false);
  assert.equal(nomeUsuarioValido('Ana'), true);
  assert.equal(nomeUsuarioValido('a'.repeat(60)), true);
  assert.equal(nomeUsuarioValido('a'.repeat(61)), false);
});

test('AdaptadorSessaoWebService_CaptchaAdaptativoEPerfil_DeveSinalizarDesafioESalvarNome', async () => {
  const fetchMock: FetchHttpFn = async (url, init) => {
    if (url === '/auth/config') {
      return new Response(
        JSON.stringify({ googleHabilitado: true, turnstileSiteKey: '0x4AAAAAAA-teste' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url === '/auth/csrf') {
      return new Response(null, { status: 204 });
    }
    if (url === '/auth/entrar') {
      const corpo = JSON.parse(String(init?.body ?? '{}')) as {
        senha?: string;
        captchaToken?: string;
      };
      if (corpo.senha === 'errada') {
        return new Response(
          JSON.stringify({ codigo: 'credenciais_invalidas', captchaObrigatorio: true }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (!corpo.captchaToken) {
        return new Response(
          JSON.stringify({ codigo: 'captcha_obrigatorio', captchaObrigatorio: true }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(null, { status: 204 });
    }
    if (url === '/api/sessao/') {
      return new Response(JSON.stringify({ usuario: 'u-1', nome: 'Ana', antiforgery: 'csrf-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url === '/api/sessao/perfil') {
      const corpo = JSON.parse(String(init?.body ?? '{}')) as { nome?: string | null };
      if (corpo.nome === 'A') {
        return new Response(null, { status: 400 });
      }
      return new Response(JSON.stringify({ nome: corpo.nome ?? null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(null, { status: 404 });
  };

  const injetor = Injector.create({
    providers: [
      { provide: FETCH_HTTP, useValue: fetchMock },
      ClienteHttpWebService,
      AdaptadorSessaoWebService,
    ],
  });

  const adaptador = injetor.get(AdaptadorSessaoWebService);
  const config = await adaptador.consultarConfiguracao();
  assert.deepEqual(config, { googleHabilitado: true, turnstileSiteKey: '0x4AAAAAAA-teste' });

  await assert.rejects(
    () => adaptador.entrar('ana@example.invalid', 'errada'),
    (erro: unknown) =>
      erro instanceof ErroAutenticacao &&
      erro.codigo === 'credenciais_invalidas' &&
      erro.captchaObrigatorio === true,
  );

  await assert.rejects(
    () => adaptador.entrar('ana@example.invalid', 'correta'),
    (erro: unknown) =>
      erro instanceof ErroAutenticacao &&
      erro.codigo === 'captcha_obrigatorio' &&
      erro.captchaObrigatorio === true,
  );

  const sessao = await adaptador.entrar('ana@example.invalid', 'correta', 'token-ok');
  assert.deepEqual(sessao, { usuario: 'u-1', nome: 'Ana' });

  assert.equal(await adaptador.atualizarNome('Aninha'), 'Aninha');
  await assert.rejects(
    () => adaptador.atualizarNome('A'),
    (erro: unknown) => erro instanceof ErroAutenticacao && erro.codigo === 'validacao',
  );
});
