// Política compartilhada pelo candidato Cloudflare, servidor de testes e verificação pós-deploy.
export const HEADERS_SEGURANCA = Object.freeze({
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' https://challenges.cloudflare.com",
    "img-src 'self' data: blob: https://*.googleusercontent.com",
    "font-src 'self' data:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    'frame-src https://challenges.cloudflare.com',
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; '),
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
});

export function validarHeadersSeguranca(headers) {
  for (const [nome, esperado] of Object.entries(HEADERS_SEGURANCA)) {
    if (headers.get(nome)?.trim() !== esperado) {
      throw new Error('Header de segurança ausente ou incompatível: ' + nome);
    }
  }
}
