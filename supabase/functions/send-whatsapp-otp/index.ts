import { Webhook } from 'npm:standardwebhooks@1.0.0';

// Supabase's Send SMS hook supplies the OTP, even when delivery uses WhatsApp.
Deno.serve(async (request: Request) => {
  const reply = (status: number, message?: string) => Response.json(
    message ? { error: { http_code: status, message } } : {},
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
  if (request.method !== 'POST') return reply(405, 'Method not allowed.');

  const secret = Deno.env.get('SEND_SMS_HOOK_SECRET');
  const accessToken = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
  const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');
  const templateName = Deno.env.get('WHATSAPP_OTP_TEMPLATE_NAME');
  const language = Deno.env.get('WHATSAPP_OTP_TEMPLATE_LANGUAGE');
  const graphVersion = Deno.env.get('WHATSAPP_GRAPH_VERSION');
  if (!secret || !accessToken || !phoneNumberId || !templateName || !language || !graphVersion)
    return reply(503, 'WhatsApp verification is awaiting configuration.');
  if (!/^\d+$/.test(phoneNumberId) || !/^v\d+\.\d+$/.test(graphVersion))
    return reply(503, 'WhatsApp verification configuration is invalid.');

  const payload = await request.text();
  if (payload.length > 65536) return reply(413, 'Request is too large.');
  let event: { user: { phone?: string; phone_change?: string }; sms: { phone?: string; otp?: string } };
  try {
    const verifier = new Webhook(secret.replace(/^v1,whsec_/, ''));
    event = verifier.verify(payload, Object.fromEntries(request.headers)) as typeof event;
  } catch {
    return reply(401, 'Invalid webhook signature.');
  }

  const phone = (event.sms?.phone || event.user?.phone_change || event.user?.phone || '').replace(/^\+/, '');
  const otp = event.sms?.otp || '';
  if (!/^[1-9]\d{6,14}$/.test(phone)) return reply(422, 'Enter a valid WhatsApp number with country code.');
  if (!/^\d{6,9}$/.test(otp)) return reply(422, 'Invalid verification request.');

  const destination = new URL(`https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`);
  try {
    const response = await fetch(destination, {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, type: 'template',
        template: {
          name: templateName, language: { code: language }, components: [
            { type: 'body', parameters: [{ type: 'text', text: otp }] },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: otp }] },
          ],
        },
      }), signal: AbortSignal.timeout(4000),
    });
    const result = await response.json();
    if (!response.ok || !result.messages?.[0]?.id || result.error)
      return reply(502, 'WhatsApp did not accept the verification message. Please try again later.');
    return reply(200);
  } catch {
    return reply(502, 'WhatsApp verification is temporarily unavailable.');
  }
});
