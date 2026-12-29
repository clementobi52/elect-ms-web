"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AdminHeader from "@/components/admin/AdminHeader";
import { useAuth } from "@/lib/auth-context";
import { useAdminScope } from "@/hooks/useAdminScope";
import { agentsApi, type Agent } from "@/lib/api/agents";
import { pollingUnitsApi, type PollingUnit } from "@/lib/api/pollingUnits";
import { API_BASE_URL } from "@/lib/config";
import { withTenantHeaders } from "@/lib/tenant";
import { collectAllPages } from "@/lib/api/paginate";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, ArrowLeft, Loader2, UserCheck } from "lucide-react";

export default function AssignAgentToPollingUnitPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { scope } = useAdminScope();
  const pollingUnitId = String(params?.id || "");

  const [pollingUnit, setPollingUnit] = useState<PollingUnit | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [search, setSearch] = useState("");
  const [selectedAgentId, setSelectedAgentId] = useState("");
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
        const puRes = await fetch(`${API_BASE_URL}/admin/polling-units/${pollingUnitId}`, {
          headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
        });
        if (!puRes.ok) throw new Error(`Failed to load polling unit (HTTP ${puRes.status})`);
        const puData = await puRes.json();
        const pu = puData.pollingUnit || puData.data?.pollingUnit || puData.data || puData;

        const role = String(user.role || "");
        let agentList: Agent[] = [];
        if (role === "System Admin" || role === "Situation Room Admin" || role === "system_admin" || role === "situation_room") {
          const res = await agentsApi.getAllAgents();
          agentList = res.agents || [];
        } else if (scope?.id) {
          agentList = await collectAllPages(async (page, limit) => {
            const res = await agentsApi.getAgentsByZone(scope.id, scope.kind, page, limit);
            return { items: res.agents || [], totalPages: res.pagination?.totalPages || 1 };
          });
        } else if (role === "Ward Admin" || role === "LGA Admin" || role === "ward_admin" || role === "lga_admin") {
          const res = await fetch(`${API_BASE_URL}/admin/my-wards/agents`, {
            headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
          });
          const data = await res.json().catch(() => ({}));
          agentList = Array.isArray(data) ? data : (data.agents || data.data || []);
        } else {
          const res = await agentsApi.getAgents();
          agentList = res.agents || [];
        }

        if (cancelled) return;
        setPollingUnit({
          id: pu.id,
          name: pu.name,
          code: pu.code || `PU-${String(pu.id).slice(0, 8)}`,
          registeredVoters: pu.registeredVoters || 0,
          wardId: pu.wardId,
          wardName: pu.ward?.name || pu.wardName,
          zoneId: pu.ward?.zoneId || pu.zoneId,
          zoneName: pu.ward?.zone?.name || pu.zoneName,
          agentId: pu.agent?.id || pu.agentId,
          agentName: pu.agent?.name || pu.agentName,
          agentStatus: pu.agentStatus || "Unassigned",
          resultStatus: pu.resultStatus || "Not Submitted",
          location: pu.latitude != null && pu.longitude != null ? { latitude: Number(pu.latitude), longitude: Number(pu.longitude) } : undefined,
        });
        setAgents(agentList);
        const currentAgentId = pu.agent?.id || pu.agentId;
        if (currentAgentId) setSelectedAgentId(currentAgentId);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Failed to load assignment data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [pollingUnitId, user, scope?.id, scope?.kind]);

  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter((a) =>
      [a.name, a.email, a.pollingUnitName, a.wardName].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [agents, search]);

  const handleAssign = async () => {
    if (!selectedAgentId) return;
    setSaving(true);
    setError(null);
    try {
      await agentsApi.assignPollingUnit(selectedAgentId, pollingUnitId);
      router.back();
    } catch (e: any) {
      setError(e?.message || "Failed to assign agent");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <AdminHeader title="Assign Agent" subtitle={pollingUnit ? `Polling unit: ${pollingUnit.name}` : "Assign an agent to a polling unit"} />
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
            <CardTitle>Polling Unit</CardTitle>
            <CardDescription>Select an agent to assign to this polling unit.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading...</div>
            ) : (
              <>
                <div className="rounded-md border p-3 text-sm">
                  <div className="font-medium">{pollingUnit?.name || "Unknown polling unit"}</div>
                  <div className="text-muted-foreground">{pollingUnit?.code || pollingUnitId}</div>
                  {pollingUnit?.wardName && <div className="text-muted-foreground">Ward: {pollingUnit.wardName}</div>}
                  {pollingUnit?.agentName && <div className="mt-1">Current agent: <span className="font-medium">{pollingUnit.agentName}</span></div>}
                </div>

                <Input
                  placeholder="Search agents by name, email, polling unit..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />

                <div className="max-h-[420px] overflow-auto rounded-md border">
                  {filteredAgents.length === 0 ? (
                    <div className="p-4 text-sm text-muted-foreground">No agents found.</div>
                  ) : (
                    <div className="divide-y">
                      {filteredAgents.map((agent) => {
                        const selected = selectedAgentId === agent.id;
                        return (
                          <button
                            key={agent.id}
                            type="button"
                            onClick={() => setSelectedAgentId(agent.id)}
                            className={`w-full text-left p-3 hover:bg-muted/50 ${selected ? "bg-muted" : ""}`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="font-medium">{agent.name}</div>
                                <div className="text-xs text-muted-foreground">{agent.email}</div>
                                <div className="text-xs text-muted-foreground">
                                  {agent.pollingUnitName ? `Current PU: ${agent.pollingUnitName}` : "Unassigned"}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge variant={agent.status === "Online" ? "default" : "secondary"}>{agent.status || "Offline"}</Badge>
                                {selected && <Badge className="bg-green-600 text-white">Selected</Badge>}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button onClick={handleAssign} disabled={!selectedAgentId || saving}>
                    {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <UserCheck className="h-4 w-4 mr-2" />}
                    Assign Agent
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
