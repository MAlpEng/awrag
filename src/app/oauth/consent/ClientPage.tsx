'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { ShieldCheck, FileText, Search, Database } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function OAuthConsentPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientId = searchParams.get('client_id');
  const redirectUri = searchParams.get('redirect_uri');
  const state = searchParams.get('state');

  const permissions = [
    {
      icon: FileText,
      title: 'View your awRAG projects',
      description: 'Access the list and structure of your document projects'
    },
    {
      icon: Database,
      title: 'Read your document contents',
      description: 'Access the content of documents you\'ve uploaded'
    },
    {
      icon: Search,
      title: 'Perform semantic searches',
      description: 'Search across your documents to find relevant information'
    },
    {
      icon: Database,
      title: 'Access your awRAG library',
      description: 'Connect and use your document library within Laiers'
    }
  ];

  useEffect(() => {
    if (!clientId || !redirectUri) {
      setError('Invalid authorization request. Missing required parameters.');
    }
  }, [clientId, redirectUri]);

  const handleApprove = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/oauth/consent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          state: state,
          approved: true
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to process consent');
      }

      if (data.redirect_url) {
        window.location.href = data.redirect_url;
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred while processing your request');
      setIsLoading(false);
    }
  };

  const handleDeny = async () => {
    setIsLoading(true);

    try {
      const response = await fetch('/api/oauth/consent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          state: state,
          approved: false
        })
      });

      const data = await response.json();

      if (data.redirect_url) {
        window.location.href = data.redirect_url;
      }
    } catch (err) {
      const callbackUrl = new URL(redirectUri || 'https://app.laiers.ai/oauth/callback');
      callbackUrl.searchParams.set('error', 'access_denied');
      callbackUrl.searchParams.set('error_description', 'User denied authorization');
      if (state) {
        callbackUrl.searchParams.set('state', state);
      }
      window.location.href = callbackUrl.toString();
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md p-5">
        <div className="mb-5 flex items-center justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-[var(--r-pill)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
        </div>

        <h1 className="t-h2 mb-2 text-center">Authorize Laiers</h1>

        <p className="t-body-s mb-6 text-center">Laiers wants to access your awRAG account</p>

        {error && (
          <div className="mb-5 rounded-[var(--r-s)] border border-[var(--danger-solid)] bg-[var(--danger-soft)] px-3 py-2">
            <p className="t-caption text-[var(--danger-text)]">{error}</p>
          </div>
        )}

        <div className="mb-6 flex flex-col gap-2">
          <p className="t-label mb-2">This application will be able to</p>
          {permissions.map((permission, index) => (
            <div
              key={index}
              className="flex items-start gap-3 rounded-[var(--r-s)] border border-[var(--edge)] bg-[var(--tile)] px-3 py-2.5 transition-colors [transition-duration:var(--dur-1)] hover:bg-[var(--row)]"
            >
              <div className="mt-0.5 shrink-0 text-[var(--accent-text)]">
                <permission.icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="t-body-s font-semibold text-[var(--ink)]">{permission.title}</p>
                <p className="t-caption">{permission.description}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={handleDeny} disabled={isLoading}>
            Deny
          </Button>
          <Button className="flex-1" onClick={handleApprove} disabled={isLoading}>
            {isLoading ? 'Processing...' : 'Authorize'}
          </Button>
        </div>

        <p className="t-caption mt-5 text-center">
          By authorizing, you allow Laiers to access your awRAG library.{' '}
          <a
            href="/privacy-policy"
            target="_blank"
            className="text-[var(--accent-text)] underline"
          >
            Privacy Policy
          </a>
        </p>
      </Card>
    </div>
  );
}
