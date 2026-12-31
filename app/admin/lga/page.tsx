"use client";

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/use-toast';
import AdminHeader from '@/components/admin/AdminHeader';
import { MessagingWidget } from '@/components/admin/MessagingWidget';
import { NotificationsPanel } from '@/components/admin/NotificationsPanel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  RefreshCw,
  MapPin,
  Users,
  AlertTriangle,
  AlertCircle,
  MessageSquare,
  Wifi,
  WifiOff,
  Map as MapIcon,
  Building2,
} from 'lucide-react';

import { StatsCards } from '@/components/admin/ward/StatsCards';
import { ResultStatusCards } from '@/components/admin/ward/ResultStatusCards';
import { PendingResultsTab } from '@/components/admin/ward/PendingResultsTab';
import { PollingUnitsTab } from '@/components/admin/ward/PollingUnitsTab';
import { AgentsTab } from '@/components/admin/ward/AgentsTab';
import { LgaAgentsMap } from '@/components/admin/ward/LgaAgentsMap';
import { IncidentsTab } from '@/components/admin/ward/IncidentsTab';
import { PartiesQuickRef } from '@/components/admin/ward/PartiesQuickRef';

import {
  Party,
  PendingResult,
  WardStats,
  Incident,
} from '@/lib/types/ward-admin';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';
import { getSocket, onConnectionChange, onSocketMessage, sendSocketMessage } from '@/lib/socket-service';

const ALL_WARDS = 'my-wards';

const LIVE_SOCKET_EVENTS = new Set([
  'ward-data-update',
  'agent-status-update',
  'agent-presence-change',
  'new-result',
  'result-approved',
  'result-rejected',
  'result-verified',
  'result-deleted',
  'new-incident',
  'incident-updated',
  'incidents-update',
  'ward-incident-update',
  'new-message',
  'message-notification',
]);

