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
  const [mapRefreshKey, setMapRefreshKey] = useState(0);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const wardQuery = selectedWard === ALL_WARDS ? '' : `?wardId=${encodeURIComponent(selectedWard)}`;

  const fetchAllData = useCallback(async (showRefreshToast = false) => {
    if (!user) return;
    try {
      if (showRefreshToast) setRefreshing(true);
      else setLoading(true);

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
      toast({
        title: 'Error',
        description: error.message || 'Failed to load dashboard.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
      setMapRefreshKey((k) => k + 1);
    }
  }, [user, wardQuery, selectedWard, toast]);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      fetchAllData(false);
    }, 600);
  }, [fetchAllData]);

  useEffect(() => {
    fetchAllData(false);
    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [user, wardQuery, selectedWard]);

  useEffect(() => {
    if (!user) return;

    const joinRooms = () => {
      const socket = getSocket();
      if (socket?.connected) {
        sendSocketMessage('join-lga-wards', { wardIds: user.assignedWardIds || scope?.assignedWardIds || [] });
      }
    };

    const unsubConnection = onConnectionChange((connected) => {
      setIsConnected(connected);
      if (connected) joinRooms();
    });

    const liveEvents = new Set([
      'ward-data-update',
      'agent-status-update',
      'new-result',
      'result-approved',
      'result-rejected',
      'new-incident',
      'incident-updated',
    ]);
    const unsubMessages = onSocketMessage((event) => {
      if (liveEvents.has(event)) scheduleRefresh();
    });

    joinRooms();
    setIsConnected(!!getSocket()?.connected);

    return () => {
      unsubConnection();
      unsubMessages();
    };
  }, [user, scope?.assignedWardIds, scheduleRefresh]);

  const handleResultAction = async (resultId: string, action: 'approve' | 'reject', comment: string) => {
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

      toast({
        title: action === 'approve' ? 'Result approved' : 'Result rejected',
        description: 'The result list has been updated.',
      });
      await fetchAllData(false);
    } catch (error) {
      console.error(`Error ${action} result:`, error);
      toast({
        title: 'Error',
        description: `Failed to ${action} result`,
        variant: 'destructive',
      });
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
            <Badge variant={isConnected ? 'default' : 'destructive'} className="hidden sm:flex">
              {isConnected ? <><Wifi className="h-3 w-3 mr-1" /> Live</> : <><WifiOff className="h-3 w-3 mr-1" /> Offline</>}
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
            <Badge variant="outline" className="ml-2">
              {isConnected ? 'Live Updates' : 'Offline'}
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

        <StatsCards stats={wardStats} />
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
            <LgaAgentsMap wardId={selectedWard} refreshKey={mapRefreshKey} height="calc(100vh - 340px)" />
          </TabsContent>

          <TabsContent value="incidents">
            <IncidentsTab
              incidents={incidents}
              wardId={selectedWard}
              getSeverityColor={getSeverityColor}
              getStatusColor={getStatusColor}
              onRefresh={() => fetchAllData(false)}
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
