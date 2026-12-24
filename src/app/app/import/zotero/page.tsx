"use client";

import * as React from "react";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { YouTubeEmbed } from "@/components/how-it-works/YouTubeEmbed";

import {
  BookOpen,
  ExternalLink,
  Loader2,
  Download,
  FileText,
  Info
} from "lucide-react";
import { useToast } from "@/hooks/useToast";

interface ZoteroCollection {
  key: string;
  data: {
    name: string;
    parentCollection?: string;
  };
  itemCount?: number;
}

interface LibraryPreview {
  collections: ZoteroCollection[];
  totalItems: number;
  estimatedCost: number;
}

interface ImportProgress {
  status: 'idle' | 'previewing' | 'importing' | 'completed' | 'failed';
  totalItems: number;
  processedItems: number;
  currentCollection: string;
  errors: string[];
}

export default function ZoteroImportPage() {
  const { toast } = useToast();
  const [userId, setUserId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [preview, setPreview] = useState<LibraryPreview | null>(null);
  const [selectedCollections, setSelectedCollections] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<ImportProgress>({
    status: 'idle',
    totalItems: 0,
    processedItems: 0,
    currentCollection: '',
    errors: []
  });
  const [showImportNotification, setShowImportNotification] = useState(false);

  const handlePreview = async () => {
    if (!userId.trim() || !apiKey.trim()) {
      toast({
        title: "Missing Information",
        description: "Please enter both Zotero User ID and API Key",
        variant: "destructive"
      });
      return;
    }

    setProgress(prev => ({ ...prev, status: 'previewing' }));
    setShowImportNotification(false); // Reset notification when previewing new library

    try {
      const response = await fetch(`/api/import/zotero/preview?userId=${encodeURIComponent(userId)}&apiKey=${encodeURIComponent(apiKey)}`);

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch library preview');
      }

      const result = await response.json();
      const libraryData: LibraryPreview = result.data;
      setPreview(libraryData);

      // Pre-select all collections by default
      setSelectedCollections(new Set(libraryData.collections.map(c => c.key)));

      setProgress(prev => ({ ...prev, status: 'idle' }));

      toast({
        title: "Library Preview Loaded",
        description: `Found ${libraryData.collections.length} collections with ${libraryData.totalItems} documents`,
      });
    } catch (error) {
      console.error('Preview error:', error);
      setProgress(prev => ({ ...prev, status: 'failed' }));
      toast({
        title: "Preview Failed",
        description: error instanceof Error ? error.message : "Failed to load library preview",
        variant: "destructive"
      });
    }
  };

  const handleStartImport = async () => {
    if (!preview || selectedCollections.size === 0) {
      toast({
        title: "No Collections Selected",
        description: "Please select at least one collection to import",
        variant: "destructive"
      });
      return;
    }

    setProgress(prev => ({
      ...prev,
      status: 'importing',
      totalItems: preview.totalItems,
      processedItems: 0,
      errors: []
    }));

    try {
      const response = await fetch('/api/import/zotero/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          apiKey,
          selectedCollections: Array.from(selectedCollections)
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to start import');
      }

      // Show the persistent notification
      setShowImportNotification(true);

      toast({
        title: "Import Started",
        description: "Your Zotero library import is running in the background.",
      });

      // Reset status after 3 seconds
      setTimeout(() => {
        setProgress(prev => ({ ...prev, status: 'idle' }));
      }, 3000);
    } catch (error) {
      console.error('Import start error:', error);
      setProgress(prev => ({ ...prev, status: 'failed' }));
      toast({
        title: "Import Failed to Start",
        description: error instanceof Error ? error.message : "Failed to start import",
        variant: "destructive"
      });
    }
  };


  const toggleCollection = (collectionKey: string) => {
    setSelectedCollections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(collectionKey)) {
        newSet.delete(collectionKey);
      } else {
        newSet.add(collectionKey);
      }
      return newSet;
    });
  };

  const toggleSelectAll = () => {
    if (selectedCollections.size === preview?.collections.length) {
      setSelectedCollections(new Set());
    } else {
      setSelectedCollections(new Set(preview?.collections.map(c => c.key) || []));
    }
  };


  const isFormValid = userId.trim() && apiKey.trim();
  const canImport = preview && selectedCollections.size > 0 && progress.status !== 'importing';

  return (
    <PageShell
      title="Import from Zotero"
      description="Import your entire Zotero library to make it searchable with AI"
    >
        {/* Credentials Form */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="w-5 h-5" />
              Zotero Credentials
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="userId">Zotero User ID</Label>
              <Input
                id="userId"
                type="text"
                placeholder="e.g., 1234567"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                disabled={progress.status === 'importing'}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="apiKey">API Key</Label>
              <Input
                id="apiKey"
                type="password"
                placeholder="Enter your Zotero API key"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                disabled={progress.status === 'importing'}
              />
              <p className="t-small text-[var(--ink-2)]">
                Create an API key at{" "}
                <a
                  href="https://www.zotero.org/settings/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent-text)] underline-offset-2 hover:underline"
                >
                  zotero.org/settings/keys
                  <ExternalLink className="w-3 h-3" />
                </a>
              </p>
            </div>

            <Button
              onClick={handlePreview}
              disabled={!isFormValid || progress.status === 'previewing' || progress.status === 'importing'}
              className="w-full"
            >
              {progress.status === 'previewing' ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Loading Library...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 mr-2" />
                  Preview Library
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Library Preview */}
        {preview && (
          <>
            <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5" />
                  Library Overview
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">
                    {preview.collections.length} collections
                  </Badge>
                  <Badge variant="secondary">
                    {preview.totalItems} documents
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="t-small font-medium">Select Collections to Import</Label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={toggleSelectAll}
                  disabled={progress.status === 'importing'}
                >
                  {selectedCollections.size === preview.collections.length ? 'Deselect All' : 'Select All'}
                </Button>
              </div>

              <div className="grid gap-2 max-h-60 overflow-y-auto">
                {preview.collections.map((collection) => (
                  <div
                    key={collection.key}
                    className="flex items-center space-x-3 rounded-control border border-[var(--card-hair)] p-2"
                  >
                    <Checkbox
                      id={collection.key}
                      checked={selectedCollections.has(collection.key)}
                      onCheckedChange={() => toggleCollection(collection.key)}
                      disabled={progress.status === 'importing'}
                    />
                    <Label
                      htmlFor={collection.key}
                      className="flex-1 cursor-pointer"
                    >
                      {collection.data.name}
                    </Label>
                    {collection.itemCount && (
                      <Badge variant="outline">{collection.itemCount} items</Badge>
                    )}
                  </div>
                ))}
              </div>

              <Button
                onClick={handleStartImport}
                disabled={!canImport}
                className="w-full"
                size="lg"
              >
                {progress.status === 'importing' ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 mr-2" />
                    Start Import ({selectedCollections.size} collections)
                  </>
                )}
              </Button>
            </CardContent>
            </Card>

            {/* Import Notification Box - appears after clicking import */}
            {showImportNotification && (
              <Card className="border-[var(--edge-2)] bg-[var(--tile)]">
                <CardContent className="p-6">
                  <div className="flex items-start gap-3">
                    <Info className="mt-0.5 h-5 w-5 text-[var(--ink-2)]" strokeWidth={1.8} />
                    <div className="flex-1">
                      <h3 className="mb-2 font-semibold text-[var(--ink)]">
                        Import Running in Background
                      </h3>
                      <p className="mb-3 t-small text-[var(--ink-2)]">
                        The import has successfully started and will continue in the background. This can take some time depending on the size of collections you are importing.
                      </p>
                      <div className="space-y-1 t-small text-[var(--ink-2)]">
                        <p>• You can safely navigate away from this page</p>
                        <p>• Documents will appear in your projects as they're processed</p>
                        <p>• Check your projects page to see imported documents</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}

        {/* YouTube Tutorial Section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-center">
              Watch Zotero Import in Action
            </CardTitle>
            <p className="text-center text-[var(--ink-2)]">
              See how easy it is to import thousands of papers in seconds
            </p>
          </CardHeader>
          <CardContent>
            <YouTubeEmbed
              videoId="rj1t2kE3PEM"
              title="Zotero Library Import Tutorial - awRAG.io"
            />
          </CardContent>
        </Card>

    </PageShell>
  );
}
