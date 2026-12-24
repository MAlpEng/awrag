import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'crypto';
import { getUser } from '@/lib/supabase/server';
import { logOAuthEvent, getClientInfo } from '@/lib/oauth/audit';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (body.client_id && body.redirect_uri !== undefined && body.approved !== undefined) {
      return handleOAuthConsent(request, body);
    }

    return handleSignupConsent(request, body);
  } catch (error) {
    console.error('Consent API error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

async function handleOAuthConsent(
  request: NextRequest,
  body: { client_id: string; redirect_uri: string; state?: string; approved: boolean }
) {
  const { client_id, redirect_uri, state, approved } = body;
  const { ip, userAgent } = getClientInfo(request);

  const user = await getUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Not authenticated' },
      { status: 401 }
    );
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );

  const { data: client, error: clientError } = await supabaseAdmin
    .from('oauth_clients')
    .select('client_id, redirect_uris')
    .eq('client_id', client_id)
    .single();

  if (clientError || !client) {
    return NextResponse.json(
      { error: 'Invalid client' },
      { status: 400 }
    );
  }

  if (!client.redirect_uris || !client.redirect_uris.includes(redirect_uri)) {
    return NextResponse.json(
      { error: 'Invalid redirect URI' },
      { status: 400 }
    );
  }

  if (!approved) {
    await logOAuthEvent({
      eventType: 'consent_denied',
      clientId: client_id,
      userId: user.id,
      ipAddress: ip,
      userAgent,
      success: false,
      errorMessage: 'User denied authorization'
    });

    const callbackUrl = new URL(redirect_uri);
    callbackUrl.searchParams.set('error', 'access_denied');
    callbackUrl.searchParams.set('error_description', 'User denied authorization');
    if (state) {
      callbackUrl.searchParams.set('state', state);
    }

    return NextResponse.json({
      redirect_url: callbackUrl.toString()
    });
  }

  const { error: consentError } = await supabaseAdmin
    .from('user_consents')
    .insert({
      user_id: user.id,
      consent_type: `oauth_${client_id}`,
      consent_given: true,
      consent_timestamp: new Date().toISOString(),
      ip_address: ip,
      user_agent: userAgent,
    });

  if (consentError) {
    console.error('Failed to store consent:', consentError);
  }

  const authorizationCode = randomBytes(32).toString('hex');

  const { error: insertError } = await supabaseAdmin
    .from('oauth_authorization_codes')
    .insert({
      code: authorizationCode,
      client_id: client_id,
      user_id: user.id,
      redirect_uri: redirect_uri,
    });

  if (insertError) {
    console.error('Failed to create authorization code:', insertError);
    return NextResponse.json(
      { error: 'Failed to generate authorization code' },
      { status: 500 }
    );
  }

  await logOAuthEvent({
    eventType: 'consent_granted',
    clientId: client_id,
    userId: user.id,
    ipAddress: ip,
    userAgent,
    success: true
  });

  const callbackUrl = new URL(redirect_uri);
  callbackUrl.searchParams.set('code', authorizationCode);
  if (state) {
    callbackUrl.searchParams.set('state', state);
  }

  return NextResponse.json({
    redirect_url: callbackUrl.toString()
  });
}

async function handleSignupConsent(
  request: NextRequest,
  body: { user_id?: string; consent_type?: string; consent_given?: boolean }
) {
  const { user_id, consent_type = 'terms_and_privacy', consent_given = true } = body;

  if (!user_id) {
    return NextResponse.json(
      { error: 'Missing user_id' },
      { status: 400 }
    );
  }

  const ip_address = request.headers.get('x-forwarded-for') ||
                     request.headers.get('x-real-ip') ||
                     'unknown';

  const user_agent = request.headers.get('user-agent') || 'unknown';

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );

  const { data, error } = await supabaseAdmin
    .from('user_consents')
    .insert({
      user_id,
      consent_type,
      consent_given,
      consent_timestamp: new Date().toISOString(),
      ip_address,
      user_agent,
    })
    .select()
    .single();

  if (error) {
    console.error('Error storing consent:', error);
    return NextResponse.json(
      { error: 'Failed to store consent record' },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true, data }, { status: 200 });
}
