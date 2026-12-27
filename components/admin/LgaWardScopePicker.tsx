"use client";

import React, { useEffect, useId, useState } from 'react';
import { Label } from '@/components/ui/label';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';
import { apiClient } from '@/lib/api/client';

interface WardOption {
  id: string;
  name: string;
}

interface LgaWardScopePickerProps {
  lgaId?: string;
  allWards: boolean;
  assignedWardIds: string[];
  onChange: (next: { allWards: boolean; assignedWardIds: string[] }) => void;
  assignmentsEndpoint?: string;
  allowAllWards?: boolean;
}

export function LgaWardScopePicker({
  lgaId,
  allWards,
  assignedWardIds,
  onChange,
  assignmentsEndpoint = '/admin/lga-admin/assignments',
  allowAllWards = true,
}: LgaWardScopePickerProps) {
  const checkboxId = useId();
  const [availableWards, setAvailableWards] = useState<WardOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!lgaId) {
      setAvailableWards([]);
      setLoadError(null);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const token = apiClient.getAuthToken();
        const res = await fetch(`${API_BASE_URL}${assignmentsEndpoint}?lgaId=${encodeURIComponent(lgaId)}`, {
          headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || data.message || `Failed to load wards (${res.status})`);
        }
        const data = await res.json();
        if (!cancelled) setAvailableWards(data.availableWards || []);
      } catch (error: any) {
        console.error('Error fetching LGA wards:', error);
        if (!cancelled) {
          setAvailableWards([]);
          setLoadError(error?.message || 'Could not load wards for this LGA');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [lgaId, assignmentsEndpoint]);

  if (!lgaId) return null;

  const availableIds = new Set(availableWards.map((ward) => ward.id));
  const currentIds = availableWards.length
    ? assignedWardIds.filter((id) => availableIds.has(id))
    : assignedWardIds;
  const selectedSet = new Set(currentIds);

  const toggleWard = (wardId: string) => {
    const next = selectedSet.has(wardId)
      ? currentIds.filter((id) => id !== wardId)
      : [...currentIds, wardId];
    onChange({ allWards: false, assignedWardIds: next });
  };

  const validAssignedCount = currentIds.length;

  return (
    <div className="space-y-3 rounded-md border border-gray-200 bg-gray-50/60 p-3">
      {allowAllWards && (
        <div className="flex items-center gap-2">
          <input
            id={checkboxId}
            type="checkbox"
            checked={allWards}
            onChange={(e) => onChange({
              allWards: e.target.checked,
              assignedWardIds: [],
            })}
            className="h-4 w-4 rounded border-gray-300"
          />
          <Label htmlFor={checkboxId} className="cursor-pointer text-xs font-medium text-gray-700">
            Manage all wards in this LGA
          </Label>
        </div>
      )}

      {(!allowAllWards || !allWards) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {allowAllWards ? 'Selected wards' : 'Select wards'} {validAssignedCount > 0 ? `(${validAssignedCount} of ${availableWards.length})` : ''}
            </p>
            {availableWards.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onChange({ allWards: false, assignedWardIds: availableWards.map((ward) => ward.id) })}
                  className="text-blue-600 hover:text-blue-800 hover:underline"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ allWards: false, assignedWardIds: [] })}
                  className="text-gray-500 hover:text-gray-700 hover:underline"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Agents, polling units and results are limited to the wards selected here.
          </p>
          <div className="max-h-48 overflow-y-auto space-y-1 rounded border border-gray-200 bg-white p-2">
            {loading ? (
              <p className="text-xs text-muted-foreground">Loading wards...</p>
            ) : loadError ? (
              <p className="text-xs text-destructive">{loadError}</p>
            ) : availableWards.length === 0 ? (
              <p className="text-xs text-muted-foreground">No wards found for this LGA.</p>
            ) : availableWards.map((ward) => (
              <label key={ward.id} className="flex items-center gap-2 text-sm cursor-pointer rounded px-1 py-0.5 hover:bg-gray-50">
                <input
                  type="checkbox"
                  checked={selectedSet.has(ward.id)}
                  onChange={() => toggleWard(ward.id)}
                  className="h-3.5 w-3.5 rounded border-gray-300"
                />
                {ward.name}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
