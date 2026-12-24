import { NextResponse } from 'next/server';

/**
 * Lebenszeichen ohne Authentifizierung und ohne Datenbankzugriff.
 *
 * Bewusst getrennt von /api/v1/health (das antwortet im selben Format, ist aber
 * Teil der versionierten API): dieser Endpunkt ist der Healthcheck des
 * Self-Host-Stacks (compose.selfhost.yaml, Dockerfile) und muss auch dann 200
 * liefern, wenn Datenbank oder Embedding-Service gerade nicht erreichbar sind.
 * Wer wissen will, ob der Stack wirklich arbeitet, sieht sich /api/stats oder
 * die Logs an, nicht diesen Ping.
 */
export function GET() {
  return NextResponse.json({ status: 'ok', service: 'awrag-app' }, { status: 200 });
}
