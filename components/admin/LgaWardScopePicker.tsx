"use client";

import React, { useEffect, useId, useState } from 'react';
import { Label } from '@/components/ui/label';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';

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

  useEffect(() => {
    if (!lgaId) {
      setAvailableWards([]);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('authToken');
        const res = await fetch(`${API_BASE_URL}${assignmentsEndpoint}?lgaId=${lgaId}`, {
          headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          setAvailableWards(data.availableWards || []);
        }
      } catch (error) {
        console.error('Error fetching LGA wards:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [lgaId, assignmentsEndpoint]);

  if (!lgaId) return null;

  const toggleWard = (wardId: string) => {
    const current = availableWards.length
      ? assignedWardIds.filter((id) => availableWards.some((ward) => ward.id === id))
      : assignedWardIds;
    const next = current.includes(wardId)
      ? current.filter((id) => id !== wardId)
      : [...current, wardId];
    onChange({ allWards: false, assignedWardIds: next });
  };

  const validAssignedCount = availableWards.length
    ? assignedWardIds.filter((id) => availableWards.some((ward) => ward.id === id)).length
    : assignedWardIds.length;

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
            ) : availableWards.length === 0 ? (
              <p className="text-xs text-muted-foreground">No wards found for this LGA.</p>
            ) : availableWards.map((ward) => (
              <label key={ward.id} className="flex items-center gap-2 text-sm cursor-pointer rounded px-1 py-0.5 hover:bg-gray-50">
                <input
                  type="checkbox"
                  checked={assignedWardIds.includes(ward.id)}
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
