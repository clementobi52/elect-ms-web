// app/admin/situation/live/page.tsx

"use client";

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { IncidentHeatmap } from '@/components/admin/situation-room/IncidentHeatmap';
import { incidentsApi, Incident, hasValidCoordinates } from '@/lib/api/incidents';
import { getSocket, onSocketMessage, onConnectionChange, sendSocketMessage } from '@/lib/socket-service';
import { Loader2, Wifi, WifiOff, Activity, Maximize2, Minimize2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth-context';
import { useAdminScope } from '@/hooks/useAdminScope';
import { API_BASE_URL, RAW_FETCH } from '@/lib/config';

export default function SituationRoomLivePage() {
  const { user } = useAuth();
  const { scope, apiBase } = useAdminScope();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [incidentCount, setIncidentCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [boundaryGeoJson, setBoundaryGeoJson] = useState<any>(null);
  const [boundaryStatus, setBoundaryStatus] = useState<string>('');
  const rootRef = useRef<HTMLDivElement>(null);
  const incidentsRef = useRef<Incident[]>([]);
  useEffect(() => { incidentsRef.current = incidents; }, [incidents]);

  // Fallback: some roles (e.g. situation room) may still carry a geo assignment.
  const boundaryScope = scope ?? (
    (user as any)?.stateId ? { kind: 'state' as const, id: String((user as any).stateId) } :
    (user as any)?.lgaId ? { kind: 'lga' as const, id: String((user as any).lgaId) } :
    (user as any)?.zoneId ? { kind: 'zone' as const, id: String((user as any).zoneId) } :
    (user as any)?.wardId ? { kind: 'ward' as const, id: String((user as any).wardId) } :
    null
  );
  const boundaryApiBase = apiBase ?? (boundaryScope ? `/admin/${boundaryScope.kind}/${boundaryScope.id}` : null);

  // Fetch initial data
  const fetchIncidents = useCallback(async () => {
    try {
      const response = await incidentsApi.getIncidentsForMap();
      
      if (response.success && response.incidents) {
        setIncidents(response.incidents);
        setIncidentCount(response.incidents.length);
        setLastUpdated(new Date());
      }
    } catch (error) {
      console.error('Error fetching incidents:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadBoundary = async () => {
      try {
        const token = localStorage.getItem('authToken');
        if (!token) { setBoundaryGeoJson(null); setBoundaryStatus('No auth token'); return; }
        const headers: any = { Authorization: `Bearer ${token}` };
        try { const { withTenantHeaders } = await import('@/lib/tenant'); Object.assign(headers, withTenantHeaders(headers)); } catch {}

        const fetchBoundary = async (kind: 'lga' | 'state', id: string) => {
          const url = kind === 'lga'
            ? `${API_BASE_URL}/admin/boundaries/lga/${id}`
            : `${API_BASE_URL}/admin/boundaries/state/${id}`;
          const res = await RAW_FETCH(url, { headers }).catch(() => null);
          if (!res?.ok) return null;
          const b = await res.json().catch(() => null);
          return b?.exists !== false && b?.geojson ? b.geojson : null;
        };

        if (boundaryScope?.id && (boundaryScope.kind === 'lga' || boundaryScope.kind === 'state')) {
          const gj = await fetchBoundary(boundaryScope.kind, boundaryScope.id);
          if (gj) { setBoundaryGeoJson(gj); setBoundaryStatus(''); return; }
        }

        if (boundaryScope?.id && boundaryApiBase) {
          const wardsRes = await RAW_FETCH(`${API_BASE_URL}${boundaryApiBase}/wards?limit=1`, { headers }).catch(() => null);
          const wardsJson = wardsRes?.ok ? await wardsRes.json().catch(() => null) : null;
          const wards = wardsJson?.wards || wardsJson?.data || [];
          const lgaId = wards[0]?.lgaId || wards[0]?.lga_id;
          if (lgaId) {
            const gj = await fetchBoundary('lga', String(lgaId));
            if (gj) { setBoundaryGeoJson(gj); setBoundaryStatus(''); return; }
          }
        }

        // Tenant-wide admins (system/situation room): geographic scope is tenant geo-scope (automatic).
        // Prefer scoped LGAs/states reference lists (tenant-geo-scoped on backend).
        const lgasRes = await RAW_FETCH(`${API_BASE_URL}/admin/lgas?limit=500`, { headers }).catch(() => null);
        const lgasJson = lgasRes?.ok ? await lgasRes.json().catch(() => null) : null;
        const lgas = lgasJson?.data || lgasJson?.lgas || [];
        if (Array.isArray(lgas) && lgas.length === 1 && lgas[0]?.id) {
          const gj = await fetchBoundary('lga', String(lgas[0].id));
          if (gj) { setBoundaryGeoJson(gj); setBoundaryStatus(''); return; }
        }
        if (Array.isArray(lgas) && lgas.length > 1) {
          // Try state boundary first (cleaner) if single state inferred.
          const stateIds = Array.from(new Set(lgas.map((l: any) => String(l.stateId || l.state_id || '')).filter(Boolean)));
          if (stateIds.length === 1) {
            const gj = await fetchBoundary('state', stateIds[0]);
            if (gj) { setBoundaryGeoJson(gj); setBoundaryStatus(''); return; }
          }
          const features: any[] = [];
          for (const lga of lgas.slice(0, 50)) {
            if (!lga?.id) continue;
            const gj = await fetchBoundary('lga', String(lga.id));
            const fs = gj?.type === 'FeatureCollection' ? (gj.features || []) : gj?.type === 'Feature' ? [gj] : gj ? [{ type: 'Feature', properties: { id: lga.id, name: lga.name }, geometry: gj }] : [];
            features.push(...fs);
          }
          if (features.length) { setBoundaryGeoJson({ type: 'FeatureCollection', features }); setBoundaryStatus(''); return; }
        }

        const statesRes = await RAW_FETCH(`${API_BASE_URL}/admin/states?limit=100`, { headers }).catch(() => null);
        const statesJson = statesRes?.ok ? await statesRes.json().catch(() => null) : null;
        const states = statesJson?.data || statesJson?.states || [];
        if (Array.isArray(states) && states.length === 1 && states[0]?.id) {
          const gj = await fetchBoundary('state', String(states[0].id));
          if (gj) { setBoundaryGeoJson(gj); setBoundaryStatus(''); return; }
        }
        if (Array.isArray(states) && states.length > 1) {
          const features: any[] = [];
          for (const st of states.slice(0, 10)) {
            if (!st?.id) continue;
            const gj = await fetchBoundary('state', String(st.id));
            const fs = gj?.type === 'FeatureCollection' ? (gj.features || []) : gj ? [{ type: 'Feature', properties: { id: st.id, name: st.name }, geometry: gj }] : [];
            features.push(...fs);
          }
          if (features.length) { setBoundaryGeoJson({ type: 'FeatureCollection', features }); setBoundaryStatus(''); return; }
        }

        // Last resort: derive from loaded incidents.
        const sample: any = incidentsRef.current.find((i: any) => i?.wardId || i?.lgaId || i?.pollingUnit?.ward?.lgaId || i?.pollingUnit?.wardId);
        const lgaId = sample?.lgaId || sample?.pollingUnit?.ward?.lgaId;
        if (lgaId) {
          const gj = await fetchBoundary('lga', String(lgaId));
          if (gj) { setBoundaryGeoJson(gj); setBoundaryStatus(''); return; }
        }

        // Final fallback: Nigeria admin0 boundary if present in public static assets.
        const staticRes = await fetch('/boundaries/nigeria-admin0.geojson').catch(() => null);
        if (staticRes?.ok) {
          const staticGj = await staticRes.json().catch(() => null);
          if (staticGj) { setBoundaryGeoJson(staticGj); setBoundaryStatus(''); return; }
        }

        setBoundaryGeoJson(null);
        setBoundaryStatus('No boundary geometry found for tenant scope');
      } catch {
        setBoundaryGeoJson(null);
        setBoundaryStatus('Boundary load failed');
      }
    };
    loadBoundary();
  }, [boundaryScope?.id, boundaryScope?.kind, boundaryApiBase, incidents.length]);

  // Handle new incident from WebSocket
  const handleNewIncident = useCallback((data: any) => {
    console.log('📨 New incident received:', data);
    
    // Add new incident to the list
    const newIncident: Incident = {
        id: data.id || `inc-${Date.now()}`,
        type: data.type || 'Unknown',
        description: data.description || 'No description',
        severity: data.severity || 'medium',
        status: data.status || 'pending',
        pollingUnitName: data.pollingUnitName || data.pollingUnit?.name || 'Unknown',
        reporterName: data.reporterName || data.reporter?.name || 'Unknown',
        latitude: data.latitude || data.pollingUnit?.latitude,
        longitude: data.longitude || data.pollingUnit?.longitude,
        time: data.time || data.createdAt || new Date().toISOString(),
        createdAt: data.createdAt || new Date().toISOString(),
        zoneName: data.zoneName || data.pollingUnit?.ward?.zone?.name,
        wardName: data.wardName || data.pollingUnit?.ward?.name,
        ward: undefined,
        zone: undefined
    };

    setIncidents(prev => {
      // Check if incident already exists
      const exists = prev.some(i => i.id === newIncident.id);
      if (exists) return prev;
      
      // Add to beginning of list
      const updated = [newIncident, ...prev];
      setIncidentCount(updated.length);
      return updated;
    });
    
    setLastUpdated(new Date());
  }, []);

  // Handle incident update from WebSocket
  const handleIncidentUpdate = useCallback((data: any) => {
    console.log('📨 Incident update received:', data);
    
    setIncidents(prev => {
      const index = prev.findIndex(i => i.id === data.id);
      if (index === -1) return prev;
      
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        ...data,
        status: data.status || updated[index].status,
        severity: data.severity || updated[index].severity,
      };
      
      return updated;
    });
    
    setLastUpdated(new Date());
  }, []);

  // Handle incident removal from WebSocket
  const handleIncidentRemoved = useCallback((data: any) => {
    console.log('📨 Incident removed:', data);
    
    setIncidents(prev => {
      const filtered = prev.filter(i => i.id !== data.id);
      setIncidentCount(filtered.length);
      return filtered;
    });
    
    setLastUpdated(new Date());
  }, []);

  // Setup WebSocket listeners
  useEffect(() => {
    // Initial fetch
    fetchIncidents();

    // Get socket instance
    const socket = getSocket();
    if (socket?.connected) {
      setIsConnected(true);
      sendSocketMessage('join-situation-room', {
        userId: user?.id,
        role: user?.role,
        userName: user?.name
      });
      sendSocketMessage('request-incidents', { userId: user?.id, situationRoom: true });
    }

    // Connection status listener
    const unsubscribeConnection = onConnectionChange((connected) => {
      setIsConnected(connected);
      if (connected) {
        console.log('✅ WebSocket connected to situation room');
        sendSocketMessage('join-situation-room', {
          userId: user?.id,
          role: user?.role,
          userName: user?.name
        });
        sendSocketMessage('request-incidents', { userId: user?.id, situationRoom: true });
        // Re-fetch data on reconnect
        fetchIncidents();
      } else {
        console.log('🔌 WebSocket disconnected');
      }
    });

    // Message listener for incident events
    const unsubscribeMessages = onSocketMessage((event, data) => {
      switch (event) {
        case 'incident:new':
        case 'incident-reported':
          handleNewIncident(data?.incident || data);
          break;
        case 'incident:update':
        case 'incident-updated':
          handleIncidentUpdate(data?.incident || data);
          break;
        case 'incident:remove':
          handleIncidentRemoved(data?.incident || data);
          break;
        case 'incident:bulk':
        case 'incidents-update':
          fetchIncidents();
          break;
        default:
          // Ignore other events
          break;
      }
    });

    // Cleanup
    return () => {
      unsubscribeConnection();
      unsubscribeMessages();
    };
  }, [fetchIncidents, handleNewIncident, handleIncidentUpdate, handleIncidentRemoved]);

  // Get incidents with valid coordinates for the map
  const incidentsWithCoords = incidents.filter(hasValidCoordinates);

  // Get live status color
  const getStatusColor = () => {
    if (loading) return 'text-yellow-500';
    if (isConnected) return 'text-green-500';
    return 'text-red-500';
  };

  const getStatusText = () => {
    if (loading) return 'Connecting...';
    if (isConnected) return 'Live';
    return 'Disconnected';
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await rootRef.current?.requestFullscreen?.();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error('Fullscreen toggle failed:', err);
    }
  };

  return (
    <div ref={rootRef} className="relative flex min-h-dvh w-full flex-col overflow-hidden bg-gray-900">
      {/* Full Screen Map */}
      <div className="relative z-10 min-h-0 flex-1 min-h-[60dvh]">
        {loading ? (
          <div className="flex h-full min-h-[60dvh] items-center justify-center bg-gray-900">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="h-12 w-12 animate-spin text-blue-500" />
              <p className="text-sm text-white/60">Loading incidents...</p>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0">
            <IncidentHeatmap
              incidents={incidents}
              height="100%"
              autoFetch={false}
              showControls={!isFullscreen}
              onError={(err) => console.error('Map error:', err)}
              boundaryGeoJson={boundaryGeoJson}
              boundaryLabel={boundaryScope?.kind === 'state' ? 'State Boundary' : boundaryScope?.kind === 'lga' ? 'LGA Boundary' : 'Geographic Scope'}
              boundaryStatus={boundaryStatus}
            />
          </div>
        )}
      </div>

      {!isFullscreen && (
        <>
          {/* Live Status Overlay */}
          <div className="pointer-events-none absolute left-2 right-2 top-2 z-20 sm:left-4 sm:right-auto sm:top-4">
            <div className="pointer-events-auto flex w-full max-w-full flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/70 px-3 py-2 text-white backdrop-blur-sm sm:w-auto sm:gap-3 sm:px-4">
              <div className="flex items-center gap-2">
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-yellow-500" />
                ) : isConnected ? (
                  <Wifi className={`h-4 w-4 ${getStatusColor()} animate-pulse`} />
                ) : (
                  <WifiOff className="h-4 w-4 text-red-500" />
                )}
                <span className={`text-sm font-medium ${getStatusColor()}`}>
                  {getStatusText()}
                </span>
              </div>

              <div className="hidden h-6 w-px bg-white/20 sm:block" />

              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-blue-400" />
                <span className="text-sm font-medium text-white">
                  {incidentCount} incidents
                </span>
              </div>

              <div className="hidden h-6 w-px bg-white/20 sm:block" />

              <div className="flex min-w-0 items-center gap-2">
                <div className="h-2 w-2 shrink-0 rounded-full bg-green-500 animate-pulse" />
                <span className="truncate text-xs text-white/60">
                  Updated: {lastUpdated.toLocaleTimeString()}
                </span>
              </div>
            </div>
          </div>

          {/* Mobile-safe overlay stack / desktop floating overlays */}
          <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex flex-col gap-2 sm:inset-x-4 sm:bottom-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="pointer-events-auto flex w-full max-w-full flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/70 px-3 py-2 text-white backdrop-blur-sm sm:w-auto sm:max-w-sm sm:px-4">
              <Badge variant="secondary" className="bg-blue-500/20 text-blue-400 border-blue-500/30">
                {incidentsWithCoords.length} on map
              </Badge>
              <Badge variant="secondary" className="bg-green-500/20 text-green-400 border-green-500/30">
                {isConnected ? 'Live' : 'Offline'}
              </Badge>
            </div>
            <div className="pointer-events-auto w-full max-w-full rounded-lg border border-white/10 bg-black/70 px-3 py-2 text-left text-xs text-white/60 backdrop-blur-sm sm:w-auto sm:max-w-xs sm:text-right">
              <p>🔄 Real-time updates via WebSocket</p>
              <p>📊 {incidentCount} total incidents</p>
            </div>
          </div>
        </>
      )}

      <div className="pointer-events-none absolute right-2 top-2 z-30 sm:right-4 sm:top-4">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={toggleFullscreen}
          className="pointer-events-auto bg-black/70 text-white hover:bg-black/80 border border-white/10"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4 mr-2" /> : <Maximize2 className="h-4 w-4 mr-2" />}
          {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
        </Button>
      </div>
    </div>
  );
}