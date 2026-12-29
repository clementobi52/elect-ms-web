"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AdminHeader from "@/components/admin/AdminHeader";
import { useAuth } from "@/lib/auth-context";
import { pollingUnitsApi } from "@/lib/api/pollingUnits";
import { API_BASE_URL } from "@/lib/config";
import { withTenantHeaders } from "@/lib/tenant";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertCircle, ArrowLeft, Loader2, Save } from "lucide-react";

type FormState = {
  name: string;
  code: string;
  registeredVoters: string;
  latitude: string;
  longitude: string;
  address: string;
};

export default function EditPollingUnitPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const pollingUnitId = String(params?.id || "");

  const [form, setForm] = useState<FormState>({
    name: "",
    code: "",
    registeredVoters: "",
    latitude: "",
    longitude: "",
    address: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!pollingUnitId || !user) return;
      setLoading(true);
      setError(null);
      try {
        const token = localStorage.getItem("authToken");
        const res = await fetch(`${API_BASE_URL}/admin/polling-units/${pollingUnitId}`, {
          headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
        });
        if (!res.ok) throw new Error(`Failed to load polling unit (HTTP ${res.status})`);
        const data = await res.json();
        const pu = data.pollingUnit || data.data?.pollingUnit || data.data || data;
        if (cancelled) return;
        setForm({
          name: pu.name || "",
          code: pu.code || "",
          registeredVoters: pu.registeredVoters != null ? String(pu.registeredVoters) : "",
          latitude: pu.latitude != null ? String(pu.latitude) : "",
          longitude: pu.longitude != null ? String(pu.longitude) : "",
          address: pu.address || pu.locationText || "",
        });
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Failed to load polling unit");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [pollingUnitId, user]);

  const onChange = (key: keyof FormState, value: string) => setForm((p) => ({ ...p, [key]: value }));

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const lat = form.latitude.trim() === "" ? undefined : Number(form.latitude);
      const lng = form.longitude.trim() === "" ? undefined : Number(form.longitude);
      if ((lat === undefined) !== (lng === undefined) || (lat !== undefined && (!Number.isFinite(lat) || !Number.isFinite(lng)))) {
        throw new Error("Provide both latitude and longitude, or leave both empty.");
      }
      await pollingUnitsApi.updatePollingUnit(pollingUnitId, {
        name: form.name.trim() || undefined,
        code: form.code.trim() || undefined,
        registeredVoters: form.registeredVoters.trim() === "" ? undefined : Number(form.registeredVoters),
        latitude: lat,
        longitude: lng,
        address: form.address.trim() || undefined,
      });
      router.back();
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || "Failed to update polling unit");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <AdminHeader title="Edit Polling Unit" subtitle="Update polling unit details" />
      <div className="flex-1 p-4 sm:p-6 space-y-4">
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-2" />Back
        </Button>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-red-600" />
            <p className="text-red-600">{error}</p>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Polling Unit Details</CardTitle>
            <CardDescription>Edit name, code, voters, and location.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading...</div>
            ) : (
              <div className="grid gap-4 max-w-2xl">
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" value={form.name} onChange={(e) => onChange("name", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="code">Code</Label>
                  <Input id="code" value={form.code} onChange={(e) => onChange("code", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="registeredVoters">Registered Voters</Label>
                  <Input id="registeredVoters" type="number" min="0" value={form.registeredVoters} onChange={(e) => onChange("registeredVoters", e.target.value)} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="latitude">Latitude</Label>
                    <Input id="latitude" value={form.latitude} onChange={(e) => onChange("latitude", e.target.value)} placeholder="e.g. 7.3775" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="longitude">Longitude</Label>
                    <Input id="longitude" value={form.longitude} onChange={(e) => onChange("longitude", e.target.value)} placeholder="e.g. 3.9470" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">Address / Location Text</Label>
                  <Input id="address" value={form.address} onChange={(e) => onChange("address", e.target.value)} />
                </div>
                <div className="flex justify-end">
                  <Button onClick={handleSave} disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                    Save Changes
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
