import { resolve } from 'node:path';
import { criarDadosDemonstracao } from '../tools/testes/dados-demonstracao.mjs';
import { iniciarServidorTesteAutenticado } from '../tools/testes/servidor-api-teste.mjs';

const porta = Number(process.env['PLAYWRIGHT_PORT'] ?? 4317);
const pastaDist = resolve('dist/csharp-cash');

const servidor = await iniciarServidorTesteAutenticado({
  pastaDist,
  porta,
  cookieHttpLocal: true,
});
servidor.carregarConta('conta-a@cash.invalid', criarDadosDemonstracao(null, true));
console.log(`Servidor Playwright ativo em ${servidor.origem}`);

const encerrar = () => {
  servidor.fechar();
  process.exit(0);
};

process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
