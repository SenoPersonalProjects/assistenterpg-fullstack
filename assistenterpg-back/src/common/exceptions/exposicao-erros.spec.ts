import { Logger } from '@nestjs/common';
import { urlSemSegredos } from '../http/request-trace.util';
import { handlePrismaError } from './database.exception';

describe('exposição de informações em erros e logs', () => {
  const nodeEnv = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = nodeEnv;
    jest.restoreAllMocks();
  });

  it('oculta code, state e token da URL', () => {
    expect(
      urlSemSegredos('/auth/google/callback?code=a1&state=b2&scope=email'),
    ).toBe(
      '/auth/google/callback?code=[REDACTED]&state=[REDACTED]&scope=email',
    );
    expect(urlSemSegredos('/x?token=abc')).toBe('/x?token=[REDACTED]');
    expect(urlSemSegredos('/x?pagina=1')).toBe('/x?pagina=1');
  });

  it('não devolve a mensagem interna do banco em produção', () => {
    process.env.NODE_ENV = 'production';
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    let resposta = '';
    try {
      handlePrismaError(new Error('SELECT segredo_interno FROM x'));
    } catch (error) {
      const e = error as { message: string; details?: unknown };
      resposta = e.message + JSON.stringify(e.details ?? null);
    }
    expect(resposta).not.toContain('segredo_interno');
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('segredo_interno'),
    );
  });
});
