// app/admin/ward/[wardId]/incidents/page.tsx
"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import AdminHeader from '@/components/admin/AdminHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import {
  ArrowLeft,
  RefreshCw,
  Eye,
  Filter,
  Search,
  AlertTriangle,
  CheckCircle,
  Clock,
  XCircle,
  MoreVertical,
  Download,
  Loader2,
  List,
  MapPin,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/lib/auth-context';
import { apiClient } from '@/lib/api/client';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL, RAW_FETCH } from '@/lib/config';
import mapboxgl from 'mapbox-gl';
// @ts-ignore
import 'mapbox-gl/dist/mapbox-gl.css';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';

interface Incident {
  id: string;
  type: string;
  description?: string;
  pollingUnitId?: string;
  pollingUnitName: string;
  wardId?: string;
  wardName?: string;
  reporterId?: string;
  reporterName: string;
  severity: string;
  status: string;
  time: string;
  images?: string[];
  mediaUrl?: string;
  createdAt?: string;
  updatedAt?: string;
  reviewComment?: string;
  latitude?: number | null;
  longitude?: number | null;
}

const MAP_STYLES = {
  street: 'mapbox://styles/mapbox/streets-v12',
  satellite: 'mapbox://styles/mapbox/satellite-streets-v12',
  terrain: 'mapbox://styles/mapbox/outdoors-v12',
  dark: 'mapbox://styles/mapbox/dark-v11',
} as const;
type MapStyleKey = keyof typeof MAP_STYLES;

