import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Permanent deletion: the admin must type the account's email to confirm it. */
export function DeleteUserDialog({
  user,
  onClose,
  onDelete,
}: {
  user: { id: string; email: string | null } | null;
  onClose: () => void;
  onDelete: (id: string) => Promise<unknown>;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTyped("");
    setError(null);
  }, [user?.id]);

  if (!user) return null;
  const expected = user.email || user.id;
  const matches = typed.trim().toLowerCase() === expected.toLowerCase();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !matches || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onDelete(user.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The user could not be deleted");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent aria-describedby="delete-user-warning">
        <DialogHeader>
          <DialogTitle>Delete this user permanently?</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <p id="delete-user-warning" className="text-sm text-muted-foreground">
            This deletes <strong className="text-foreground">{expected}</strong> with their
            searches, saved reports, favourites, sessions and activity. It cannot be undone. To
            block access but keep the records, suspend the account instead.
          </p>
          <div className="space-y-2">
            <Label htmlFor="delete-user-confirm">Type {expected} to confirm</Label>
            <Input
              id="delete-user-confirm"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              disabled={busy}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={!matches || busy}>
              {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Delete permanently
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
