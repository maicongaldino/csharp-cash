import { spawnSync } from 'node:child_process';

const npm = process.env.npm_execpath;
if (!npm) throw new Error('Execute npm run audit:deps para localizar o npm instalado.');

for (const [escopo, argumentos] of [
  ['Todas as dependências', []],
  ['Dependências sem devDependencies', ['--omit=dev']],
]) {
  const resultado = spawnSync(process.execPath, [npm, 'audit', '--json', ...argumentos], {
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 16 * 1024 * 1024,
  });

  if (resultado.error) throw resultado.error;
  if (resultado.status !== 0 && resultado.status !== 1) {
    throw new Error(`Não foi possível executar a auditoria de ${escopo}.`);
  }

  const relatorio = JSON.parse(resultado.stdout);
  if (relatorio.error || !relatorio.metadata?.vulnerabilities || !relatorio.vulnerabilities) {
    throw new Error(`Resposta de auditoria inválida para ${escopo}.`);
  }

  console.log('\n## ' + escopo);
  console.log(JSON.stringify(relatorio.metadata.vulnerabilities));
  for (const [pacote, achado] of Object.entries(relatorio.vulnerabilities)) {
    const origens = achado.via.map((via) =>
      typeof via === 'string'
        ? via
        : { titulo: via.title, url: via.url, intervalo: via.range, severidade: via.severity },
    );
    console.log(
      JSON.stringify({
        pacote,
        severidade: achado.severity,
        direto: achado.isDirect,
        intervalo: achado.range,
        origens,
        correcaoDisponivel: achado.fixAvailable,
      }),
    );
  }
}

console.log(
  '\nDiagnóstico: achados não comprovam alcance em execução. Tratar riscos relevantes antes da publicação.',
);
