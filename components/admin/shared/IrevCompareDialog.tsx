"use client";

import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { format } from "date-fns";
import { resultsApi, IrevReconciliation, Result } from "@/lib/api/results";

interface IrevCompareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resultId: string | null;
  pollingUnitName?: string;
  onReconciled?: () => void;
}

interface VoteInput {
  partyName: string;
  votes: string;
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  try {
    return format(new Date(value), "MMM d, yyyy h:mm a");
  } catch {
    return value;
  }
}

function VerdictBadge({ verdict }: { verdict?: IrevReconciliation["verdict"] }) {
  if (verdict === "Match") {
    return (
      <Badge className="bg-green-100 text-green-800 hover:bg-green-100">
        <CheckCircle2 className="h-3 w-3 mr-1" /> Match
      </Badge>
    );
  }
  if (verdict === "Mismatch") {
    return (
      <Badge className="bg-red-100 text-red-800 hover:bg-red-100">
        <XCircle className="h-3 w-3 mr-1" /> Mismatch
      </Badge>
    );
  }
  if (verdict === "Needs review") {
    return (
      <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-100">
        <Clock className="h-3 w-3 mr-1" /> Needs review
      </Badge>
    );
  }
  return <Badge variant="outline">Not checked</Badge>;
}

export function IrevCompareDialog({
  open,
  onOpenChange,
  resultId,
  pollingUnitName,
  onReconciled,
}: IrevCompareDialogProps) {
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [irevImageUrl, setIrevImageUrl] = useState("");
  const [irevImageBase64, setIrevImageBase64] = useState("");
  const [irevFileName, setIrevFileName] = useState("");
  const [voteInputs, setVoteInputs] = useState<VoteInput[]>([]);
  const [notes, setNotes] = useState("");
  const [history, setHistory] = useState<IrevReconciliation[]>([]);

  useEffect(() => {
    if (!open || !resultId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setResult(null);
    setIrevImageUrl("");
    setIrevImageBase64("");
    setIrevFileName("");
    setNotes("");
    setVoteInputs([]);
    setHistory([]);

    resultsApi
      .getResultById(resultId)
      .then((response) => {
        if (cancelled) return;
        setResult(response.result);
        setVoteInputs(
          (response.result?.votes || []).map((vote) => ({
            partyName: vote.partyName,
            votes: "",
          }))
        );
        setHistory(response.result?.reconciliations || []);
      })
      .catch((cause) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "Failed to load result");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, resultId]);

  const handleFile = (file?: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError("IReV image must be 10MB or smaller");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setIrevImageBase64(String(reader.result || ""));
      setIrevFileName(file.name);
      setError(null);
    };
    reader.onerror = () => setError("Could not read the selected image");
    reader.readAsDataURL(file);
  };

  const handleCompare = async () => {
    if (!resultId) return;

    const parsedVotes = voteInputs
      .filter((input) => input.votes.trim() !== "")
      .map((input) => ({
        partyName: input.partyName,
        votes: Number(input.votes),
      }));

    if (parsedVotes.some((vote) => !Number.isFinite(vote.votes) || vote.votes < 0)) {
      setError("IReV vote figures must be non-negative numbers");
      return;
    }

    if (!irevImageUrl.trim() && !irevImageBase64 && parsedVotes.length === 0) {
      setError("Provide an IReV image URL, an uploaded image, or IReV vote figures");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await resultsApi.reconcileWithIrev(resultId, {
        irevImageUrl: irevImageUrl.trim() || undefined,
        irevImageBase64: irevImageBase64 || undefined,
        irevVotes: parsedVotes.length > 0 ? parsedVotes : undefined,
        notes: notes.trim() || undefined,
      });
      setHistory(response.result?.reconciliations || [
        response.reconciliation,
        ...history,
      ]);
      onReconciled?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save comparison");
    } finally {
      setSaving(false);
    }
  };

  const latest = history[0];
  const ourVotes = result?.votes || [];
  const totalVotes = ourVotes.reduce((sum, vote) => sum + (vote.votes || 0), 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[92vh] flex flex-col">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Verify against IReV
          </DialogTitle>
          <DialogDescription>
            {pollingUnitName || result?.pollingUnitName || "Polling unit"} · Compare the
            Elect-MS record with the published EC8A sheet.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-4 -mr-4">
          {loading ? (
            <div className="py-12 text-center text-muted-foreground">
              Loading result...
            </div>
          ) : !result ? (
            <div className="py-12 text-center text-muted-foreground">
              {error || "Result unavailable"}
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Elect-MS record</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="mx-auto flex h-80 w-full items-center justify-center overflow-hidden rounded-lg border bg-muted">
                      {result.resultFileUrl ? (
                        <img
                          src={result.resultFileUrl}
                          alt="Elect-MS result sheet"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <FileText className="h-12 w-12 text-muted-foreground" />
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-muted-foreground">Status</p>
                        <Badge variant="outline">{result.status}</Badge>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Submitted</p>
                        <p>{formatDate(result.submittedAt)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Image captured</p>
                        <p>{formatDate(result.imageCapturedAt)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Capture location</p>
                        <p className="font-mono text-xs">
                          {result.captureLatitude != null &&
                          result.captureLongitude != null
                            ? `${result.captureLatitude.toFixed(5)}, ${result.captureLongitude.toFixed(5)}`
                            : "No fix"}
                          {result.captureAccuracy != null
                            ? ` ±${Math.round(result.captureAccuracy)}m`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg border bg-muted/40 p-3 text-xs">
                      <p className="text-muted-foreground">Image SHA-256</p>
                      <p className="break-all font-mono">
                        {result.imageSha256 || "Not recorded at upload"}
                      </p>
                      {result.needsLocationReview && (
                        <p className="mt-2 flex items-center gap-1 text-yellow-700">
                          <AlertTriangle className="h-3 w-3" />
                          Capture location needs review
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-medium">Elect-MS tally</p>
                      <div className="divide-y rounded-lg border">
                        {ourVotes.map((vote) => (
                          <div
                            key={vote.partyId || vote.partyName}
                            className="flex items-center justify-between px-3 py-2 text-sm"
                          >
                            <span>{vote.partyName}</span>
                            <span className="font-mono font-medium">
                              {(vote.votes || 0).toLocaleString()}
                            </span>
                          </div>
                        ))}
                        <div className="flex items-center justify-between bg-muted/40 px-3 py-2 text-sm font-medium">
                          <span>Total</span>
                          <span className="font-mono">{totalVotes.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">INEC IReV EC8A</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="irev-url">IReV result image URL</Label>
                      <div className="flex gap-2">
                        <Input
                          id="irev-url"
                          placeholder="https://.../ec8a.jpg"
                          value={irevImageUrl}
                          onChange={(event) => setIrevImageUrl(event.target.value)}
                        />
                        {irevImageUrl && (
                          <Button variant="outline" size="icon" asChild>
                            <a
                              href={irevImageUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="Open IReV image"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="irev-file">Or upload the downloaded sheet</Label>
                      <div className="flex items-center gap-3">
                        <Input
                          id="irev-file"
                          type="file"
                          accept="image/*"
                          className="max-w-xs"
                          onChange={(event) => handleFile(event.target.files?.[0])}
                        />
                        {irevFileName && (
                          <span className="truncate text-xs text-muted-foreground">
                            {irevFileName}
                          </span>
                        )}
                      </div>
                      {irevImageBase64 && (
                        <div className="mx-auto flex h-48 w-full items-center justify-center overflow-hidden rounded-lg border bg-muted">
                          <img
                            src={irevImageBase64}
                            alt="IReV result sheet preview"
                            className="h-full w-full object-contain"
                          />
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label>Figures read from the IReV sheet</Label>
                      <div className="divide-y rounded-lg border">
                        {voteInputs.length === 0 ? (
                          <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                            No party tallies on the Elect-MS record.
                          </p>
                        ) : (
                          voteInputs.map((input, index) => (
                            <div
                              key={`${input.partyName}-${index}`}
                              className="flex items-center justify-between gap-3 px-3 py-2"
                            >
                              <span className="text-sm">{input.partyName}</span>
                              <Input
                                aria-label={`${input.partyName} votes on IReV`}
                                type="number"
                                min="0"
                                placeholder="—"
                                className="h-8 w-28 text-right font-mono"
                                value={input.votes}
                                onChange={(event) =>
                                  setVoteInputs((current) =>
                                    current.map((entry, i) =>
                                      i === index
                                        ? { ...entry, votes: event.target.value }
                                        : entry
                                    )
                                  )
                                }
                              />
                            </div>
                          ))
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Leave blank where the sheet is unreadable; the check will be marked
                        for review.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="irev-notes">Notes</Label>
                      <Textarea
                        id="irev-notes"
                        rows={3}
                        placeholder="What did you notice on the IReV sheet?"
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-xs text-yellow-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <p>
                  A match confirms the published figures agree. It does not prove where or
                  when the IReV sheet was captured — use the Elect-MS capture evidence for
                  that.
                </p>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  {error}
                </div>
              )}

              {latest && (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="text-base">Latest comparison</CardTitle>
                    <VerdictBadge verdict={latest.verdict} />
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Compared {formatDate(latest.comparedAt)}
                      {latest.irevImageSha256
                        ? ` · IReV image SHA-256 ${latest.irevImageSha256.slice(0, 16)}…`
                        : ""}
                    </p>
                    {latest.differences.length > 0 ? (
                      <div className="divide-y rounded-lg border">
                        {latest.differences.map((difference, index) => (
                          <div
                            key={`${difference.party}-${index}`}
                            className="grid grid-cols-[1fr_auto_auto] items-center gap-4 px-3 py-2 text-sm"
                          >
                            <span className="font-medium">{difference.party}</span>
                            <span className="font-mono text-xs text-muted-foreground">
                              Elect-MS {difference.electMsVotes ?? "—"}
                            </span>
                            <span className="font-mono text-xs">
                              IReV {difference.irevVotes ?? "—"}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-green-700">
                        {latest.verdict === "Match"
                          ? "Every party tally agrees with the figures entered from IReV."
                          : "No figures were entered; inspect the two sheets side by side."}
                      </p>
                    )}
                    {latest.notes && (
                      <p className="whitespace-pre-wrap text-sm">{latest.notes}</p>
                    )}
                  </CardContent>
                </Card>
              )}

              {history.length > 1 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Previous comparisons</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="divide-y rounded-lg border">
                      {history.slice(1).map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between px-3 py-2 text-sm"
                        >
                          <span className="text-muted-foreground">
                            {formatDate(item.comparedAt)}
                          </span>
                          <VerdictBadge verdict={item.verdict} />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </ScrollArea>

        <DialogFooter className="gap-2 flex-shrink-0 pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={handleCompare} disabled={saving || loading || !result}>
            <Upload className="h-4 w-4 mr-1" />
            {saving ? "Saving..." : "Compare & save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
