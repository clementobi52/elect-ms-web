// hooks/usePollingUnits.ts
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/use-toast';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';
import { SERVER_OFFLINE_MESSAGE, isNetworkError } from '@/lib/messages';
import { resolveAdminScope, scopeApiBase } from '@/lib/scope';

export interface PollingUnit {
  id: string;
  name: string;
  code: string;
  registeredVoters: number;
  agentName: string;
  agentId?: string;
  agentStatus: 'Online' | 'Offline' | 'Unassigned';
  location: {
    latitude: number;
    longitude: number;
  };
  wardId?: string;
  wardName?: string;
  zoneId?: string;
  zoneName?: string;
  resultStatus?: string;
}

/**
 * Shown when the API cannot be reached at all. There is deliberately no demo
 * data: a fabricated polling unit that looks real is worse than an honest
 * outage, because an operator cannot tell the two apart.
 */
export { SERVER_OFFLINE_MESSAGE };

type RawUnit = Record<string, any>;

function toCoord(value: any): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function transformUnit(unit: RawUnit, fallbackWardId?: string | null): PollingUnit {
  // Endpoints differ: some return top-level latitude/longitude, others nest them
  // under a `location` object. Accept either, and coerce strings (DECIMAL) to
  // numbers so Mapbox gets valid coordinates.
  const lat = toCoord(unit.latitude) ?? toCoord(unit.location?.latitude);
  const lng = toCoord(unit.longitude) ?? toCoord(unit.location?.longitude);
  const hasLocation = lat !== undefined && lng !== undefined;
  return {
    id: unit.id,
    name: unit.name,
    code: unit.code || `PU-${String(unit.id).slice(0, 4)}`,
    registeredVoters: unit.registeredVoters || 0,
    agentName: unit.agentName || unit.agent?.name || 'Unassigned',
    agentId: unit.agentId || unit.agent?.id,
    agentStatus: unit.agentStatus || unit.agent?.status || 'Offline',
    location: hasLocation ? { latitude: lat!, longitude: lng! } : { latitude: 0, longitude: 0 },
    wardId: unit.wardId || fallbackWardId || undefined,
    wardName: unit.wardName || unit.ward?.name,
    zoneId: unit.zoneId || unit.zone?.id,
    zoneName: unit.zoneName || unit.zone?.name,
    resultStatus: unit.resultStatus || 'Not Submitted',
  };
}

function extractUnits(data: any): RawUnit[] | null {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.data)) return data.data;
  if (data && Array.isArray(data.pollingUnits)) return data.pollingUnits;
  return null;
}

export function usePollingUnits(options?: {
  autoRefresh?: boolean;
  refreshInterval?: number;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [pollingUnits, setPollingUnits] = useState<PollingUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPollingUnits = useCallback(async (showToastMessage = false) => {
    if (!user) return;

    try {
      // Only a manual refresh flips the spinner. The initial mount already starts
      // with loading=true; a background poll must not re-enter the full-page
      // loading state or the page flashes back to the loader every interval.
      if (showToastMessage) {
        setRefreshing(true);
      }
      setError(null);

      const token = localStorage.getItem('authToken');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const scopeBase = scopeApiBase(resolveAdminScope(user));
      const role = String(user.role || '');

      let url = '';
      if (role === 'System Admin' || role === 'system_admin') {
        url = `${API_BASE_URL}/admin/polling-units`;
      } else if (role === 'Situation Room Admin' || role === 'situation_room') {
        url = `${API_BASE_URL}/admin/situation/polling-units`;
      } else if (scopeBase) {
        url = `${API_BASE_URL}${scopeBase}/polling-units`;
      } else if (role === 'Ward Admin' || role === 'LGA Admin' || role === 'ward_admin' || role === 'lga_admin') {
        url = `${API_BASE_URL}/admin/my-wards/polling-units`;
      } else {
        throw new Error('No scope found for user');
      }

      const response = await fetch(url, {
        headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
      });

      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      const data = await response.json();
      const units = extractUnits(data);
      if (units === null) {
        throw new Error('Unexpected response from the server');
      }

      const transformed = units.map((unit) => transformUnit(unit, user.wardId));
      setPollingUnits(transformed);
      setError(null);

      if (showToastMessage) {
        toast({
          title: 'Success',
          description: `Loaded ${transformed.length} polling units`,
        });
      }
    } catch (err) {
      // Every failure is surfaced plainly. We never substitute sample data, so
      // an unreachable server reads as an outage rather than as an empty ward.
      const isOffline = isNetworkError(err);
      const message = isOffline ? SERVER_OFFLINE_MESSAGE : 'Failed to load polling units';
      console.error('Error fetching polling units:', err);
      setPollingUnits([]);
      setError(message);

      if (showToastMessage) {
        toast({
          title: isOffline ? 'Server Offline' : 'Error',
          description: message,
          variant: 'destructive',
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, toast]);

  useEffect(() => {
    fetchPollingUnits();

    if (options?.autoRefresh) {
      const interval = setInterval(() => {
        fetchPollingUnits(false);
      }, options.refreshInterval || 30000);

      return () => clearInterval(interval);
    }
  }, [fetchPollingUnits, options?.autoRefresh, options?.refreshInterval]);

  return {
    pollingUnits,
    loading,
    refreshing,
    error,
    refreshPollingUnits: (showToast = false) => fetchPollingUnits(showToast),
  };
}
