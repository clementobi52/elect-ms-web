"use client";

import React, { useEffect, useState } from 'react';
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
}

export function LgaWardScopePicker({ lgaId, allWards, assignedWardIds, onChange }: LgaWardScopePickerProps) {
  const [availableWards, setAvailableWards] = useState<WardOption[]>([]);

  useEffect(() => {
    if (!lgaId) {
      setAvailableWards([]);
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const token = localStorage.getItem('authToken');
        const res = await fetch(`${API_BASE_URL}/admin/lga-admin/assignments?lgaId=${lgaId}`, {
          headers: withTenantHeaders({ Authorization: `Bearer ${token}` }),
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          setAvailableWards(data.availableWards || []);
        }
      } catch (error) {
        console.error('Error fetching LGA wards:', error);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [lgaId]);

  if (!lgaId) return null;

  const toggleWard = (wardId: string) => {
    const next = assignedWardIds.includes(wardId)
      ? assignedWardIds.filter((id) => id !== wardId)
      : [...assignedWardIds, wardId];
    onChange({ allWards: false, assignedWardIds: next });
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex items-center gap-2">
        <input
          id="allLgaWards"
          type="checkbox"
          checked={allWards}
          onChange={(e) => onChange({
            allWards: e.target.checked,
            assignedWardIds: e.target.checked ? [] : assignedWardIds,
          })}
        />
        <Label htmlFor="allLgaWards" className="cursor-pointer">
          Manage all wards in this LGA
        </Label>
      </div>

      {!allWards && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Select the wards this LGA Admin can access. Agents and results are limited to these wards.
          </p>
          <div className="max-h-48 overflow-y-auto space-y-1">
            {availableWards.length === 0 ? (
              <p className="text-sm text-muted-foreground">No wards found for this LGA.</p>
            ) : availableWards.map((ward) => (
              <label key={ward.id} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignedWardIds.includes(ward.id)}
                  onChange={() => toggleWard(ward.id)}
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
