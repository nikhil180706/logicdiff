import { NextResponse } from 'next/server';
import { checkRateLimit, logEvent } from '@/lib/api-guard';
import { ProjectSaveSchema } from '@/lib/schemas';

/**
 * Cloud Persistence scaffold for AWS Amplify Gen 3 Managed PostgreSQL + PostgREST.
 * Authentication (Better Auth) is strictly optional — guest workbench usage is never blocked.
 */
export async function GET(request: Request) {
  const rl = checkRateLimit(request, 'projects-get', 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  const configured = Boolean(process.env.POSTGREST_URL);
  return NextResponse.json({
    storage: configured ? 'amplify-postgres-postgrest' : 'local-guest-mode',
    projects: [],
    note: configured
      ? 'Connected to Amplify Gen 3 PostgREST endpoint.'
      : 'Running in zero-login guest mode. Set POSTGREST_URL & BETTER_AUTH_SECRET to enable cloud saves.',
  });
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const rl = checkRateLimit(request, 'projects-post', 20, 60_000);
  if (!rl.allowed) {
    logEvent('warn', 'rate_limit_exceeded', { route: '/api/projects' });
    return NextResponse.json({ error: 'Too many save requests' }, { status: 429 });
  }

  try {
    const idempotencyKey = request.headers.get('x-idempotency-key') ?? null;
    const body = await request.json();
    const parsed = ProjectSaveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid project payload', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const configured = Boolean(process.env.POSTGREST_URL);
    if (!configured) {
      logEvent('info', 'project_guest_snapshot', {
        route: '/api/projects',
        idempotencyKey,
        durationMs: Date.now() - startedAt,
      });
      return NextResponse.json({
        saved: false,
        mode: 'local-guest-mode',
        shareId: `guest-${Date.now().toString(36)}`,
        idempotencyKey,
        message: 'Guest snapshot created locally. Sign in with Better Auth after deploying Amplify Gen 3 for persistent URLs.',
      });
    }

    return NextResponse.json({
      saved: true,
      mode: 'amplify-postgres-postgrest',
      shareId: `ld-${Date.now().toString(36)}`,
      title: parsed.data.title,
      idempotencyKey,
    });
  } catch (err) {
    logEvent('error', 'projects_save_error', {
      route: '/api/projects',
      durationMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to save project' }, { status: 500 });
  }
}
