"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { PollingUnitsMap, MapPollingUnit, MapAgent } from '@/components/admin/shared/PollingUnitsMap';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/use-toast';
import { withTenantHeaders } from '@/lib/tenant';
import { apiClient } from '@/lib/api/client';
import { API_BASE_URL } from '@/lib/config';
import { getSocket, onConnectionChange, onSocketMessage, sendSocketMessage } from '@/lib/socket-service';

const MAP_SOCKET_EVENTS = new Set([
  'ward-data-update',
  'agent-status-update',
  'agent-presence-change',
  'agent-location-alert',
  'polling-unit-status-update',
  'polling-unit-added',
  'polling-unit-updated',
  'polling-unit-removed',
  'result-submitted',
  'new-incident',
  'incident-updated',
]);

interface LgaAgentsMapProps {
  wardId?: string;
  height?: string;
  refreshKey?: number;
}

function toCoord(value: any): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function formatLastActive(value: any): string | undefined {
  if (!value) return undefined;
  const then = new Date(value).getTime();
  if (!Number.isFinite(then)) return undefined;
  const mins = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)} hours ago`;
  return `${Math.floor(mins / 1440)} days ago`;
}

export function LgaAgentsMap({ wardId, height = 'calc(100vh - 340px)', refreshKey = 0 }: LgaAgentsMapProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [pollingUnits, setPollingUnits] = useState<MapPollingUnit[]>([]);
  const [agents, setAgents] = useState<MapAgent[]>([]);
  const [wardLabel, setWardLabel] = useState<string>('All Assigned Wards');
  const [assignedWardIds, setAssignedWardIds] = useState<string[]>([]);
  const [lgaBoundary, setLgaBoundary] = useState<any>(null);
  const [lgaName, setLgaName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasFetched = useRef(false);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const wardQuery = wardId && wardId !== 'my-wards' ? `?wardId=${encodeURIComponent(wardId)}` : '';

  const fetchMapData = useCallback(async (showToast = false) => {
    const token = apiClient.getAuthToken();
    if (!token) {
      setError('No authentication token found');
      setLoading(false);
      return;
    }

    if (showToast) setRefreshing(true);
    else if (!hasFetched.current) setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/admin/my-wards/map-data${wardQuery}`, {
        headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
      });

      if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try {
          const body = await response.json();
          detail = body.error || body.message || detail;
        } catch {}
        throw new Error(detail);
      }

      const data = await response.json();
      const wards: { id: string; name: string }[] = data.wards || [];
      const wardNames = new Map(wards.map((w) => [w.id, w.name]));

      const units: MapPollingUnit[] = (data.pollingUnits || []).map((u: any) => ({
        id: u.id,
        name: u.name,
        code: u.code,
        registeredVoters: u.registeredVoters,
        agentName: u.agentName,
        agentStatus: u.agentStatus,
        location: {
          latitude: toCoord(u.latitude) ?? toCoord(u.location?.latitude) ?? 0,
          longitude: toCoord(u.longitude) ?? toCoord(u.location?.longitude) ?? 0,
        },
        wardId: u.wardId,
        wardName: u.wardName || wardNames.get(u.wardId) || undefined,
        zoneName: u.zoneName,
        resultStatus: u.resultStatus,
      }));

      const mappedAgents: MapAgent[] = (data.agents || []).map((a: any) => {
        const lat = toCoord(a.lastKnownLocation?.latitude) ?? toCoord(a.lastKnownLatitude);
        const lng = toCoord(a.lastKnownLocation?.longitude) ?? toCoord(a.lastKnownLongitude);
        return {
          id: a.id,
          name: a.name,
          pollingUnitName: a.pollingUnitName,
          wardName: a.wardName || wardNames.get(a.wardId) || undefined,
          zoneName: a.zoneName,
          status: a.status,
          lastActive: formatLastActive(a.lastActive || a.updatedAt),
          lastKnownLocation:
            lat !== undefined && lng !== undefined ? { latitude: lat, longitude: lng } : null,
        };
      });

      setPollingUnits(units);
      setAgents(prev => {
        const prevSources = new Map(prev.map(a => [a.id, a.locationSource]));
        return mappedAgents.map(a => ({
          ...a,
          locationSource: prevSources.get(a.id) ?? null,
        }));
      });
      setAssignedWardIds(data.scope?.wardIds || user?.assignedWardIds || []);
      setLgaBoundary((prev: any) =>
        JSON.stringify(prev) === JSON.stringify(data.lgaBoundary || null)
          ? prev
          : (data.lgaBoundary || null)
      );
      setLgaName(data.lga?.name || '');
      if (wardId && wardId !== 'my-wards') {
        setWardLabel(wardNames.get(wardId) || 'Selected Ward');
      } else {
        setWardLabel(data.scope?.allWards ? 'All Wards in LGA' : 'All My Assigned Wards');
      }

      if (showToast) {
        toast({
          title: 'Map refreshed',
          description: `Loaded ${units.length} polling units and ${mappedAgents.length} agents`,
        });
      }
    } catch (err: any) {
      console.error('Error fetching LGA map data:', err);
      setError(err.message || 'Failed to load map data');
      if (showToast) {
        toast({
          title: 'Error',
          description: err.message || 'Failed to load map data',
          variant: 'destructive',
        });
      }
    } finally {
      hasFetched.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, [wardId, wardQuery, user?.assignedWardIds, toast]);

  const scheduleMapRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      fetchMapData(false);
    }, 800);
  }, [fetchMapData]);

  useEffect(() => {
    fetchMapData(false);
    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [fetchMapData, refreshKey]);

  const assignedWardIdsKey = assignedWardIds.join(',');
  useEffect(() => {
    const joinRooms = () => {
      const socket = getSocket();
      if (socket?.connected && assignedWardIdsKey) {
        sendSocketMessage('join-lga-wards', { wardIds: assignedWardIdsKey.split(',') });
      }
    };

    const unsubConnection = onConnectionChange((connected) => {
      if (connected) joinRooms();
    });
    const unsubMessages = onSocketMessage((event, data) => {
      if (MAP_SOCKET_EVENTS.has(event)) {
        scheduleMapRefresh();
      } else if (event === 'agent-location-update' && data?.agentId) {
        setAgents(prev =>
          prev.map(agent => {
            if (agent.id !== data.agentId) return agent;
            const lat = toCoord(data.lastKnownLatitude ?? data.latitude);
            const lng = toCoord(data.lastKnownLongitude ?? data.longitude);
            return {
              ...agent,
              status: 'Online',
              lastActive: 'Just now',
              locationSource:
                data.source === 'active' || data.source === 'passive'
                  ? data.source
                  : agent.locationSource,
              lastKnownLocation:
                lat !== undefined && lng !== undefined
                  ? { latitude: lat, longitude: lng }
                  : agent.lastKnownLocation,
            };
          })
        );
      }
    });

    joinRooms();
    return () => {
      unsubConnection();
      unsubMessages();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [assignedWardIdsKey, scheduleMapRefresh]);

  return (
    <div className="space-y-3">
      {error && (
        <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {loading ? (
        <div className="flex items-center justify-center rounded-md border py-20 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin mr-2" />
          Loading map...
        </div>
      ) : (
        <PollingUnitsMap
          pollingUnits={pollingUnits}
          agents={agents}
          role="lga"
          height={height}
          title="LGA Polling Unit & Agent Map"
          subtitle={`${wardLabel}${lgaName ? ` · ${lgaName}` : ''} · ${pollingUnits.length} polling units · ${agents.length} agents`}
          boundaryGeoJson={lgaBoundary}
          boundaryLabel="LGA Boundary"
          refreshing={refreshing}
          onRefresh={() => fetchMapData(true)}
        />
      )}
    </div>
  );
}

export default LgaAgentsMap;
