"use client";

import React, { useEffect, useMemo, useState } from "react";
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
import { IrevImageViewer } from "@/components/admin/shared/IrevImageViewer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { format } from "date-fns";
import { IrevLookupResponse, IrevReconciliation, Result, resultsApi } from "@/lib/api/results";
import { API_BASE_URL } from "@/lib/config";
import { getTenantSlug } from "@/lib/tenant";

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

type PreviewVerdict = "Match" | "Mismatch" | "Needs review" | "Incomplete";
type IrevSourceMode = "all" | "nigeria2" | "inec" | "manual";

const SOURCE_LABELS: Record<string, string> = {
  nigeria2: "Nigeria2",
  inec: "INEC Portal",
  manual: "Manual IReV URL",
};

const ALLOWED_IREV_HOSTS = new Set([
  "irev-results.lon1.digitaloceanspaces.com",
  "inc-s3-cache.incportals.com",
  "iiirev.incportals.com",
  "inec-prod-cache.s3.eu-west-2.amazonaws.com",
  "inecelectionresults.ng",
  "nigeria2.com",
]);

const ALLOWED_IREV_HOST_SUFFIXES = ["digitaloceanspaces.com", "inecelectionresults.ng", "nigeria2.com"];

function isAllowedManualIrevUrl(value: string) {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    return ALLOWED_IREV_HOSTS.has(host) || ALLOWED_IREV_HOST_SUFFIXES.some((suffix) => host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

function sourceLabel(source?: string | null) {
  return (source && SOURCE_LABELS[source]) || "IReV";
}

function normalizeOffice(value: string) {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  try {
    return format(new Date(value), "MMM d, yyyy h:mm a");
  } catch {
    return value;
  }
}

function VerdictBadge({ verdict }: { verdict?: IrevReconciliation["verdict"] | PreviewVerdict }) {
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
  if (verdict === "Incomplete") {
    return <Badge variant="outline">Enter IReV figures</Badge>;
  }
  return <Badge variant="outline">Not checked</Badge>;
}

function normalizeNumber(value: string) {
  if (value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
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
  const [lookupLoading, setLookupLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookupInfo, setLookupInfo] = useState<string | null>(null);
  const [irevMeta, setIrevMeta] = useState<IrevLookupResponse | null>(null);
  const [irevImageUrl, setIrevImageUrl] = useState("");
  const [irevImageBase64, setIrevImageBase64] = useState("");
  const [irevFileName, setIrevFileName] = useState("");
  const [voteInputs, setVoteInputs] = useState<VoteInput[]>([]);
  const [notes, setNotes] = useState("");
  const [history, setHistory] = useState<IrevReconciliation[]>([]);
  const [previewError, setPreviewError] = useState(false);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [selectedSheetKey, setSelectedSheetKey] = useState("");
  const [sheetChoiceRequired, setSheetChoiceRequired] = useState(false);
  const [sourceMode, setSourceMode] = useState<IrevSourceMode>("all");
  const [manualOffice, setManualOffice] = useState("");
  const [manualYear, setManualYear] = useState("");

  useEffect(() => {
    if (!open || !resultId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setLookupInfo(null);
    setIrevMeta(null);
    setResult(null);
    setIrevImageUrl("");
    setIrevImageBase64("");
    setIrevFileName("");
    setNotes("");
    setVoteInputs([]);
    setHistory([]);
    setPreviewError(false);
    setPreviewObjectUrl(null);
    setPreviewLoading(false);
    setSelectedSheetKey("");
    setSheetChoiceRequired(false);
    setSourceMode("all");
    setManualOffice("");
    setManualYear("");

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

  const clearImage = () => {
    setIrevImageBase64("");
    setIrevFileName("");
    setPreviewError(false);
  };

  const getSheetKey = (source?: string | null, office?: string | null, year?: string | null) =>
    `${String(source || 'nigeria2').trim().toLowerCase()}|${String(office || '').trim().toLowerCase()}|${String(year || '').trim()}`;

  const describeElection = (office?: string | null, year?: string | null, source?: string | null) => {
    const label = String(office || 'Unknown election').replace(/_/g, ' ');
    return `${label}${year ? ` (${year})` : ''} · ${sourceLabel(source)}`;
  };

  const applyIrevData = (data: IrevLookupResponse, hint?: string) => {
    const sheetUrl = data.sheetUrl || data.sheets?.find((sheet) => sheet.sheetUrl)?.sheetUrl || '';
    if (sheetUrl) {
      setIrevImageUrl(sheetUrl);
      setIrevImageBase64('');
      setIrevFileName('');
    }
    setIrevMeta(data);
    if (Array.isArray(data.irevVotes) && data.irevVotes.length > 0) {
      const byName = new Map(
        data.irevVotes.map((vote) => [String(vote.partyName || '').trim().toUpperCase(), vote.votes])
      );
      setVoteInputs((current) =>
        current.map((entry) => {
          const match = byName.get(entry.partyName.trim().toUpperCase());
          return match === undefined ? entry : { ...entry, votes: String(match) };
        })
      );
    }
    const parts = [describeElection(data.office, data.year, data.source), data.puCode ? `PU ${data.puCode}` : null].filter(Boolean);
    const filled = Array.isArray(data.irevVotes) ? data.irevVotes.length : 0;
    setLookupInfo(
      `Loaded IReV ${parts.join(' ')}${filled ? ` · ${filled} party figures filled` : ' · no machine-readable figures found, review the sheet image'}.${hint ? ` ${hint}` : ''}`
    );
  };

  const handleFetchFromIrev = async () => {
    if (!resultId) return;
    if (sourceMode === 'manual' && !isAllowedManualIrevUrl(irevImageUrl)) {
      setError('Enter an https result-sheet URL on an approved INEC IReV storage host.');
      return;
    }
    setLookupLoading(true);
    setError(null);
    setLookupInfo(null);
    try {
      const data = sourceMode === 'manual'
        ? await resultsApi.lookupIrev(
            resultId,
            normalizeOffice(manualOffice) || undefined,
            manualYear.trim() || undefined,
            'manual',
            irevImageUrl.trim()
          )
        : await resultsApi.lookupIrev(
            resultId,
            undefined,
            undefined,
            sourceMode === 'all' ? undefined : sourceMode
          );
      const sheets = data.sheets || [];
      const needsChoice = sheets.length > 1;
      applyIrevData(data, needsChoice ? 'Select the exact election sheet below before saving.' : undefined);
      setSelectedSheetKey(needsChoice ? '' : getSheetKey(data.source, data.office, data.year));
      setSheetChoiceRequired(needsChoice);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to fetch from IReV';
      setError(message === 'Request failed' ? 'Failed to fetch from IReV' : message);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSheetChange = async (value: string) => {
    if (!resultId) return;
    const [source, office, year] = value.split('|');
    const matchedSheet = (irevMeta?.sheets || []).find(
      (sheet) => getSheetKey(sheet.source, sheet.electionType, sheet.year) === value
    );
    const manualSheetUrl = matchedSheet?.manual
      ? matchedSheet.sheetUrl || matchedSheet.originalSheetUrl || undefined
      : undefined;
    setLookupLoading(true);
    setError(null);
    setLookupInfo(null);
    setSheetChoiceRequired(true);
    try {
      const data = await resultsApi.lookupIrev(resultId, office, year || undefined, source, manualSheetUrl);
      applyIrevData(data);
      setSelectedSheetKey(getSheetKey(data.source, data.office, data.year));
      setSheetChoiceRequired(false);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to fetch the selected IReV sheet';
      setError(message === 'Request failed' ? 'Failed to fetch the selected IReV sheet' : message);
    } finally {
      setLookupLoading(false);
    }
  };

  const comparisonRows = useMemo(() => {
    return (result?.votes || []).map((vote, index) => {
      const entered = voteInputs[index]?.votes ?? "";
      const irevVotes = normalizeNumber(entered);
      const electMsVotes = Number(vote.votes || 0);
      const diff = irevVotes == null ? null : irevVotes - electMsVotes;
      return {
        partyName: vote.partyName,
        electMsVotes,
        entered,
        irevVotes,
        diff,
      };
    });
  }, [result?.votes, voteInputs]);

  const preview = useMemo(() => {
    const enteredRows = comparisonRows.filter((row) => row.irevVotes != null);
    if (enteredRows.length === 0) {
      return { verdict: "Incomplete" as PreviewVerdict, mismatches: [] as typeof comparisonRows };
    }
    const mismatches = comparisonRows.filter((row) => row.diff != null && row.diff !== 0);
    const hasBlank = comparisonRows.some((row) => row.irevVotes == null);
    if (mismatches.length > 0) return { verdict: "Mismatch" as PreviewVerdict, mismatches };
    if (hasBlank) return { verdict: "Needs review" as PreviewVerdict, mismatches };
    return { verdict: "Match" as PreviewVerdict, mismatches };
  }, [comparisonRows]);

  const handleCompare = async () => {
    if (!resultId) return;
    if (sheetChoiceRequired) {
      setError('Select the exact IReV election sheet before saving');
      return;
    }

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
        source: irevMeta?.source || undefined,
        electionName: irevMeta?.electionName || undefined,
        office: irevMeta?.office || undefined,
        year: irevMeta?.year || undefined,
        puCode: irevMeta?.puCode || undefined,
      });
      const nextHistory = response.result?.reconciliations || [
        response.reconciliation,
        ...history,
      ];
      setHistory(nextHistory);
      if (response.result) setResult(response.result);
      onReconciled?.();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not save comparison";
      setError(message === "Request failed" ? "Could not save comparison (server unavailable)" : message);
    } finally {
      setSaving(false);
    }
  };

  const latest = history[0];
  const ourVotes = result?.votes || [];
  const totalElectMs = ourVotes.reduce((sum, vote) => sum + (Number(vote.votes) || 0), 0);
  const totalIrev = comparisonRows.reduce((sum, row) => sum + (row.irevVotes || 0), 0);
  const hasIrevTotal = comparisonRows.some((row) => row.irevVotes != null);
  const rawIrevUrl = irevImageUrl.trim();
  const isRemoteIrevUrl = !irevImageBase64 && /^https?:\/\//i.test(rawIrevUrl);
  const irevIsPdf = !irevImageBase64 && /\.pdf($|\?)/i.test(rawIrevUrl);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    const controller = new AbortController();

    setPreviewError(false);
    setPreviewObjectUrl(null);

    if (!isRemoteIrevUrl) {
      setPreviewLoading(false);
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    setPreviewLoading(true);
    (async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        const res = await fetch(`${API_BASE_URL}/admin/irev/sheet?url=${encodeURIComponent(rawIrevUrl)}`, {
          signal: controller.signal,
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(getTenantSlug() ? { 'X-Tenant-Slug': getTenantSlug() as string } : {}),
          },
        });
        if (!res.ok) {
          throw new Error(`Preview fetch failed (${res.status})`);
        }
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewObjectUrl(objectUrl);
      } catch (e) {
        if (!cancelled && !controller.signal.aborted) {
          setPreviewError(true);
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [rawIrevUrl, irevImageBase64, isRemoteIrevUrl]);

  const irevPreviewUrl = irevImageBase64 || previewObjectUrl || "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-[96vw] xl:max-w-[90vw] 2xl:max-w-[1680px] max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden p-4 sm:p-6">
        <DialogHeader className="flex-shrink-0 pr-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <DialogTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5" />
                Verify against IReV
              </DialogTitle>
              <DialogDescription className="mt-1">
                {pollingUnitName || result?.pollingUnitName || "Polling unit"} · Compare Elect-MS figures with the published EC8A.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <VerdictBadge verdict={latest?.verdict} />
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto pr-1">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-sm">Loading result...</p>
            </div>
          ) : !result ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              {error || "Result unavailable"}
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Result status</p>
                  <div className="mt-1"><Badge variant="outline">{result.status}</Badge></div>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Submitted</p>
                  <p className="mt-1 text-sm font-medium">{formatDate(result.submittedAt)}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Image captured</p>
                  <p className="mt-1 text-sm font-medium">{formatDate(result.imageCapturedAt)}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Capture location</p>
                  <p className="mt-1 text-sm font-medium font-mono text-xs">
                    {result.captureLatitude != null && result.captureLongitude != null
                      ? `${result.captureLatitude.toFixed(5)}, ${result.captureLongitude.toFixed(5)}${result.captureAccuracy != null ? ` ±${Math.round(result.captureAccuracy)}m` : ""}`
                      : "No fix"}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 xl:grid-cols-2">
                <Card className="overflow-hidden">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <FileText className="h-4 w-4" /> Elect-MS sheet
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex h-72 sm:h-80 xl:h-96 items-center justify-center overflow-hidden rounded-lg border bg-muted">
                      {result.resultFileUrl ? (
                        <IrevImageViewer
                          src={result.resultFileUrl}
                          alt="Elect-MS result sheet"
                          originalUrl={result.resultFileUrl}
                        />
                      ) : (
                        <div className="text-center text-muted-foreground">
                          <ImageIcon className="mx-auto h-10 w-10 mb-2 opacity-50" />
                          <p className="text-sm">No image</p>
                        </div>
                      )}
                    </div>
                    <div className="rounded-md border bg-muted/30 p-2 text-xs">
                      <p className="text-muted-foreground">Image SHA-256</p>
                      <p className="mt-1 break-all font-mono">{result.imageSha256 || "Not recorded at upload"}</p>
                    </div>
                    {result.needsLocationReview && (
                      <p className="flex items-center gap-2 text-xs text-yellow-700">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Capture location needs review
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card className="overflow-hidden">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <CardTitle className="text-base flex items-center gap-2">
                          <Link2 className="h-4 w-4" /> IReV sheet
                          {irevMeta?.manual && (
                            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">Manual · unverified</Badge>
                          )}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground mt-1">Nigeria2, INEC Portal, or a manually supplied official result-sheet URL.</p>
                      </div>
                      <Button type="button" variant="secondary" size="sm" onClick={handleFetchFromIrev} disabled={lookupLoading || loading || !result}>
                        {lookupLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ImageIcon className="h-4 w-4 mr-2" />}
                        {lookupLoading ? 'Loading...' : sourceMode === 'manual' ? 'Load manual sheet' : 'Fetch from IReV'}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="irev-source">IReV source</Label>
                      <Select value={sourceMode} onValueChange={(value) => {
                        setSourceMode(value as IrevSourceMode);
                        setIrevMeta(null);
                        setSelectedSheetKey("");
                        setSheetChoiceRequired(false);
                        setLookupInfo(null);
                        setError(null);
                      }} disabled={lookupLoading}>
                        <SelectTrigger id="irev-source" className="w-full">
                          <SelectValue placeholder="Select a source" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All available sources</SelectItem>
                          <SelectItem value="nigeria2">Nigeria2</SelectItem>
                          <SelectItem value="inec">INEC Portal</SelectItem>
                          <SelectItem value="manual">Manual IReV URL</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {sourceMode === 'manual' && (
                      <div className="space-y-3 rounded-lg border border-dashed border-amber-300 bg-amber-50/40 p-3">
                        <div className="space-y-1">
                          <Label htmlFor="manual-sheet-url">Official IReV sheet URL</Label>
                          <Input
                            id="manual-sheet-url"
                            placeholder="https://irev-results.../sheet.pdf"
                            value={irevImageUrl}
                            onChange={(event) => setIrevImageUrl(event.target.value)}
                          />
                          {irevImageUrl.trim() && !isAllowedManualIrevUrl(irevImageUrl) && (
                            <p className="text-xs text-red-700">Use an https URL on an approved INEC IReV storage host.</p>
                          )}
                          <p className="text-xs text-muted-foreground">The original URL is preserved and shown as manually supplied.</p>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label htmlFor="manual-office">Election office</Label>
                            <Select value={manualOffice || undefined} onValueChange={setManualOffice}>
                              <SelectTrigger id="manual-office" className="w-full">
                                <SelectValue placeholder="Not specified" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="presidential">Presidential</SelectItem>
                                <SelectItem value="governor">Governor</SelectItem>
                                <SelectItem value="senate">Senate</SelectItem>
                                <SelectItem value="house_of_reps">House of Representatives</SelectItem>
                                <SelectItem value="house_of_assembly">House of Assembly</SelectItem>
                                <SelectItem value="other">Other</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="manual-year">Election year</Label>
                            <Input
                              id="manual-year"
                              placeholder="e.g. 2023"
                              value={manualYear}
                              onChange={(event) => setManualYear(event.target.value)}
                            />
                          </div>
                        </div>
                        <p className="text-xs text-amber-900">A manually supplied sheet is not treated as an authenticated INEC document.</p>
                      </div>
                    )}

                    {irevMeta && (irevMeta.sheets?.length || 0) > 0 && (
                      <div className="space-y-1">
                        <Label htmlFor="irev-election-sheet">IReV election sheet</Label>
                        <Select
                          value={selectedSheetKey || undefined}
                          onValueChange={handleSheetChange}
                          disabled={lookupLoading}
                        >
                          <SelectTrigger id="irev-election-sheet" className="w-full">
                            <SelectValue placeholder="Select the exact election / year" />
                          </SelectTrigger>
                          <SelectContent>
                            {(irevMeta.sheets || []).map((sheet, index) => {
                              const key = getSheetKey(sheet.source, sheet.electionType, sheet.year);
                              const details = [
                                sheet.puCode ? `PU ${sheet.puCode}` : null,
                                sheet.electionName,
                                sheet.sheetStatus ? `Status: ${sheet.sheetStatus}` : null,
                              ].filter(Boolean).join(' · ');
                              return (
                                <SelectItem key={`${key}-${index}`} value={key}>
                                  {describeElection(sheet.electionType, sheet.year, sheet.source)}
                                  {sheet.manual ? ' · Manually supplied' : ''}
                                  {details ? ` — ${details}` : ''}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          {sheetChoiceRequired
                            ? 'More than one election is published for this polling unit. Choose the exact sheet before saving.'
                            : 'Switch elections to compare against a different published sheet.'}
                        </p>
                      </div>
                    )}
                    <div className="flex h-56 sm:h-72 xl:h-80 items-center justify-center overflow-hidden rounded-lg border bg-muted">
                      {previewLoading ? (
                        <div className="flex flex-col items-center gap-2 text-muted-foreground">
                          <Loader2 className="h-6 w-6 animate-spin" />
                          <p className="text-sm">Loading sheet preview...</p>
                        </div>
                      ) : irevPreviewUrl && !previewError ? (
                        irevIsPdf ? (
                          <iframe
                            src={irevPreviewUrl}
                            title="IReV result sheet"
                            className="h-full w-full bg-white"
                          />
                        ) : (
                          <IrevImageViewer
                            src={irevPreviewUrl}
                            alt="IReV result sheet preview"
                            originalUrl={rawIrevUrl}
                            onError={() => setPreviewError(true)}
                          />
                        )
                      ) : (
                        <div className="text-center text-muted-foreground px-4">
                          <ImageIcon className="mx-auto h-10 w-10 mb-2 opacity-50" />
                          <p className="text-sm">{rawIrevUrl ? "Preview unavailable for this file." : "Paste an IReV image URL or upload the sheet"}</p>
                          {rawIrevUrl && (
                            <a href={rawIrevUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-primary underline">
                              Open sheet <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {irevMeta?.manual && (
                      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                        <p>This sheet was supplied manually. Previewing it does not verify that it is an authentic INEC result sheet.</p>
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="irev-url">Sheet URL {irevMeta?.manual ? '(manually supplied)' : '(original)'}</Label>
                        {rawIrevUrl && (
                          <a href={rawIrevUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline inline-flex items-center gap-1">
                            Open original <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      {sourceMode !== 'manual' ? (
                        <div className="flex gap-2">
                          <Input
                            id="irev-url"
                            placeholder="https://.../ec8a.jpg"
                            value={irevImageUrl}
                            onChange={(event) => setIrevImageUrl(event.target.value)}
                          />
                          {irevImageUrl.trim() && (
                            <Button variant="outline" size="icon" asChild>
                              <a href={irevImageUrl.trim()} target="_blank" rel="noreferrer" aria-label="Open IReV image">
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            </Button>
                          )}
                        </div>
                      ) : (
                        <p className="break-all rounded-md border bg-muted/30 p-2 font-mono text-xs text-muted-foreground">
                          {rawIrevUrl || 'No sheet URL supplied'}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="irev-file">Or upload image</Label>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <Input
                          id="irev-file"
                          type="file"
                          accept="image/*"
                          className="w-full sm:max-w-xs"
                          onChange={(event) => handleFile(event.target.files?.[0])}
                        />
                        {irevFileName && (
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="truncate text-xs text-muted-foreground">{irevFileName}</span>
                            <Button type="button" variant="ghost" size="icon" onClick={clearImage} aria-label="Remove uploaded image">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base">Vote comparison</CardTitle>
                      <p className="text-xs text-muted-foreground mt-1">Enter figures from the IReV sheet. Differences are calculated before saving.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Preview:</span>
                      <VerdictBadge verdict={preview.verdict} />
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="rounded-lg border overflow-hidden">
                    <div className="overflow-x-auto">
                      <div className="min-w-[560px]">
                        <div className="grid grid-cols-[minmax(0,1fr)_100px_140px_100px] gap-3 bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground">
                          <span>Party</span>
                          <span className="text-right">Elect-MS</span>
                          <span className="text-right">IReV figure</span>
                          <span className="text-right">Difference</span>
                        </div>
                        <div className="divide-y">
                          {comparisonRows.length === 0 ? (
                            <p className="px-3 py-6 text-center text-sm text-muted-foreground">No party tallies on this result.</p>
                          ) : (
                            comparisonRows.map((row, index) => (
                              <div key={`${row.partyName}-${index}`} className="grid grid-cols-[minmax(0,1fr)_100px_140px_100px] items-center gap-3 px-3 py-2">
                                <span className="text-sm font-medium truncate">{row.partyName}</span>
                                <span className="text-right font-mono text-sm">{row.electMsVotes.toLocaleString()}</span>
                                <div className="flex justify-end">
                                  <Input
                                    aria-label={`${row.partyName} votes on IReV`}
                                    type="number"
                                    min="0"
                                    inputMode="numeric"
                                    placeholder="—"
                                    className="h-8 w-full max-w-[120px] text-right font-mono"
                                    value={row.entered}
                                    onChange={(event) =>
                                      setVoteInputs((current) =>
                                        current.map((entry, i) =>
                                          i === index ? { ...entry, votes: event.target.value } : entry
                                        )
                                      )
                                    }
                                  />
                                </div>
                                <div className="text-right font-mono text-sm">
                                  {row.diff == null ? (
                                    <span className="text-muted-foreground">—</span>
                                  ) : row.diff === 0 ? (
                                    <span className="text-green-700">0</span>
                                  ) : (
                                    <span className="text-red-700">{row.diff > 0 ? `+${row.diff}` : row.diff}</span>
                                  )}
                                </div>
                              </div>
                            ))
                          )}
                          <div className="grid grid-cols-[minmax(0,1fr)_100px_140px_100px] items-center gap-3 bg-muted/30 px-3 py-2 text-sm font-semibold">
                            <span>Total</span>
                            <span className="text-right font-mono">{totalElectMs.toLocaleString()}</span>
                            <span className="text-right font-mono">{hasIrevTotal ? totalIrev.toLocaleString() : "—"}</span>
                            <span className="text-right font-mono">
                              {hasIrevTotal ? (
                                totalIrev - totalElectMs === 0 ? (
                                  <span className="text-green-700">0</span>
                                ) : (
                                  <span className="text-red-700">{totalIrev - totalElectMs > 0 ? `+${totalIrev - totalElectMs}` : totalIrev - totalElectMs}</span>
                                )
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="space-y-2">
                <Label htmlFor="irev-notes">Notes</Label>
                <Textarea
                  id="irev-notes"
                  rows={3}
                  placeholder="Anything notable about the IReV sheet or figures..."
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <p>A match confirms the entered figures agree with the sheet. It does not prove authenticity, or where and when the sheet was captured. Manually supplied sheets require independent human verification.</p>
              </div>

              {lookupInfo && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
                  {lookupInfo}
                </div>
              )}
              {irevMeta && (
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <CardTitle className="text-base">Result sheet metadata</CardTitle>
                        <p className="text-xs text-muted-foreground mt-1">
                          Source-attributed metadata from the selected sheet. Missing values are shown explicitly; upload time is not the same as retrieval time.
                        </p>
                      </div>
                      {irevMeta.metadata?.verification?.metadataCompleteness && (
                        <Badge variant="outline">
                          {irevMeta.metadata.verification.metadataCompleteness.label} ({irevMeta.metadata.verification.metadataCompleteness.score}/{irevMeta.metadata.verification.metadataCompleteness.total})
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {(() => {
                      const fields = irevMeta.metadata?.fields || [];
                      const byGroup = (group: string) => fields.filter((f) => f.group === group);
                      const renderValue = (field: any) => {
                        if (field?.value === true) return 'Yes';
                        if (field?.value === false) return 'No';
                        if (field?.key === 'documentSize' && typeof field?.value === 'number') return `${field.value.toLocaleString()} bytes`;
                        if (field?.key === 'uploadedAt' || field?.key === 'lastModifiedAt' || field?.key === 'retrievedAt') {
                          return field?.value ? formatDate(String(field.value)) : field?.availability || 'Not published';
                        }
                        if (field?.key === 'documentHash' && typeof field?.value === 'string') return field.value;
                        return field?.value != null && field?.value !== '' ? String(field.value) : (field?.availability || 'Not published');
                      };
                      const renderField = (field: any) => (
                        <div key={field.key} className="rounded-md border bg-muted/20 p-2">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-muted-foreground">{field.label}</p>
                            <Badge variant="outline" className="text-[10px] shrink-0">{field.availability || (field.value != null ? 'Available' : 'Not published')}</Badge>
                          </div>
                          <p className={`mt-1 text-sm ${field.key === 'documentHash' ? 'font-mono break-all text-xs' : 'font-medium text-foreground'} ${field.value == null ? 'text-muted-foreground font-normal' : ''}`}>
                            {renderValue(field)}
                          </p>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Source: {field.source || 'unknown'}{field.sourceField ? ` · ${field.sourceField}` : ''}{field.derived ? ' · derived' : ' · direct'}
                          </p>
                          {field.reason && field.value == null && <p className="mt-1 text-[11px] text-muted-foreground">{field.reason}</p>}
                        </div>
                      );
                      const sections = [
                        { key: 'election', title: 'A. Election Information', items: byGroup('election') },
                        { key: 'upload', title: 'B. Upload Information', items: byGroup('upload') },
                        { key: 'document', title: 'C. Document Information', items: byGroup('document') },
                        { key: 'location', title: 'D. Location Information', items: byGroup('location') },
                        { key: 'verification', title: 'E. Verification Information', items: byGroup('verification') },
                      ].filter((s) => s.items.length > 0);

                      if (sections.length === 0) {
                        return (
                          <div className="grid gap-1 sm:grid-cols-2 text-xs">
                            <p><span className="text-muted-foreground">PU code:</span> {irevMeta.puCode || 'N/A'}</p>
                            <p><span className="text-muted-foreground">Source:</span> {sourceLabel(irevMeta.source)}</p>
                            <p><span className="text-muted-foreground">Election:</span> {irevMeta.electionName || 'N/A'}</p>
                            <p><span className="text-muted-foreground">Verification:</span> {irevMeta.manual ? 'Manually supplied · not independently verified' : 'Automatically retrieved'}</p>
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-4">
                          {sections.map((section) => (
                            <div key={section.key}>
                              <p className="text-xs font-semibold text-foreground mb-2">{section.title}</p>
                              <div className="grid gap-2 sm:grid-cols-2">{section.items.map(renderField)}</div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {irevMeta.analysis?.validity_notes && (
                      <p className="text-xs text-amber-700"><span className="font-medium">Validity note:</span> {String(irevMeta.analysis.validity_notes)}</p>
                    )}
                    {irevMeta.diagnostics && irevMeta.diagnostics.length > 0 && (
                      <div className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                        <p className="font-medium mb-1">Lookup diagnostics</p>
                        {irevMeta.diagnostics.map((d, i) => (
                          <p key={`${d.source}-${i}`}>{d.source}: {d.message}</p>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  {error}
                </div>
              )}

              {latest && (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                    <CardTitle className="text-base">Latest saved comparison</CardTitle>
                    <VerdictBadge verdict={latest.verdict} />
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Compared {formatDate(latest.comparedAt)}
                      {latest.irevImageSha256 ? ` · IReV SHA-256 ${latest.irevImageSha256.slice(0, 16)}…` : ""}
                    </p>
                    {latest.differences.length > 0 ? (
                      <div className="rounded-lg border overflow-hidden">
                        <div className="grid grid-cols-[minmax(0,1fr)_120px_120px] gap-3 bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground">
                          <span>Party</span>
                          <span className="text-right">Elect-MS</span>
                          <span className="text-right">IReV</span>
                        </div>
                        <div className="divide-y">
                          {latest.differences.map((difference, index) => (
                            <div key={`${difference.party}-${index}`} className="grid grid-cols-[minmax(0,1fr)_120px_120px] gap-3 px-3 py-2 text-sm">
                              <span className="font-medium">{difference.party}</span>
                              <span className="text-right font-mono">{difference.electMsVotes ?? "—"}</span>
                              <span className="text-right font-mono text-red-700">{difference.irevVotes ?? "—"}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-green-700">
                        {latest.verdict === "Match"
                          ? "All entered party figures match."
                          : "No figure differences were saved for this comparison."}
                      </p>
                    )}
                    {latest.notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{latest.notes}</p>}
                  </CardContent>
                </Card>
              )}

              {history.length > 1 && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Previous comparisons</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="divide-y rounded-lg border">
                      {history.slice(1).map((item) => (
                        <div key={item.id} className="flex items-center justify-between px-3 py-2 text-sm">
                          <span className="text-muted-foreground">{formatDate(item.comparedAt)}</span>
                          <VerdictBadge verdict={item.verdict} />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 flex-shrink-0 pt-4 border-t bg-background">
          <div className="mr-auto text-xs text-muted-foreground hidden sm:block">
            {comparisonRows.some((r) => r.irevVotes != null) ? `${comparisonRows.filter((r) => r.irevVotes != null).length} of ${comparisonRows.length} party figures entered` : "Enter IReV figures to preview the result"}
          </div>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button onClick={handleCompare} disabled={saving || loading || !result || sheetChoiceRequired}>
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
            {saving ? "Saving..." : "Save comparison"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