function IncidentMap({ incidents, boundaryGeoJson }: { incidents: Incident[]; boundaryGeoJson?: any }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [styleKey, setStyleKey] = useState<MapStyleKey>('street');
  const [showBoundary, setShowBoundary] = useState(true);
  const points = useMemo(() => incidents.filter((i) => Number.isFinite(Number(i.latitude)) && Number.isFinite(Number(i.longitude)) && (Number(i.latitude) !== 0 || Number(i.longitude) !== 0)), [incidents]);

  const drawBoundary = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.getLayer('ward-boundary-line')) map.removeLayer('ward-boundary-line');
    if (map.getLayer('ward-boundary-fill')) map.removeLayer('ward-boundary-fill');
    if (map.getSource('ward-boundary')) map.removeSource('ward-boundary');
    if (!showBoundary || !boundaryGeoJson) return;
    map.addSource('ward-boundary', { type: 'geojson', data: boundaryGeoJson });
    map.addLayer({ id: 'ward-boundary-fill', type: 'fill', source: 'ward-boundary', paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.12 } });
    map.addLayer({ id: 'ward-boundary-line', type: 'line', source: 'ward-boundary', paint: { 'line-color': '#1d4ed8', 'line-width': 3 } });
  }, [boundaryGeoJson, showBoundary]);

  const drawMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];
    if (points.length === 0) return;
    const bounds = new mapboxgl.LngLatBounds();
    points.forEach((incident) => {
      const lat = Number(incident.latitude); const lng = Number(incident.longitude);
      const color = incident.severity?.toLowerCase() === 'critical' ? '#dc2626' : incident.severity?.toLowerCase() === 'high' ? '#ea580c' : incident.severity?.toLowerCase() === 'medium' ? '#ca8a04' : '#2563eb';
      const el = document.createElement('div');
      el.style.width = '18px'; el.style.height = '18px'; el.style.borderRadius = '50%'; el.style.background = color; el.style.border = '3px solid white'; el.style.boxShadow = '0 2px 6px rgba(0,0,0,.35)';
      const popup = new mapboxgl.Popup({ offset: 18 }).setHTML(`<div style="padding:8px;min-width:200px"><div style="font-weight:700;margin-bottom:4px">${incident.type || 'Incident'}</div><div style="font-size:12px;color:#555"><div><strong>Status:</strong> ${incident.status || 'Unknown'}</div><div><strong>Severity:</strong> ${incident.severity || 'Unknown'}</div><div><strong>PU:</strong> ${incident.pollingUnitName || 'Unknown'}</div><div><strong>Reporter:</strong> ${incident.reporterName || 'Unknown'}</div></div></div>`);
      const marker = new mapboxgl.Marker(el).setLngLat([lng, lat]).setPopup(popup).addTo(map);
      markersRef.current.push(marker);
      bounds.extend([lng, lat]);
    });
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 50, maxZoom: 15, duration: 500 });
  }, [points]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    if (!MAPBOX_TOKEN) { setMapError('Mapbox token not configured.'); return; }
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const map = new mapboxgl.Map({ container: containerRef.current, style: MAP_STYLES[styleKey], center: [7.0336, 5.4836], zoom: 10 });
    map.addControl(new mapboxgl.NavigationControl(), 'top-right');
    map.on('load', () => setMapReady(true));
    mapRef.current = map;
    return () => { markersRef.current.forEach(m => m.remove()); markersRef.current = []; map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => { if (mapReady) { drawBoundary(); drawMarkers(); } }, [mapReady, drawBoundary, drawMarkers]);

  const handleStyleChange = (next: MapStyleKey) => {
    const map = mapRef.current;
    if (!map) return;
    setStyleKey(next);
    map.setStyle(MAP_STYLES[next]);
    map.once('idle', () => { drawBoundary(); drawMarkers(); });
  };

  if (mapError) return <div className="p-4 text-sm text-red-600 bg-red-50 rounded-lg">{mapError}</div>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {(['street', 'satellite', 'terrain', 'dark'] as MapStyleKey[]).map((s) => (
          <Button key={s} variant={styleKey === s ? 'default' : 'outline'} size="sm" onClick={() => handleStyleChange(s)}>
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Layers:</span>
        <Button variant="outline" size="sm" onClick={() => setShowBoundary(v => !v)} className={showBoundary && boundaryGeoJson ? 'ring-2 ring-blue-500 bg-blue-50' : ''} disabled={!boundaryGeoJson}>
          <span className="w-2 h-2 rounded-sm mr-1.5 inline-block border-2 border-blue-600 bg-blue-300/40" />
          LGA Boundary
        </Button>
      </div>
      <div className="text-sm text-muted-foreground">{points.length} of {incidents.length} incidents have map coordinates.</div>
      <div ref={containerRef} className="w-full rounded-lg border" style={{ height: '420px' }} />
      {points.length === 0 && <p className="text-sm text-muted-foreground">No incident coordinates available for the current filter.</p>}
    </div>
  );
}

export default function WardIncidentsPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const wardId = params.wardId as string;

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterSeverity, setFilterSeverity] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [isUpdateDialogOpen, setIsUpdateDialogOpen] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<'Investigating' | 'Resolved'>('Investigating');
  const [updateComment, setUpdateComment] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [wardName, setWardName] = useState<string>('');
  const [wardBoundary, setWardBoundary] = useState<any>(null);


  // Fetch incidents
  const fetchIncidents = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    try {
      const token = localStorage.getItem('authToken');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      // Fetch incidents for this ward
      const response = await fetch(`${API_BASE_URL}/admin/ward/${wardId}/incidents`, {
        headers: withTenantHeaders({
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        })
      });

      if (!response.ok) {
        throw new Error('Failed to fetch incidents');
      }

      const data = await response.json();
      const list = Array.isArray(data) ? data : (data?.incidents || data?.data || []);
      setIncidents(list);

      // Also fetch ward name
      const wardResponse = await fetch(`${API_BASE_URL}/admin/wards/${wardId}`, {
        headers: withTenantHeaders({
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        })
      });

      let lgaId: string | undefined;
      if (wardResponse.ok) {
        const wardData = await wardResponse.json();
        const w = wardData?.data || wardData;
        setWardName(w?.name || '');
        lgaId = w?.lgaId;
      }

      if (lgaId) {
        try {
          const bRes = await RAW_FETCH(`${API_BASE_URL}/admin/boundaries/lga/${lgaId}`, {
            headers: withTenantHeaders({ 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' })
          });
          if (bRes.ok) {
            const b = await bRes.json();
            if (b?.exists !== false && b?.geojson) setWardBoundary(b.geojson);
          }
        } catch {}
      }
    } catch (error) {
      console.error('Error fetching incidents:', error);
      toast({
        title: "Error",
        description: "Failed to load incidents",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [wardId, toast]);

  // Initial load
  useEffect(() => {
    if (wardId) {
      fetchIncidents(true);
    }
  }, [wardId, fetchIncidents]);

  // Handle refresh
  const handleRefresh = () => {
    fetchIncidents(false);
  };

  // Handle update incident status
  const handleUpdateIncident = async () => {
    if (!selectedIncident) return;

    setIsUpdating(true);

    try {
      const token = localStorage.getItem('authToken');
      
      const response = await fetch(`${API_BASE_URL}/admin/incidents/${selectedIncident.id}/status`, {
        method: 'PATCH',
        headers: withTenantHeaders({
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        }),
        body: JSON.stringify({
          status: updateStatus,
          reviewComment: updateComment
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update incident');
      }

      toast({
        title: "Success",
        description: `Incident marked as ${updateStatus}`,
      });

      setIsUpdateDialogOpen(false);
      setUpdateComment('');
      setSelectedIncident(null);
      
      // Refresh the list
      await fetchIncidents(false);
    } catch (error) {
      console.error('Error updating incident:', error);
      toast({
        title: "Error",
        description: "Failed to update incident",
        variant: "destructive",
      });
    } finally {
      setIsUpdating(false);
    }
  };

  // Get action button based on status
  const getActionButton = (incident: Incident) => {
    switch (incident.status?.toLowerCase()) {
      case 'pending':
        return {
          label: 'Investigate',
          icon: <AlertTriangle className="h-4 w-4 mr-1" />,
          nextStatus: 'Investigating' as const,
          className: 'text-blue-600 hover:text-blue-700'
        };
      case 'investigating':
        return {
          label: 'Resolve',
          icon: <CheckCircle className="h-4 w-4 mr-1" />,
          nextStatus: 'Resolved' as const,
          className: 'text-green-600 hover:text-green-700'
        };
      default:
        return null;
    }
  };

  // Get severity badge
  const getSeverityBadge = (severity: string) => {
    const colors: Record<string, string> = {
      'critical': 'bg-red-100 text-red-800 border-red-200',
      'high': 'bg-orange-100 text-orange-800 border-orange-200',
      'medium': 'bg-yellow-100 text-yellow-800 border-yellow-200',
      'low': 'bg-blue-100 text-blue-800 border-blue-200',
    };
    const color = colors[severity?.toLowerCase()] || 'bg-gray-100 text-gray-800 border-gray-200';
    return <Badge className={color}>{severity}</Badge>;
  };

  // Get status badge
  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      'pending': 'bg-yellow-100 text-yellow-800 border-yellow-200',
      'investigating': 'bg-blue-100 text-blue-800 border-blue-200',
      'resolved': 'bg-green-100 text-green-800 border-green-200',
      'rejected': 'bg-red-100 text-red-800 border-red-200',
    };
    const color = colors[status?.toLowerCase()] || 'bg-gray-100 text-gray-800 border-gray-200';
    return <Badge className={color}>{status}</Badge>;
  };

  // Get severity color
  const getSeverityColor = (severity: string): string => {
    const colors: Record<string, string> = {
      'critical': 'bg-red-100 text-red-800',
      'high': 'bg-orange-100 text-orange-800',
      'medium': 'bg-yellow-100 text-yellow-800',
      'low': 'bg-blue-100 text-blue-800',
    };
    return colors[severity?.toLowerCase()] || 'bg-gray-100 text-gray-800';
  };

  // Get status color
  const getStatusColor = (status: string): string => {
    const colors: Record<string, string> = {
      'pending': 'bg-yellow-100 text-yellow-800',
      'investigating': 'bg-blue-100 text-blue-800',
      'resolved': 'bg-green-100 text-green-800',
      'rejected': 'bg-red-100 text-red-800',
    };
    return colors[status?.toLowerCase()] || 'bg-gray-100 text-gray-800';
  };

  // Format time
  const formatTime = (time: string) => {
    if (!time) return 'Unknown';
    try {
      const date = new Date(time);
      if (isNaN(date.getTime())) return time;
      return date.toLocaleString();
    } catch {
      return time;
    }
  };

  // Get polling unit name
  const getPollingUnitName = (incident: Incident): string => {
    return incident.pollingUnitName || incident.pollingUnitId || 'Unknown';
  };

  // Get reporter name
  const getReporterName = (incident: Incident): string => {
    return incident.reporterName || incident.reporterId || 'Unknown';
  };

  // Filter incidents
  const filteredIncidents = incidents.filter(incident => {
    const matchesSearch =
      incident.type?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      getPollingUnitName(incident).toLowerCase().includes(searchTerm.toLowerCase()) ||
      getReporterName(incident).toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = filterStatus === 'all' || incident.status?.toLowerCase() === filterStatus.toLowerCase();
    const matchesSeverity = filterSeverity === 'all' || incident.severity?.toLowerCase() === filterSeverity.toLowerCase();

    return matchesSearch && matchesStatus && matchesSeverity;
  });

  // Stats
  const stats = {
    total: incidents.length,
    pending: incidents.filter(i => i.status?.toLowerCase() === 'pending').length,
    investigating: incidents.filter(i => i.status?.toLowerCase() === 'investigating').length,
    resolved: incidents.filter(i => i.status?.toLowerCase() === 'resolved').length,
    critical: incidents.filter(i => i.severity?.toLowerCase() === 'critical').length,
  };

  // Clear filters
  const clearFilters = () => {
    setSearchTerm('');
    setFilterStatus('all');
    setFilterSeverity('all');
  };

  // Loading skeleton
  if (loading) {
    return (
      <div className="flex flex-col min-h-screen">
        <AdminHeader 
          title="Ward Incidents" 
          subtitle="Loading incidents..."
        />
        <div className="flex-1 p-4 md:p-6 space-y-6">
          <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-24" />
            <Skeleton className="h-10 flex-1" />
          </div>
          <div className="grid gap-4 md:grid-cols-4">
            {[1,2,3,4].map(i => (
              <Skeleton key={i} className="h-24 rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-lg" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen">
      <AdminHeader 
        title="Ward Incidents" 
        subtitle={`Viewing incidents for ${wardName || 'Ward'}`}
        actions={
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
        }
      />
      
      <div className="flex-1 p-4 md:p-6 space-y-6">
        {/* Back Button */}
        <div className="flex items-center gap-4">
          <Link href={`/admin/ward/${wardId}`}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Ward
            </Button>
          </Link>
          <div className="flex-1" />
          <Button variant="outline" size="sm" onClick={() => router.push(`/admin/ward/${wardId}/incidents/export`)}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Incidents</p>
                  <p className="text-2xl font-bold">{stats.total}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center">
                  <AlertTriangle className="h-5 w-5 text-gray-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-yellow-200 bg-yellow-50/50">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Pending</p>
                  <p className="text-2xl font-bold text-yellow-600">{stats.pending}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-yellow-100 flex items-center justify-center">
                  <Clock className="h-5 w-5 text-yellow-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-blue-200 bg-blue-50/50">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Investigating</p>
                  <p className="text-2xl font-bold text-blue-600">{stats.investigating}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                  <AlertTriangle className="h-5 w-5 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-red-200 bg-red-50/50">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Critical</p>
                  <p className="text-2xl font-bold text-red-600">{stats.critical}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search and Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search incidents by type, polling unit, or reporter..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setShowFilters(!showFilters)}
              className="flex items-center gap-1"
            >
              <Filter className="h-4 w-4" />
              Filters
            </Button>
            {(filterStatus !== 'all' || filterSeverity !== 'all' || searchTerm) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="text-muted-foreground"
              >
                Clear filters
              </Button>
            )}
          </div>
        </div>

        {/* Filter Panel */}
        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-muted rounded-lg">
            <div>
              <Label className="text-xs text-muted-foreground">Status</Label>
              <select
                className="w-full mt-1 px-3 py-2 bg-background border rounded-md text-sm"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="investigating">Investigating</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Severity</Label>
              <select
                className="w-full mt-1 px-3 py-2 bg-background border rounded-md text-sm"
                value={filterSeverity}
                onChange={(e) => setFilterSeverity(e.target.value)}
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
        )}

        {/* Incidents */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Incident Reports</CardTitle>
              <div className="text-sm text-muted-foreground">
                Showing {filteredIncidents.length} of {incidents.length} incidents
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="list" className="w-full">
              <TabsList className="mb-4">
                <TabsTrigger value="list" className="gap-1.5"><List className="h-4 w-4" />List</TabsTrigger>
                <TabsTrigger value="map" className="gap-1.5"><MapPin className="h-4 w-4" />Map</TabsTrigger>
              </TabsList>
              <TabsContent value="map">
                <IncidentMap incidents={filteredIncidents} boundaryGeoJson={wardBoundary} />
              </TabsContent>
              <TabsContent value="list">
            {incidents.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <AlertTriangle className="h-12 w-12 mx-auto mb-3 opacity-20" />
                <p>No incidents reported</p>
              </div>
            ) : filteredIncidents.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p>No incidents match your filters</p>
                <Button variant="link" onClick={clearFilters} className="mt-2">
                  Clear filters
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      <TableHead>Polling Unit</TableHead>
                      <TableHead>Reporter</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredIncidents.map((incident) => {
                      const actionButton = getActionButton(incident);
                      const pollingUnitName = getPollingUnitName(incident);
                      const reporterName = getReporterName(incident);
                      
                      return (
                        <TableRow key={incident.id}>
                          <TableCell className="font-medium" data-label="Type">{incident.type}</TableCell>
                          <TableCell data-label="Polling Unit">{pollingUnitName}</TableCell>
                          <TableCell data-label="Reporter">{reporterName}</TableCell>
                          <TableCell data-label="Severity">{getSeverityBadge(incident.severity)}</TableCell>
                          <TableCell data-label="Status">{getStatusBadge(incident.status)}</TableCell>
                          <TableCell className="text-muted-foreground" data-label="Time">
                            {formatTime(incident.time)}
                          </TableCell>
                          <TableCell className="text-right" data-label="Actions">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setSelectedIncident(incident);
                                  setIsViewDialogOpen(true);
                                }}
                              >
                                <Eye className="h-4 w-4 mr-1" />
                                View
                              </Button>

                              {actionButton && incident.status?.toLowerCase() !== 'resolved' && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className={actionButton.className}
                                  onClick={() => {
                                    setSelectedIncident(incident);
                                    setUpdateStatus(actionButton.nextStatus);
                                    setIsUpdateDialogOpen(true);
                                  }}
                                >
                                  {actionButton.icon}
                                  {actionButton.label}
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      {/* View Incident Dialog */}
      <Dialog open={isViewDialogOpen && selectedIncident !== null} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Incident Details
            </DialogTitle>
            <DialogDescription>
              Reported from {selectedIncident && getPollingUnitName(selectedIncident)}
            </DialogDescription>
          </DialogHeader>
          
          <ScrollArea className="max-h-[60vh] pr-4">
            {selectedIncident && (
              <div className="space-y-4 py-4">
                {/* Type and Severity */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Type</Label>
                    <p className="font-medium">{selectedIncident.type}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Severity</Label>
                    {getSeverityBadge(selectedIncident.severity)}
                  </div>
                </div>

                {/* Status and Reporter */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Status</Label>
                    {getStatusBadge(selectedIncident.status)}
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Reported By</Label>
                    <p className="font-medium">{getReporterName(selectedIncident)}</p>
                  </div>
                </div>

                {/* Polling Unit */}
                <div>
                  <Label className="text-muted-foreground">Polling Unit</Label>
                  <p className="font-medium">{getPollingUnitName(selectedIncident)}</p>
                </div>

                {/* Description */}
                {selectedIncident.description && (
                  <div>
                    <Label className="text-muted-foreground">Description</Label>
                    <p className="text-sm mt-1 p-3 bg-muted rounded-lg whitespace-pre-wrap">
                      {selectedIncident.description}
                    </p>
                  </div>
                )}

                {/* Review Comment */}
                {selectedIncident.reviewComment && (
                  <div>
                    <Label className="text-muted-foreground">Review Comment</Label>
                    <p className="text-sm mt-1 p-3 bg-blue-50 rounded-lg whitespace-pre-wrap">
                      {selectedIncident.reviewComment}
                    </p>
                  </div>
                )}

                {/* Time */}
                <div>
                  <Label className="text-muted-foreground">Reported Time</Label>
                  <p className="text-sm text-muted-foreground">
                    {formatTime(selectedIncident.time)}
                  </p>
                </div>

                {/* Images if available */}
                {selectedIncident.images && selectedIncident.images.length > 0 && (
                  <div>
                    <Label className="text-muted-foreground">Evidence</Label>
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedIncident.images.map((image, index) => (
                        <div 
                          key={index} 
                          className="aspect-video bg-muted rounded-lg overflow-hidden cursor-pointer"
                          onClick={() => window.open(image, '_blank')}
                        >
                          <img 
                            src={image} 
                            alt={`Evidence ${index + 1}`} 
                            className="w-full h-full object-cover hover:opacity-90 transition-opacity"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </ScrollArea>

          <DialogFooter className="gap-2">
            {selectedIncident?.status?.toLowerCase() !== 'resolved' && (
              <Button 
                variant="default"
                onClick={() => {
                  setIsViewDialogOpen(false);
                  setUpdateStatus(selectedIncident?.status?.toLowerCase() === 'pending' ? 'Investigating' : 'Resolved');
                  setIsUpdateDialogOpen(true);
                }}
              >
                {selectedIncident?.status?.toLowerCase() === 'pending' ? (
                  <>
                    <AlertTriangle className="h-4 w-4 mr-2" />
                    Start Investigation
                  </>
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Resolve Incident
                  </>
                )}
              </Button>
            )}
            <Button variant="outline" onClick={() => setIsViewDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Update Incident Dialog */}
      <Dialog open={isUpdateDialogOpen && selectedIncident !== null} onOpenChange={setIsUpdateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {updateStatus === 'Investigating' ? 'Start Investigation' : 'Resolve Incident'}
            </DialogTitle>
            <DialogDescription>
              {selectedIncident?.type} at {selectedIncident && getPollingUnitName(selectedIncident)}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="comment">Review Comment</Label>
              <Textarea
                id="comment"
                placeholder={updateStatus === 'Investigating' ? 
                  "Add details about your investigation plan..." : 
                  "Add details about how this incident was resolved..."}
                value={updateComment}
                onChange={(e) => setUpdateComment(e.target.value)}
                rows={4}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsUpdateDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleUpdateIncident}
              disabled={isUpdating || !updateComment.trim()}
              className={updateStatus === 'Resolved' ? 'bg-green-600 hover:bg-green-700' : ''}
            >
              {isUpdating ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : updateStatus === 'Investigating' ? (
                <>
                  <AlertTriangle className="h-4 w-4 mr-2" />
                  Start Investigation
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Resolve Incident
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}