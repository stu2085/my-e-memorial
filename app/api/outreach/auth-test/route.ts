import { NextRequest, NextResponse } from 'next/server';
import { getOutreachGraphToken } from '../../../../lib/outreach/graph-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const secret = process.env.OUTREACH_AUTH_TEST_SECRET?.trim();

  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (process.env.VERCEL_ENV !== 'production') {
    return NextResponse.json({ error: 'Production only' }, { status: 403 });
  }

  try {
    const token = await getOutreachGraphToken();

    const checkMailbox = async (mailbox: string) => {
      const response = await fetch(
        `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(mailbox)}/mailFolders/inbox/messages?$top=1&$select=id`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
          redirect: 'error',
        }
      );

      await response.body?.cancel();
      return response.status;
    };

    const allowed = await checkMailbox('info@myememorial.com');
    const restricted = await checkMailbox('mike@jmspropertiesonline.com');

    const passed = allowed === 200 && restricted === 403;

    return NextResponse.json({
      authentication: 'passed',
      outreachMailboxStatus: allowed,
      restrictedMailboxStatus: restricted,
      passed
    }, { status: passed ? 200 : 502 });
  } catch {
    return NextResponse.json(
      { error: 'Production authentication or mailbox test failed' },
      { status: 502 }
    );
  }
}

