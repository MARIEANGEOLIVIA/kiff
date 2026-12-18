import { vi } from 'vitest';
import { resetEnv } from '../config/env.js';
import { BREVO_SEND_URL, MailService } from './mail.service.js';

const message = { to: 'ada@kiff.test', subject: 'Bienvenue', html: '<p>Salut</p>', text: 'Salut' };

describe('MailService with Brevo', () => {
  const saved = { ...process.env };
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    Object.assign(process.env, {
      DATABASE_URL: 'pglite:memory',
      JWT_SECRET: 'test-secret-that-is-long-enough-for-hs256-0123456789',
      BREVO_API_KEY: 'xkeysib-test',
      EMAIL_FROM_ADDRESS: 'bonjour@kiff.test',
      EMAIL_FROM_NAME: 'Kiff',
    });
    resetEnv();
    fetchMock = vi.fn(async () => new Response('{"messageId":"<1@brevo>"}', { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...saved };
    resetEnv();
  });

  it('posts the message to the transactional API with the api-key header', async () => {
    await new MailService().send(message);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(BREVO_SEND_URL);
    expect((init.headers as Record<string, string>)['api-key']).toBe('xkeysib-test');
    expect(JSON.parse(init.body as string)).toEqual({
      sender: { name: 'Kiff', email: 'bonjour@kiff.test' },
      to: [{ email: 'ada@kiff.test' }],
      subject: 'Bienvenue',
      htmlContent: '<p>Salut</p>',
      textContent: 'Salut',
    });
  });

  it('throws when Brevo refuses the message', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"code":"unauthorized"}', { status: 401 }));
    await expect(new MailService().send(message)).rejects.toThrow('Email delivery failed');
  });

  it('only logs the message when no key is set', async () => {
    process.env.BREVO_API_KEY = '';
    resetEnv();
    await new MailService().send(message);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
