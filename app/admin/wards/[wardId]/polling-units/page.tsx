// app/admin/wards/[wardId]/polling-units/page.tsx
"use client";

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import AdminHeader from '@/components/admin/AdminHeader';
import { PollingUnitsTable } from '@/components/admin/shared/PollingUnitsTable';
import { PollingUnitsMap } from '@/components/admin/shared/PollingUnitsMap';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertCircle, List, MapPin } from 'lucide-react';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';

type RawUnit = Record<string, any>;

function toCoord(value: any): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function transformUnit(unit: RawUnit, fallbackWardId?: string): any {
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
    wardId: unit.wardId || fallbackWardId,
    wardName: unit.wardName || unit.ward?.name,
    zoneId: unit.zoneId || unit.zone?.id,
    zoneName: unit.zoneName || unit.zone?.name,
    resultStatus: unit.resultStatus || 'Not Submitted',
  };
}

export default function WardPollingUnitsByIdPage() {
  const params = useParams();
  const wardId = params.wardId as string;
  const [wardName, setWardName] = useState('Ward');
  const [pollingUnits, setPollingUnits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async (showRefreshing = false) => {
    if (!wardId) return;
    if (showRefreshing) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('authToken');
      if (!token) throw new Error('No authentication token found');
      const headers = withTenantHeaders({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });

      const [wardRes, unitsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/admin/wards/${wardId}`, { headers }),
        fetch(`${API_BASE_URL}/admin/ward/${wardId}/polling-units`, { headers }),
      ]);

      if (wardRes.ok) {
        const ward = await wardRes.json();
        setWardName(ward?.name || ward?.ward?.name || 'Ward');
      }

      if (!unitsRes.ok) {
        const body = await unitsRes.json().catch(() => ({}));
        throw new Error(body?.message || `Request failed with status ${unitsRes.status}`);
      }

      const data = await unitsRes.json();
      const units = Array.isArray(data) ? data : (data?.data || data?.pollingUnits || []);
      setPollingUnits(units.map((u: RawUnit) => transformUnit(u, wardId)));
    } catch (e: any) {
      console.error('Error fetching ward polling units:', e);
      setError(e?.message || 'Failed to load polling units');
      setPollingUnits([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [wardId]);

  useEffect(() => { fetchData(false); }, [fetchData]);

  return (
    <div className="flex flex-col min-h-screen">
      <AdminHeader
        title="Polling Units"
        subtitle={`Managing polling units in ${wardName}`}
      />
      <div className="flex-1 p-4 sm:p-6">
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-red-600" />
            <p className="text-red-600">{error}</p>
          </div>
        )}

        <Tabs defaultValue="list" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="list" className="gap-1.5">
              <List className="h-4 w-4" />
              List
            </TabsTrigger>
            <TabsTrigger value="map" className="gap-1.5">
              <MapPin className="h-4 w-4" />
              Map
            </TabsTrigger>
          </TabsList>

          <TabsContent value="list">
            <PollingUnitsTable
              pollingUnits={pollingUnits}
              loading={loading}
              onRefresh={() => fetchData(true)}
              showWard={false}
              showZone={false}
              role="ward"
            />
          </TabsContent>

          <TabsContent value="map">
            <PollingUnitsMap
              pollingUnits={pollingUnits}
              agents={[]}
              role="ward"
              height="calc(100vh - 320px)"
              refreshing={refreshing}
              onRefresh={() => fetchData(true)}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
