"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/use-toast';
import AdminHeader from '@/components/admin/AdminHeader';
import { LgaWardScopePicker } from '@/components/admin/LgaWardScopePicker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';
import { apiClient } from '@/lib/api/client';

interface LgaOption {
  id: string;
  name: string;
}

interface AdminAssignment {
  id: string;
  name: string;
  email: string;
  role?: string;
  allWards: boolean;
  assignedWardIds: string[];
  wards: { id: string; name: string }[];
  availableWards: { id: string; name: string }[];
}

export default function StateLgaAdminsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [lgas, setLgas] = useState<LgaOption[]>([]);
  const [selectedLgaId, setSelectedLgaId] = useState('');
  const [admins, setAdmins] = useState<AdminAssignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  const fetchLgas = useCallback(async () => {
    try {
      const token = apiClient.getAuthToken();
      const query = user?.stateId ? `?stateId=${user.stateId}` : '';
      const res = await fetch(`${API_BASE_URL}/admin/lgas${query}`, {
        headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
      });
      if (res.ok) {
        const data = await res.json();
        setLgas(data.data || []);
      }
    } catch (error) {
      console.error('Error fetching LGAs:', error);
    }
  }, [user?.stateId]);

  const fetchAssignments = useCallback(async (lgaId: string) => {
    if (!lgaId) {
      setAdmins([]);
      return;
    }
    setLoading(true);
    try {
      const token = apiClient.getAuthToken();
      const res = await fetch(`${API_BASE_URL}/admin/lga-admin/assignments?lgaId=${lgaId}`, {
        headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
      });
      if (!res.ok) throw new Error('Failed to load LGA Admin assignments');
      const data = await res.json();
      setAdmins(data.admins || []);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      setAdmins([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { fetchLgas(); }, [fetchLgas]);
  useEffect(() => { fetchAssignments(selectedLgaId); }, [selectedLgaId, fetchAssignments]);

  const saveAssignment = async (admin: AdminAssignment, allWards: boolean, assignedWardIds: string[]) => {
    setSavingId(admin.id);
    try {
      const token = apiClient.getAuthToken();
      const res = await fetch(`${API_BASE_URL}/admin/lga-admin/assignments`, {
        method: 'PUT',
        headers: withTenantHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ adminId: admin.id, allWards, assignedWardIds }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save assignments');
      toast({ title: 'Saved', description: `Updated ward access for ${admin.name}.` });
      await fetchAssignments(selectedLgaId);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <AdminHeader
        title="LGA Admin Ward Assignments"
        subtitle="Control which wards each LGA Admin manages"
        hideNotifications={true}
      />

      <div className="flex-1 p-4 md:p-6 space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor="lgaFilter">LGA</Label>
          <select
            id="lgaFilter"
            className="w-full sm:w-72 px-3 py-2 bg-background border rounded-md"
            value={selectedLgaId}
            onChange={(e) => setSelectedLgaId(e.target.value)}
          >
            <option value="">Select an LGA...</option>
            {lgas.map((lga) => (
              <option key={lga.id} value={lga.id}>{lga.name}</option>
            ))}
          </select>
        </div>

        {!selectedLgaId && (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              Select an LGA to view and configure its admins.
            </CardContent>
          </Card>
        )}

        {loading && (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">Loading...</CardContent>
          </Card>
        )}

        {!loading && selectedLgaId && admins.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              No LGA Admins are assigned to this LGA yet. A System Admin can create them in User Management.
            </CardContent>
          </Card>
        )}

        {!loading && admins.map((admin) => (
          <AdminAssignmentCard
            key={admin.id}
            admin={admin}
            lgaId={selectedLgaId}
            saving={savingId === admin.id}
            onSave={saveAssignment}
          />
        ))}
      </div>
    </div>
  );
}

function AdminAssignmentCard({
  admin,
  lgaId,
  saving,
  onSave,
}: {
  admin: AdminAssignment;
  lgaId: string;
  saving: boolean;
  onSave: (admin: AdminAssignment, allWards: boolean, assignedWardIds: string[]) => Promise<void>;
}) {
  const isWardAdmin = admin.role === 'Ward Admin';
  const [allWards, setAllWards] = useState(isWardAdmin ? false : admin.allWards);
  const [assignedWardIds, setAssignedWardIds] = useState(
    isWardAdmin && admin.allWards ? admin.availableWards.map((ward) => ward.id) : admin.assignedWardIds
  );

  useEffect(() => {
    setAllWards(isWardAdmin ? false : admin.allWards);
    setAssignedWardIds(
      isWardAdmin && admin.allWards ? admin.availableWards.map((ward) => ward.id) : admin.assignedWardIds
    );
  }, [admin, isWardAdmin]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            {admin.name}
            <Badge variant="outline">{admin.email}</Badge>
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            {admin.role ? `${admin.role} • ` : ''}
            {admin.allWards
              ? `All ${admin.availableWards.length} wards`
              : `${admin.wards.length} of ${admin.availableWards.length} wards`}
          </p>
        </div>
        <Button
          size="sm"
          disabled={saving}
          onClick={() => onSave(admin, allWards, assignedWardIds)}
        >
          {saving ? 'Saving...' : 'Save Access'}
        </Button>
      </CardHeader>
      <CardContent>
        <LgaWardScopePicker
          lgaId={lgaId}
          allWards={admin.role === 'Ward Admin' ? false : allWards}
          assignedWardIds={assignedWardIds}
          allowAllWards={admin.role !== 'Ward Admin'}
          onChange={(next) => {
            setAllWards(admin.role === 'Ward Admin' ? false : next.allWards);
            setAssignedWardIds(next.assignedWardIds);
          }}
        />
      </CardContent>
    </Card>
  );
}
