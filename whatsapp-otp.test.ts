import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';
import { Webhook } from 'standardwebhooks';
import { describe, expect, it, vi } from 'vitest';

const secret = Buffer.from('test-only-webhook-signing-secret').toString('base64');
const source = readFileSync(new URL('./supabase/functions/send-whatsapp-otp/index.ts', import.meta.url), 'utf8');

function hook(providerResponse: unknown = { messages: [{ id: 'message-id' }] }, responseStatus = 200) {
  let handler: (request: Request) => Promise<Response>;
  const send = vi.fn(async (_url: URL, _options: RequestInit) => Response.json(providerResponse, { status: responseStatus }));
  const env = { SEND_SMS_HOOK_SECRET: 'v1,whsec_' + secret, WHATSAPP_ACCESS_TOKEN: 'test-key', WHATSAPP_PHONE_NUMBER_ID: '123456789', WHATSAPP_OTP_TEMPLATE_NAME: 'deedcraft_verification', WHATSAPP_OTP_TEMPLATE_LANGUAGE: 'en_US', WHATSAPP_GRAPH_VERSION: 'v27.0' };
  const code = transformSync(source.replace(/^import .*standardwebhooks.*;\r?\n/, ''), { loader: 'ts' }).code;
  runInNewContext(code, {
    Webhook, Response, URL, AbortSignal, fetch: send,
    Deno: { env: { get: (key: string) => env[key] }, serve: (callback: typeof handler) => { handler = callback; } },
  });
  return { send, call: (request: Request) => handler(request) };
}

function request(payload: unknown, time = new Date(), signed = true) {
  const body = JSON.stringify(payload);
  const headers = signed ? {
    'webhook-id': 'test-event',
    'webhook-timestamp': String(Math.floor(time.getTime() / 1000)),
    'webhook-signature': new Webhook(secret).sign('test-event', time, body),
  } : {};
  return new Request('https://example.com/send-sms', { method: 'POST', headers, body });
}

describe('WhatsApp Supabase OTP hook', () => {
  const payload = { user: { phone: '919111111111', phone_change: '919222222222' }, sms: { phone: '+919333333333', otp: '123456' } };
  it('rejects unsigned and expired requests before making a provider call', async () => {
    const test = hook();
    expect((await test.call(request(payload, new Date(), false))).status).toBe(401);
    expect((await test.call(request(payload, new Date(Date.now() - 3600000)))).status).toBe(401);
    expect(test.send).not.toHaveBeenCalled();
  });
  it('sends the signed destination and Supabase code, including phone changes', async () => {
    const test = hook();
    const response = await test.call(request(payload));
    expect(response.status).toBe(200);
    const destination = test.send.mock.calls[0][0] as URL;
    expect(destination.hostname).toBe('graph.facebook.com');
    expect(destination.search).toBe('');
    const body = JSON.parse(test.send.mock.calls[0][1].body as string);
    expect(body.to).toBe('919333333333');
    expect(body.messaging_product).toBe('whatsapp');
    expect(body.template.components[0].parameters[0].text).toBe('123456');
    expect(body.template.components[1].parameters[0].text).toBe('123456');
    expect(destination.searchParams.get('authkey')).toBeNull();
    expect(await response.text()).not.toContain('123456');
  });
  it('rejects invalid destinations and reports provider rejection without leaking the payload', async () => {
    const test = hook({ type: 'error' });
    expect((await test.call(request({ ...payload, sms: { phone: 'invalid', otp: '123456' } }))).status).toBe(422);
    expect(test.send).not.toHaveBeenCalled();
    const response = await test.call(request(payload));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('123456');
  });
  it('rejects provider rate limits even when an unexpected response contains a message ID', async () => {
    const test = hook({ messages: [{ id: 'unexpected-id' }] }, 429);
    expect((await test.call(request(payload))).status).toBe(502);
  });
  it('delivers phone changes to the pending number on older Supabase hook payloads', async () => {
    const test = hook();
    expect((await test.call(request({ user: payload.user, sms: { otp: '123456' } }))).status).toBe(200);
    const body = JSON.parse(test.send.mock.calls[0][1].body as string);
    expect(body.to).toBe('919222222222');
  });
});
