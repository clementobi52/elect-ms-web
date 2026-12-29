"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MessagingWidget } from '@/components/admin/MessagingWidget';
import { Download, MoreVertical, RefreshCw, Search, Wifi, WifiOff, AlertCircle, FileText, MessageSquare, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/lib/auth-context';
import { getSocketAuth, withTenantHeaders } from '@/lib/tenant';
import { io, Socket } from 'socket.io-client';
import { API_BASE_URL, SOCKET_URL } from '@/lib/config';

interface PollingUnit {
  id: string;
  name: string;
  code: string;
  registeredVoters: number;
  agent: string;
  agentId?: string | null;
  status: 'active' | 'offline' | 'inactive';
  resultsSubmitted: boolean;
  latitude?: number;
  longitude?: number;
  wardId?: string;
  wardName?: string;
}

interface PollingUnitsTabProps {
  wardId?: string;
}

function normalizeUnit(unit: any): PollingUnit {
  const agent = unit.agentName || unit.agent || 'Unassigned';
  const latitude = unit.latitude ?? unit.location?.latitude;
  const longitude = unit.longitude ?? unit.location?.longitude;
  const status = agent === 'Unassigned'
    ? 'inactive'
    : unit.agentStatus === 'Online' || unit.status === 'active'
      ? 'active'
      : 'offline';

  return {
    id: unit.id,
    name: unit.name || 'Unknown',
    code: unit.code || `PU-${String(unit.id || '').slice(0, 8)}`,
    registeredVoters: Number(unit.registeredVoters || 0),
    agent,
    agentId: unit.agentId || unit.agent?.id || null,
    status,
    resultsSubmitted: unit.resultsSubmitted ?? (unit.resultStatus && unit.resultStatus !== 'Not Submitted') ?? false,
    latitude: latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : undefined,
    longitude: longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : undefined,
    wardId: unit.wardId,
    wardName: unit.wardName || unit.ward?.name,
  };
}

export function PollingUnitsTab({ wardId }: PollingUnitsTabProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pollingUnits, setPollingUnits] = useState<PollingUnit[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [selectedUnit, setSelectedUnit] = useState<PollingUnit | null>(null);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [showMessagingModal, setShowMessagingModal] = useState(false);
  const [contactAgent, setContactAgent] = useState<{ id: string; name: string } | null>(null);

  const targetWardId = wardId || user?.wardId;
  const isMyWards = targetWardId === 'my-wards';

  // ✅ Socket.IO setup
  const setupSocket = useCallback(() => {
    const token = localStorage.getItem('authToken');
    if (!token || !targetWardId) return;

    if (socket) {
      socket.disconnect();
    }

    console.log('🔌 PollingUnitsTab: Connecting to Socket.IO...');

    const newSocket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      // Both the token and the tenant are required: io.use() resolves the
      // tenant from the handshake and refuses the connection with 400 if the
      // slug is missing, then checks it against the token's tenantId.
      auth: getSocketAuth(token),
    });

    newSocket.on('connect', () => {
      console.log('✅ PollingUnitsTab: Socket.IO connected');
      setIsConnected(true);

      if (isMyWards) {
        newSocket.emit('join-lga-wards', { wardIds: user?.assignedWardIds || [] });
      } else {
        newSocket.emit('join-ward', {
          wardId: targetWardId,
          userId: user?.id,
          role: user?.role,
          userName: user?.name,
        });

        newSocket.emit('request-polling-units-data', {
          wardId: targetWardId,
        });
      }
    });

    newSocket.on('disconnect', (reason) => {
      console.log('🔌 PollingUnitsTab: Socket.IO disconnected:', reason);
      setIsConnected(false);
    });

    newSocket.on('connect_error', (error) => {
      console.error('❌ PollingUnitsTab: Socket.IO connection error:', error.message);
      setIsConnected(false);
    });

      newSocket.io.on('reconnect', (attempt) => {
        console.log('🔁 PollingUnitsTab: Socket.IO reconnected after', attempt, 'attempts');
        setIsConnected(true);
        if (isMyWards) {
          newSocket.emit('join-lga-wards', { wardIds: user?.assignedWardIds || [] });
        } else {
          newSocket.emit('join-ward', {
            wardId: targetWardId,
            userId: user?.id,
            role: user?.role,
            userName: user?.name,
          });
          newSocket.emit('request-polling-units-data', {
            wardId: targetWardId,
          });
        }
      });

    newSocket.io.on('reconnect_attempt', (attempt) => {
      console.log('🔁 PollingUnitsTab: Reconnection attempt:', attempt);
      setIsConnected(false);
    });

    newSocket.io.on('reconnect_failed', () => {
      console.log('❌ PollingUnitsTab: Reconnection failed, will keep retrying...');
      setIsConnected(false);
    });

    // ✅ Polling unit status update
    newSocket.on('polling-unit-status-update', (payload) => {
      console.log('📊 PollingUnitsTab: Status update:', payload);
      handlePollingUnitStatusUpdate(payload);
    });

    // ✅ New polling unit added
    newSocket.on('polling-unit-added', (payload) => {
      console.log('📊 PollingUnitsTab: New polling unit:', payload);
      handlePollingUnitAdded(payload);
    });

    // ✅ Polling unit updated
    newSocket.on('polling-unit-updated', (payload) => {
      console.log('📊 PollingUnitsTab: Polling unit updated:', payload);
      handlePollingUnitUpdated(payload);
    });

    // ✅ Polling unit removed
    newSocket.on('polling-unit-removed', (payload) => {
      console.log('📊 PollingUnitsTab: Polling unit removed:', payload);
      handlePollingUnitRemoved(payload);
    });

    // ✅ Results submitted
    newSocket.on('result-submitted', (payload) => {
      console.log('📊 PollingUnitsTab: Result submitted:', payload);
      handleResultSubmitted(payload);
    });

    // ✅ Full data refresh
    newSocket.on('polling-units-data-refresh', (payload) => {
      console.log('🔄 PollingUnitsTab: Data refresh:', payload);
      if (payload.pollingUnits) {
        setPollingUnits(payload.pollingUnits.map(normalizeUnit));
      }
    });

    setSocket(newSocket);
  }, [targetWardId, user?.id, user?.role, user?.name]);

  // ✅ Handle polling unit status update
  const handlePollingUnitStatusUpdate = (payload: any) => {
    setPollingUnits((prev) =>
      prev.map((unit) =>
        unit.id === payload.pollingUnitId
          ? {
              ...unit,
              status: payload.status === 'Online' || payload.status === 'active'
                ? 'active'
                : payload.status === 'Offline' || payload.status === 'offline'
                  ? 'offline'
                  : unit.status,
              agent: payload.agentName || unit.agent,
              agentId: payload.agentId || unit.agentId,
            }
          : unit
      )
    );
  };

  // ✅ Handle new polling unit added
  const handlePollingUnitAdded = (payload: any) => {
    const newUnit = normalizeUnit(payload);

    setPollingUnits((prev) => {
      if (prev.some((u) => u.id === newUnit.id)) {
        return prev.map((u) => (u.id === newUnit.id ? newUnit : u));
      }
      return [...prev, newUnit];
    });

    toast({
      title: '📊 New Polling Unit',
      description: `${newUnit.name} has been added to your ward.`,
      duration: 5000,
    });
  };

  // ✅ Handle polling unit updated
  const handlePollingUnitUpdated = (payload: any) => {
    setPollingUnits((prev) =>
      prev.map((unit) =>
        unit.id === payload.id ? normalizeUnit({ ...unit, ...payload }) : unit
      )
    );
  };

  // ✅ Handle polling unit removed
  const handlePollingUnitRemoved = (payload: any) => {
    setPollingUnits((prev) => prev.filter((unit) => unit.id !== payload.pollingUnitId));

    toast({
      title: '📊 Polling Unit Removed',
      description: payload.message || 'A polling unit has been removed.',
      duration: 3000,
    });
  };

  // ✅ Handle result submitted
  const handleResultSubmitted = (payload: any) => {
    setPollingUnits((prev) =>
      prev.map((unit) =>
        unit.id === payload.pollingUnitId
          ? { ...unit, resultsSubmitted: true }
          : unit
      )
    );

    toast({
      title: '📄 Result Submitted',
      description: `${payload.pollingUnitName || 'A polling unit'} has submitted results.`,
      duration: 5000,
    });
  };

  // ✅ Fetch polling units
  const fetchPollingUnits = async (showToast = false) => {
    if (!targetWardId) {
      setError('No ward ID found');
      setLoading(false);
      return;
    }

    // If Socket.IO is connected, request data via socket
    if (socket && isConnected && !isMyWards) {
      socket.emit('request-polling-units-data', {
        wardId: targetWardId,
      });

      if (showToast) {
        toast({
          title: 'Refreshing',
          description: 'Requesting latest polling unit data...',
        });
      }
      return;
    }

    // Fallback to REST API
    try {
      if (showToast) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError(null);
      const token = localStorage.getItem('authToken');

      if (!token) {
        throw new Error('No authentication token found');
      }

      const url = isMyWards
        ? `${API_BASE_URL}/admin/my-wards/polling-units`
        : `${API_BASE_URL}/admin/ward/${targetWardId}/polling-units`;
      const response = await fetch(url, {
        headers: withTenantHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        }),
      });

      if (!response.ok) {
        let errorMessage = `HTTP error! status: ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorData.message || errorMessage;
        } catch {
          const errorText = await response.text();
          errorMessage = errorText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      const units = Array.isArray(data) ? data : data?.pollingUnits || data?.data || [];
      setPollingUnits(units.map(normalizeUnit));
    } catch (error) {
      console.error('❌ Error fetching polling units:', error);
      setError(error instanceof Error ? error.message : 'Failed to load polling units');
      if (showToast) {
        toast({
          title: 'Error',
          description: 'Failed to load polling units',
          variant: 'destructive',
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ✅ Setup Socket.IO
  useEffect(() => {
    if (targetWardId) {
      fetchPollingUnits();
      setupSocket();
    }

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, [targetWardId]);

  // ✅ Auto-reconnect when network/tab comes back online
  useEffect(() => {
    const tryReconnect = () => {
      if (!isConnected && targetWardId) {
        console.log('🔁 Attempting auto-reconnect (online/focus/visibility)');
        setupSocket();
        fetchPollingUnits(true);
      }
    };

    const handleOnline = () => tryReconnect();
    const handleFocus = () => tryReconnect();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tryReconnect();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isConnected, targetWardId, setupSocket]);

  // ✅ Reconnect handler
  const handleReconnect = () => {
    if (socket) {
      socket.disconnect();
    }
    setupSocket();
    fetchPollingUnits(true);
  };

  const handleExport = () => {
    const headers = ['Name', 'Code', 'Registered Voters', 'Agent', 'Status', 'Results', 'Latitude', 'Longitude'];
    const rows = filteredUnits.map((unit) => [
      unit.name,
      unit.code,
      unit.registeredVoters,
      unit.agent,
      unit.status === 'active' ? 'Active' : 'Inactive',
      unit.resultsSubmitted ? 'Submitted' : 'Pending',
      unit.latitude ?? '',
      unit.longitude ?? '',
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `polling-units-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Exported', description: `Downloaded ${filteredUnits.length} polling units` });
  };

  const handleViewResults = (unit: PollingUnit) => {
    router.push(`/admin/ward/results?pollingUnit=${encodeURIComponent(unit.name)}`);
  };

  const handleContactAgent = (unit: PollingUnit) => {
    if (!unit.agentId || unit.agent === 'Unassigned') {
      toast({
        title: 'No Agent Assigned',
        description: `${unit.name} does not have an assigned agent yet.`,
        variant: 'destructive',
      });
      return;
    }
    setContactAgent({ id: unit.agentId, name: unit.agent });
    setShowMessagingModal(true);
  };

  const getInitials = (name: string) => {
    if (!name || name === 'Unassigned') return '?';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const filteredUnits = pollingUnits.filter(
    (unit) =>
      (unit.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (unit.code || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (unit.agent || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Polling Units</CardTitle>
          <CardDescription>Loading polling units...</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle>Polling Units</CardTitle>
              <Badge
                variant={isConnected ? 'default' : 'secondary'}
                className={
                  isConnected
                    ? 'bg-green-100 text-green-800'
                    : 'bg-yellow-100 text-yellow-800'
                }
              >
                {isConnected ? (
                  <Wifi className="h-3 w-3 mr-1" />
                ) : (
                  <WifiOff className="h-3 w-3 mr-1" />
                )}
                {isConnected ? 'Live' : 'Polling'}
              </Badge>
            </div>
            <CardDescription>All polling units in your ward</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {!isConnected && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleReconnect}
                className="text-xs"
              >
                <RefreshCw className="h-3 w-3 mr-1" />
                Reconnect
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchPollingUnits(true)}
              disabled={refreshing}
            >
              <RefreshCw
                className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`}
              />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={handleExport}>
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {/* Connection Status Banner */}
        {!isConnected && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4 flex items-center gap-2 text-sm text-yellow-800">
            <AlertCircle className="h-4 w-4" />
            <span>Real-time connection lost. Data may not show latest updates.</span>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto bg-white"
              onClick={handleReconnect}
            >
              Reconnect
            </Button>
          </div>
        )}

        {/* Error display */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 flex items-center gap-2 text-sm text-red-800">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        )}

        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search polling units..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-8"
          />
        </div>

        {/* Table */}
        {filteredUnits.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <p>No polling units found</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Polling Unit</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Registered Voters</TableHead>
                <TableHead>Agent</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Results</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUnits.map((pu) => (
                <TableRow key={pu.id}>
                  <TableCell className="font-medium" data-label="Polling Unit">{pu.name}</TableCell>
                  <TableCell data-label="Code">{pu.code}</TableCell>
                  <TableCell data-label="Registered Voters">{pu.registeredVoters.toLocaleString()}</TableCell>
                  <TableCell data-label="Agent">
                    <div className="flex items-center gap-2">
                      <Avatar className="h-6 w-6">
                        <AvatarFallback className="text-xs">
                          {getInitials(pu.agent)}
                        </AvatarFallback>
                      </Avatar>
                      {pu.agent}
                    </div>
                  </TableCell>
                  <TableCell data-label="Status">
                    <Badge
                      variant={pu.status === 'active' ? 'default' : 'secondary'}
                      className={
                        pu.status === 'active'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-800'
                      }
                    >
                      {pu.status === 'active' ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell data-label="Results">
                    {pu.resultsSubmitted ? (
                      <Badge className="bg-green-100 text-green-800">Submitted</Badge>
                    ) : (
                      <Badge variant="outline">Pending</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right" data-label="Actions">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setSelectedUnit(pu);
                            setShowDetailsDialog(true);
                          }}
                        >
                          <FileText className="h-4 w-4 mr-2" />
                          View Details
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleViewResults(pu)}>
                          <FileText className="h-4 w-4 mr-2" />
                          View Results
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleContactAgent(pu)}>
                          <MessageSquare className="h-4 w-4 mr-2" />
                          Contact Agent
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>

    <Dialog open={showDetailsDialog && selectedUnit !== null} onOpenChange={setShowDetailsDialog}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{selectedUnit?.name}</DialogTitle>
          <DialogDescription>
            {selectedUnit?.code} · {selectedUnit?.wardName || 'Ward'} · {selectedUnit?.registeredVoters.toLocaleString()} registered voters
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 py-2 text-sm">
          <div><span className="font-medium">Agent:</span> {selectedUnit?.agent || 'Unassigned'}</div>
          <div><span className="font-medium">Status:</span> {selectedUnit?.status === 'active' ? 'Active' : 'Inactive'}</div>
          <div><span className="font-medium">Results:</span> {selectedUnit?.resultsSubmitted ? 'Submitted' : 'Pending'}</div>
          <div>
            <span className="font-medium">Location:</span>{' '}
            {selectedUnit?.latitude != null && selectedUnit?.longitude != null
              ? `${selectedUnit.latitude.toFixed(6)}, ${selectedUnit.longitude.toFixed(6)}`
              : 'Not set'}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setShowDetailsDialog(false)}>Close</Button>
          {selectedUnit && (
            <Button
              variant="outline"
              onClick={() => {
                router.push(`/admin/polling-units/${selectedUnit.id}/assign-agent`);
                setShowDetailsDialog(false);
              }}
            >
              Assign Agent
            </Button>
          )}
          {selectedUnit && (
            <Button
              onClick={() => {
                router.push(`/admin/polling-units/${selectedUnit.id}/edit`);
                setShowDetailsDialog(false);
              }}
            >
              Edit
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {showMessagingModal && contactAgent && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setShowMessagingModal(false);
            setContactAgent(null);
          }
        }}
      >
        <div className="flex h-[600px] max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg bg-background shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <div className="flex items-center gap-3">
              <Avatar className="h-9 w-9">
                <AvatarFallback>{getInitials(contactAgent.name)}</AvatarFallback>
              </Avatar>
              <div>
                <p className="text-sm font-semibold">Message {contactAgent.name}</p>
                <p className="text-xs text-muted-foreground">Agent</p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setShowMessagingModal(false);
                setContactAgent(null);
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <MessagingWidget
            initialContactId={contactAgent.id}
            initialContactName={contactAgent.name}
            className="h-full rounded-none border-0"
            showHeader={false}
            maxHeight="100%"
          />
        </div>
      </div>
    )}
    </>
  );
}