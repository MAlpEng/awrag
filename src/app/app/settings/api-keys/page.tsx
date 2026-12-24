"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Copy, Trash2, Plus, Key, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageShell } from "@/components/layout/PageShell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/useToast";
import { createClient } from "@/lib/supabase/client";

interface ApiKey {
  id: string;
  name: string | null;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
}

// 2.4: Formularlabel 13/20 in --ink-2, Titel Case (2.6) statt Versal-Mikrolabel.
const fieldLabel = "mb-1.5 block t-caption leading-[20px] font-medium text-[var(--ink-2)]";

export default function ApiKeysPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  // Dialog states
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showKeyDialog, setShowKeyDialog] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [generatedKey, setGeneratedKey] = useState("");

  // Check authentication
  useEffect(() => {
    const checkAuth = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      // Load API keys
      await loadKeys();
    };

    checkAuth();
  }, [router]);

  const loadKeys = async () => {
    try {
      const response = await fetch("/api/v1/keys", {
        method: "GET",
        credentials: "include"
      });

      if (!response.ok) {
        throw new Error("Failed to load API keys");
      }

      const data = await response.json();
      setKeys(data.data || []);
    } catch (error) {
      console.error("Failed to load keys:", error);
      toast({
        title: "Error",
        description: "Failed to load API keys",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const createKey = async () => {
    setCreating(true);
    try {
      const response = await fetch("/api/v1/keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify({ name: newKeyName || undefined })
      });

      if (!response.ok) {
        throw new Error("Failed to create API key");
      }

      const data = await response.json();

      // Show the generated key
      setGeneratedKey(data.data.key);
      setShowCreateDialog(false);
      setShowKeyDialog(true);
      setNewKeyName("");

      // Reload the list
      await loadKeys();
    } catch (error) {
      console.error("Failed to create key:", error);
      toast({
        title: "Error",
        description: "Failed to create API key",
        variant: "destructive"
      });
    } finally {
      setCreating(false);
    }
  };

  const deleteKey = async (keyId: string) => {
    setDeleting(keyId);
    try {
      const response = await fetch(`/api/v1/keys/${keyId}`, {
        method: "DELETE",
        credentials: "include"
      });

      if (!response.ok) {
        throw new Error("Failed to delete API key");
      }

      toast({
        title: "Success",
        description: "API key deleted successfully",
        variant: "default"
      });

      // Reload the list
      await loadKeys();
    } catch (error) {
      console.error("Failed to delete key:", error);
      toast({
        title: "Error",
        description: "Failed to delete API key",
        variant: "destructive"
      });
    } finally {
      setDeleting(null);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({
        title: "Copied",
        description: "API key copied to clipboard",
        variant: "default"
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to copy to clipboard",
        variant: "destructive"
      });
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Never";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--accent-text)]" strokeWidth={1.8} />
      </div>
    );
  }

  return (
    <PageShell
      title="API Keys"
      description="Manage your API keys for external application access"
      actions={
        <Button onClick={() => setShowCreateDialog(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Generate New Key
        </Button>
      }
    >
        {/* Keys List */}
        {keys.length === 0 ? (
          <Card className="p-8 text-center">
            <Key className="mx-auto mb-4 h-10 w-10 text-[var(--ink-3)]" strokeWidth={1.6} />
            <h3 className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">
              No API keys yet
            </h3>
            <p className="mx-auto mt-1 mb-5 max-w-md t-small leading-[22px] text-[var(--ink-2)]">
              Create a key to call the awRAG API from another application.
            </p>
            <Button
              onClick={() => setShowCreateDialog(true)}
              className="gap-2"
            >
              <Plus className="h-4 w-4" />
              Generate New Key
            </Button>
          </Card>
        ) : (
          <div className="space-y-3">
            {keys.map((key) => (
              <Card key={key.id} className="p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Key className="h-4 w-4 shrink-0 text-[var(--ink-3)]" strokeWidth={1.8} />
                      <code className="rounded-tick border border-[var(--card-hair)] bg-[var(--tile)] px-2 py-1 font-mono t-mono leading-[20px] tabular-nums text-[var(--ink)]">
                        {key.prefix}
                      </code>
                      {key.name && (
                        <span className="t-body-s leading-[24px] font-medium">{key.name}</span>
                      )}
                    </div>
                    <div className="t-mono leading-[20px] tabular-nums text-[var(--ink-3)]">
                      Created: {formatDate(key.created_at)} • Last used: {formatDate(key.last_used_at)}
                    </div>
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => deleteKey(key.id)}
                    disabled={deleting === key.id}
                    aria-label="Delete key"
                  >
                    {deleting === key.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} />
                    ) : (
                      <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                    )}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

      {/* Create Key Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate New API Key</DialogTitle>
            <DialogDescription>
              Give your API key an optional name to help you remember what it's for.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="keyName" className={fieldLabel}>Key Name (Optional)</Label>
              <Input
                id="keyName"
                placeholder="e.g., Production App, Development"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                maxLength={50}
              />
              <p className="t-caption leading-[20px] text-[var(--ink-3)]">
                This is for your reference only. It does not affect the key.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowCreateDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={createKey}
              disabled={creating}
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} />
              ) : (
                "Generate Key"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Generated Key Dialog */}
      <Dialog open={showKeyDialog} onOpenChange={setShowKeyDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Your API Key</DialogTitle>
            <DialogDescription>
              <span className="mt-1 flex items-center gap-2 font-medium text-[var(--warning-text)]">
                <AlertCircle className="h-4 w-4" strokeWidth={1.8} />
                Save this key now. It is not shown again.
              </span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className={fieldLabel}>API Key</Label>
              <div className="flex gap-2">
                <Input
                  value={generatedKey}
                  readOnly
                  className="font-mono t-mono tabular-nums"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyToClipboard(generatedKey)}
                  aria-label="Copy key"
                >
                  <Copy className="h-4 w-4" strokeWidth={1.8} />
                </Button>
              </div>
            </div>

            <div className="space-y-2 rounded-block border border-[var(--card-hair)] bg-[var(--tile)] p-4">
              <h4 className="t-caption leading-[20px] font-medium text-[var(--ink-2)]">
                How to use this key
              </h4>
              <code className="block overflow-x-auto rounded-tick border border-[var(--card-hair)] bg-[var(--row)] p-2 font-mono t-mono leading-[20px] text-[var(--ink)]">
                curl https://awrag.io/api/v1/projects \<br />
                {"  "}-H "Authorization: Bearer {generatedKey}"
              </code>
            </div>
          </div>

          <DialogFooter>
            <Button
              onClick={() => {
                setShowKeyDialog(false);
                setGeneratedKey("");
              }}
            >
              I Have Saved the Key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}