"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Loader2 } from "lucide-react";

interface ProjectDeleteConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  projectName: string;
  isDeleting?: boolean;
  documentCount?: number;
}

export function ProjectDeleteConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  projectName,
  isDeleting = false,
  documentCount = 0,
}: ProjectDeleteConfirmDialogProps) {
  const [confirmText, setConfirmText] = React.useState("");
  const isConfirmEnabled = confirmText === projectName && !isDeleting;

  // Reset confirmation text when dialog opens/closes
  React.useEffect(() => {
    if (!isOpen) {
      setConfirmText("");
    }
  }, [isOpen]);

  const handleConfirm = () => {
    if (isConfirmEnabled) {
      onConfirm();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && isConfirmEnabled) {
      handleConfirm();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-control bg-[var(--danger-soft)] text-[var(--danger-text)]">
              <AlertTriangle className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <div>
              <DialogTitle className="text-left">Delete Project</DialogTitle>
              <DialogDescription className="text-left">
                This action cannot be undone.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-block border border-[color:var(--danger)] bg-[var(--danger-soft)] p-4">
            <p className="t-small font-medium text-[var(--danger-text)]">
              This will permanently delete:
            </p>
            <ul className="mt-2 space-y-1 t-small text-[var(--danger-text)]">
              <li>• Project "{projectName}"</li>
              <li>• {documentCount} document{documentCount !== 1 ? 's' : ''}</li>
              <li>• All document chunks and embeddings</li>
              <li>• All files from storage</li>
            </ul>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-input" className="t-small font-medium">
              Type the project name to confirm deletion:
            </Label>
            <Input
              id="confirm-input"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={projectName}
              disabled={isDeleting}
              className="font-mono"
              autoComplete="off"
              autoFocus
            />
            <p className="t-caption text-[var(--ink-3)]">
              Expected: <span className="rounded-tick bg-[var(--tile)] px-1 font-mono">{projectName}</span>
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirm}
            disabled={!isConfirmEnabled}
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Deleting...
              </>
            ) : (
              "Delete Project"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}