function formatSignalTime(value: any): string {
  if (!value) return 'Just now';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function normalizeSocketIncident(raw: any): Incident {
  const src = raw?.incident && typeof raw.incident === 'object' ? raw.incident : raw || {};
  const pollingUnitName =
    src.pollingUnitName ||
    (typeof src.pollingUnit === 'string' ? src.pollingUnit : src.pollingUnit?.name) ||
    'Unknown';
  const reporterName =
    src.reporterName ||
    (typeof src.reporter === 'string' ? src.reporter : src.reporter?.name) ||
    'Unknown';
  return {
    id: String(src.id || src.incidentId || `inc-${Date.now()}`),
    type: src.type || 'Unknown',
    description: src.description || '',
    pollingUnitId: src.pollingUnitId || src.pollingUnit?.id,
    pollingUnitName,
    pollingUnit: pollingUnitName,
    reporterName,
    reporter: reporterName,
    severity: src.severity || 'info',
    status: src.status || 'Reported',
    time: src.time || formatSignalTime(src.createdAt || src.timestamp),
    polling_unit: src.polling_unit,
    reported_by: src.reported_by,
    reviewComment: src.reviewComment,
    images: src.images || [],
    wardId: raw?.wardId || src.wardId || src.pollingUnit?.wardId,
  } as unknown as Incident;
}

interface AssignedWard {
  id: string;
  name: string;
  code?: string;
}

interface LgaScope {
  lgaId: string | null;
  lgaName: string | null;
  allWards: boolean;
  assignedWardIds: string[];
  wards: AssignedWard[];
}

export default function LgaAdminDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [scope, setScope] = useState<LgaScope | null>(null);
  const [selectedWard, setSelectedWard] = useState<string>(ALL_WARDS);

  const [showMessagingModal, setShowMessagingModal] = useState(false);
  const [pendingResults, setPendingResults] = useState<PendingResult[]>([]);
  const [parties, setParties] = useState<Record<string, Party>>({});
  const [partiesList, setPartiesList] = useState<Party[]>([]);
  const [wardStats, setWardStats] = useState<WardStats>({
    totalPollingUnits: 0,
    activeAgents: 0,
    offlineAgents: 0,
    totalResults: 0,
    pendingResults: 0,
    approvedResults: 0,
    rejectedResults: 0,
    totalIncidents: 0,
    criticalIncidents: 0,
  });
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [signalPulse, setSignalPulse] = useState(false);
  const hasLoadedRef = useRef(false);
  const scopeWardIdsRef = useRef<string[]>([]);
  const wardStatsRef = useRef<WardStats>({
    totalPollingUnits: 0,
    activeAgents: 0,
    offlineAgents: 0,
    totalResults: 0,
    pendingResults: 0,
    approvedResults: 0,
    rejectedResults: 0,
    totalIncidents: 0,
    criticalIncidents: 0,
  });
  const pendingResultsRef = useRef<PendingResult[]>([]);
  const processedSignalsRef = useRef<Set<string>>(new Set());
  const signalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const wardQuery = selectedWard === ALL_WARDS ? '' : `?wardId=${encodeURIComponent(selectedWard)}`;

  const fetchAllData = useCallback(async (showRefreshToast = false, silent = false) => {
    if (!user) return;
    try {
      if (showRefreshToast) setRefreshing(true);
      else if (!silent && !hasLoadedRef.current) setLoading(true);

      const token = localStorage.getItem('authToken');
      if (!token) throw new Error('No authentication token found');

      const headers = withTenantHeaders({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      });

      const [scopeRes, statsRes, resultsRes, partiesRes, incidentsRes, unreadRes] =
        await Promise.all([
          fetch(`${API_BASE_URL}/admin/my-wards/scope`, { headers }),
          fetch(`${API_BASE_URL}/admin/my-wards/stats${wardQuery}`, { headers }),
          fetch(`${API_BASE_URL}/admin/my-wards/pending-results${wardQuery}`, { headers }),
          fetch(`${API_BASE_URL}/parties`, { headers }),
          fetch(`${API_BASE_URL}/admin/my-wards/incidents${wardQuery}`, { headers }),
          fetch(`${API_BASE_URL}/admin/messages/unread-count`, { headers }),
        ]);

      if (!scopeRes.ok) {
        throw new Error('Failed to load your assigned wards');
      }
      const scopeData = await scopeRes.json();
      const nextScope: LgaScope = {
        lgaId: scopeData.lgaId,
        lgaName: scopeData.lgaName,
        allWards: scopeData.allWards,
        assignedWardIds: scopeData.assignedWardIds || [],
        wards: scopeData.wards || [],
      };
      setScope(nextScope);
      scopeWardIdsRef.current = nextScope.assignedWardIds;
      if (selectedWard !== ALL_WARDS && !nextScope.wards.some((w) => w.id === selectedWard)) {
        setSelectedWard(ALL_WARDS);
      }

      if (statsRes.ok) {
        setWardStats(await statsRes.json());
      }
      if (resultsRes.ok) {
        const data = await resultsRes.json();
        setPendingResults(Array.isArray(data) ? data : data?.results || data?.data || []);
      }
      if (partiesRes.ok) {
        const data = await partiesRes.json();
        const map: Record<string, Party> = {};
        (data.parties || []).forEach((party: Party) => { map[party.id] = party; });
        setParties(map);
        setPartiesList(data.parties || []);
      }
      if (incidentsRes.ok) {
        const data = await incidentsRes.json();
        setIncidents(Array.isArray(data) ? data : data?.incidents || []);
      }
      if (unreadRes.ok) {
        const data = await unreadRes.json();
        setUnreadMessageCount(data.unreadCount || 0);
      }

      if (showRefreshToast) {
        toast({ title: 'Dashboard Updated', description: 'Latest data has been loaded successfully.' });
      }
    } catch (error: any) {
      console.error('Error fetching LGA dashboard data:', error);
      if (!silent) {
        toast({
          title: 'Error',
          description: error.message || 'Failed to load dashboard.',
          variant: 'destructive',
        });
      }
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, wardQuery, selectedWard, toast]);

  useEffect(() => {
    fetchAllData(false, hasLoadedRef.current);
  }, [user, wardQuery, selectedWard]);

  useEffect(() => {
    wardStatsRef.current = wardStats;
  }, [wardStats]);

  useEffect(() => {
    pendingResultsRef.current = pendingResults;
    setWardStats((prev) =>
      prev.pendingResults === pendingResults.length
        ? prev
        : { ...prev, pendingResults: pendingResults.length }
    );
  }, [pendingResults]);

  useEffect(() => {
    const criticalIncidents = incidents.filter(
      (incident) => incident.severity?.toLowerCase() === 'critical'
    ).length;
    setWardStats((prev) =>
      prev.totalIncidents === incidents.length && prev.criticalIncidents === criticalIncidents
        ? prev
        : { ...prev, totalIncidents: incidents.length, criticalIncidents }
    );
  }, [incidents]);

  const pulseSignal = useCallback(() => {
    setSignalPulse(true);
    if (signalTimerRef.current) clearTimeout(signalTimerRef.current);
    signalTimerRef.current = setTimeout(() => setSignalPulse(false), 1500);
  }, []);

  const applyStatsSignal = useCallback((patch: Partial<WardStats>) => {
    const current = wardStatsRef.current;
    const changed = (Object.keys(patch) as Array<keyof WardStats>).some(
      (key) => patch[key] !== undefined && current[key] !== patch[key]
    );
    if (!changed) return;
    const next = { ...current, ...patch };
    wardStatsRef.current = next;
    setWardStats(next);
    pulseSignal();
  }, [pulseSignal]);

  const markSignal = useCallback((key: string) => {
    if (processedSignalsRef.current.has(key)) return false;
    processedSignalsRef.current.add(key);
    if (processedSignalsRef.current.size > 1000) processedSignalsRef.current.clear();
    return true;
  }, []);

  const handleSocketSignal = useCallback((event: string, data: any) => {
    if (!LIVE_SOCKET_EVENTS.has(event) || !data) return;

    switch (event) {
      case 'ward-data-update': {
        const stats = data.stats;
        if (!stats) return;
        applyStatsSignal({
          activeAgents: stats.activeAgents ?? wardStatsRef.current.activeAgents,
          offlineAgents: stats.offlineAgents ?? wardStatsRef.current.offlineAgents,
        });
        break;
      }

      case 'agent-status-update': {
        if (typeof data.online !== 'number' || typeof data.total !== 'number') return;
        applyStatsSignal({
          activeAgents: data.online,
          offlineAgents: Math.max(0, data.total - data.online),
        });
        break;
      }

      case 'new-result': {
        const result = data.result || (data.id && data.votes ? data : null);
        if (!result?.id || !markSignal(`new-result:${result.id}`)) return;
        setPendingResults((prev) =>
          prev.some((item) => item.id === result.id) ? prev : [result, ...prev]
        );
        pulseSignal();
        break;
      }

      case 'result-approved':
      case 'result-rejected':
      case 'result-verified':
      case 'result-deleted': {
        const resultId = data.resultId || data.id;
        if (!resultId || !markSignal(`${event}:${resultId}`)) return;
        const wasPending = pendingResultsRef.current.some((item) => item.id === resultId);
        setPendingResults((prev) => prev.filter((item) => item.id !== resultId));
        const approved = event === 'result-approved' || event === 'result-verified';
        const rejected = event === 'result-rejected';
        if (wasPending && (approved || rejected)) {
          setWardStats((prev) => ({
            ...prev,
            approvedResults: prev.approvedResults + (approved ? 1 : 0),
            rejectedResults: prev.rejectedResults + (rejected ? 1 : 0),
          }));
        }
        pulseSignal();
        if (data.reviewerName && data.reviewerName !== user?.name) {
          toast({
            title: approved ? 'Result approved' : 'Result rejected',
            description: data.pollingUnitName ? `Polling unit: ${data.pollingUnitName}` : undefined,
            duration: 4000,
          });
        }
        break;
      }

      case 'new-incident':
      case 'ward-incident-update':
      case 'incident-updated': {
        const incoming = normalizeSocketIncident(data);
        if (selectedWard !== ALL_WARDS && incoming.wardId && incoming.wardId !== selectedWard) return;
        if (!markSignal(`${event}:${incoming.id}:${data.status || incoming.status || ''}`)) return;
        const status = data.status || incoming.status;
        setIncidents((prev) => {
          const existingIndex = prev.findIndex((item) => item.id === incoming.id);
          if (existingIndex >= 0) {
            return prev.map((item, index) =>
              index === existingIndex
                ? {
                    ...item,
                    severity: data.severity || item.severity,
                    status: status || item.status,
                    description: data.description || item.description,
                  }
                : item
            );
          }
          return [incoming, ...prev];
        });
        pulseSignal();
        if (event === 'new-incident') {
          toast({
            title: data.severity === 'critical' ? 'Critical incident reported' : 'New incident reported',
            description: data.message || `${incoming.type} at ${incoming.pollingUnitName}`,
            duration: 5000,
            variant: data.severity === 'critical' ? 'destructive' : 'default',
          });
        }
        break;
      }

      case 'incidents-update':
      case 'incidents-data': {
        const list = Array.isArray(data.incidents) ? data.incidents : null;
        if (!list) return;
        const normalized: Incident[] = list
          .map((raw: any) => normalizeSocketIncident(raw))
          .filter((item: Incident) => selectedWard === ALL_WARDS || !item.wardId || item.wardId === selectedWard);
        setIncidents(normalized);
        pulseSignal();
        break;
      }

      case 'new-message':
      case 'message-notification': {
        if (data.toId && data.toId !== user?.id) return;
        const key = `message:${data.id || `${data.fromId}:${data.timestamp}`}`;
        if (!markSignal(key)) return;
        setUnreadMessageCount((count) => count + 1);
        pulseSignal();
        toast({
          title: data.fromName ? `Message from ${data.fromName}` : 'New message',
          description: data.message,
          duration: 4000,
        });
        break;
      }

      default:
        break;
    }
  }, [selectedWard, toast, user?.id, user?.name, applyStatsSignal, markSignal, pulseSignal]);

  useEffect(() => {
    if (!user) return;

    const joinRooms = () => {
      const socket = getSocket();
      if (socket?.connected) {
        sendSocketMessage('join-lga-wards', {
          wardIds: user.assignedWardIds?.length ? user.assignedWardIds : scopeWardIdsRef.current,
        });
      }
    };

    const unsubConnection = onConnectionChange((connected) => {
      setIsConnected(connected);
      if (connected) joinRooms();
    });
    const unsubMessages = onSocketMessage(handleSocketSignal);

    joinRooms();
    setIsConnected(!!getSocket()?.connected);

    return () => {
      unsubConnection();
      unsubMessages();
    };
  }, [user, handleSocketSignal]);

  useEffect(() => {
    return () => {
      if (signalTimerRef.current) clearTimeout(signalTimerRef.current);
    };
  }, []);

  const handleResultAction = async (resultId: string, action: 'approve' | 'reject', comment: string): Promise<boolean> => {
    try {
      const token = localStorage.getItem('authToken');
      const response = await fetch(`${API_BASE_URL}/admin/results/${resultId}/${action}`, {
        method: 'POST',
        headers: withTenantHeaders({
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        }),
        body: JSON.stringify({ comment }),
      });
      if (!response.ok) throw new Error(`Failed to ${action} result`);

      markSignal(`${action === 'approve' ? 'result-approved' : 'result-rejected'}:${resultId}`);
      setPendingResults((prev) => prev.filter((item) => item.id !== resultId));
      setWardStats((prev) => ({
        ...prev,
        approvedResults: prev.approvedResults + (action === 'approve' ? 1 : 0),
        rejectedResults: prev.rejectedResults + (action === 'reject' ? 1 : 0),
      }));

      toast({
        title: action === 'approve' ? 'Result approved' : 'Result rejected',
        description: 'The result list has been updated.',
      });
      return true;
    } catch (error) {
      console.error(`Error ${action} result:`, error);
      toast({
        title: 'Error',
        description: `Failed to ${action} result`,
        variant: 'destructive',
      });
      return false;
    }
  };

  const getInitials = (name: string) =>
    (name || '').split(' ').map((n) => n[0]).join('').toUpperCase();

  const getSeverityColor = (severity: string) => {
    switch (severity?.toLowerCase()) {
      case 'critical': return 'bg-red-100 text-red-800';
      case 'high': return 'bg-orange-100 text-orange-800';
      case 'medium': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-blue-100 text-blue-800';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'investigating': return 'bg-blue-100 text-blue-800';
      case 'resolved': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return dateString;
    }
  };

  const selectedWardName = selectedWard === ALL_WARDS
    ? (scope?.allWards ? 'All Wards in LGA' : 'All Assigned Wards')
    : scope?.wards.find((w) => w.id === selectedWard)?.name || 'Ward';
  const title = scope?.lgaName ? `${scope.lgaName} LGA Admin Dashboard` : 'LGA Admin Dashboard';

  if (loading) {
    return (
      <div className="flex flex-col min-h-screen">
        <AdminHeader title={title} subtitle="Loading dashboard..." hideNotifications={true} />
        <div className="flex-1 p-4 md:p-6 space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i}>
                <CardContent className="pt-6">
                  <div className="h-16 animate-pulse bg-gray-200 rounded" />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen">
      <AdminHeader
        title={title}
        subtitle={`Managing ${selectedWardName} ${!isConnected ? '🔴 Offline' : '🟢 Live'}`}
        hideNotifications={true}
        actions={
          <div className="flex items-center gap-2">
            <Badge
              variant={isConnected ? 'default' : 'destructive'}
              className={`hidden sm:flex transition-colors ${signalPulse ? 'bg-green-500 text-white animate-pulse' : ''}`}
            >
              {isConnected ? <><Wifi className="h-3 w-3 mr-1" /> {signalPulse ? 'Signal' : 'Live'}</> : <><WifiOff className="h-3 w-3 mr-1" /> Offline</>}
            </Badge>

            {user?.id && (
              <NotificationsPanel userId={user.id} userRole={user.role} />
            )}

            <Button variant="outline" size="sm" onClick={() => setShowMessagingModal(true)} className="relative">
              <MessageSquare className="h-4 w-4 mr-2" />
              Messages
              {unreadMessageCount > 0 && (
                <Badge className="absolute -top-2 -right-2 h-5 w-5 rounded-full p-0 flex items-center justify-center bg-destructive text-white text-[10px]">
                  {unreadMessageCount > 9 ? '9+' : unreadMessageCount}
                </Badge>
              )}
            </Button>

            <Button variant="outline" size="sm" onClick={() => fetchAllData(true)} disabled={refreshing}>
              <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        }
      />

      <div className="flex-1 p-4 md:p-6 space-y-6">
        {!isConnected && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex items-center gap-2 text-sm text-yellow-800">
            <AlertCircle className="h-4 w-4" />
            <span>Real-time connection lost. Dashboard may not show latest updates.</span>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto bg-white"
              onClick={() => getSocket()?.connect()}
            >
              Reconnect
            </Button>
          </div>
        )}

        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold sm:text-2xl">Overview</h2>
            <Badge variant="outline" className={`ml-2 ${signalPulse ? 'border-green-500 text-green-700' : ''}`}>
              {isConnected ? (signalPulse ? 'Live Signal' : 'Live Updates') : 'Offline'}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            <Select value={selectedWard} onValueChange={setSelectedWard}>
              <SelectTrigger className="w-full sm:w-[260px]">
                <SelectValue placeholder="Select ward scope" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_WARDS}>
                  {scope?.allWards ? 'All Wards in LGA' : 'All My Assigned Wards'} ({scope?.wards.length || 0})
                </SelectItem>
                {(scope?.wards || []).map((ward) => (
                  <SelectItem key={ward.id} value={ward.id}>{ward.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <StatsCards
          stats={wardStats}
          scopeLabel={selectedWard === ALL_WARDS ? 'In your LGA' : 'In selected ward'}
        />
        <ResultStatusCards stats={wardStats} />

        <Tabs defaultValue="pending-results" className="space-y-4">
          <TabsList>
            <TabsTrigger value="pending-results" className="gap-2">
              <RefreshCw className="h-4 w-4" />
              Pending Results ({wardStats.pendingResults})
            </TabsTrigger>
            <TabsTrigger value="polling-units" className="gap-2">
              <MapPin className="h-4 w-4" />
              Polling Units
            </TabsTrigger>
            <TabsTrigger value="agents" className="gap-2">
              <Users className="h-4 w-4" />
              Agents ({wardStats.activeAgents + wardStats.offlineAgents})
            </TabsTrigger>
            <TabsTrigger value="map" className="gap-2">
              <MapIcon className="h-4 w-4" />
              Map
            </TabsTrigger>
            <TabsTrigger value="incidents" className="gap-2">
              <AlertTriangle className="h-4 w-4" />
              Incidents ({wardStats.totalIncidents})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending-results">
            <PendingResultsTab
              results={pendingResults}
              parties={parties}
              onApprove={(resultId: string, comment: string) => handleResultAction(resultId, 'approve', comment)}
              onReject={(resultId: string, comment: string) => handleResultAction(resultId, 'reject', comment)}
              formatDate={formatDate}
              getInitials={getInitials}
            />
          </TabsContent>

          <TabsContent value="polling-units">
            <PollingUnitsTab wardId={selectedWard} />
          </TabsContent>

          <TabsContent value="agents">
            <AgentsTab wardId={selectedWard} />
          </TabsContent>

          <TabsContent value="map">
            <LgaAgentsMap wardId={selectedWard} height="calc(100vh - 340px)" />
          </TabsContent>

          <TabsContent value="incidents">
            <IncidentsTab
              incidents={incidents}
              wardId={selectedWard}
              getSeverityColor={getSeverityColor}
              getStatusColor={getStatusColor}
              onRefresh={() => fetchAllData(false, true)}
            />
          </TabsContent>
        </Tabs>

        <PartiesQuickRef parties={partiesList} />
      </div>

      <Dialog open={showMessagingModal} onOpenChange={setShowMessagingModal}>
        <DialogContent className="max-w-4xl h-[80vh] max-h-[80vh] flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              Messages
            </DialogTitle>
            <DialogDescription>View all your conversations</DialogDescription>
          </DialogHeader>
          <div className="flex-1 min-h-0 overflow-hidden">
            <MessagingWidget className="h-full w-full" maxHeight="100%" showHeader={false} />
          </div>
          <DialogFooter className="flex-shrink-0">
            <Button variant="outline" onClick={() => setShowMessagingModal(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
