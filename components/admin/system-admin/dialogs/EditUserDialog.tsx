// components/admin/system-admin/dialogs/EditUserDialog.tsx

"use client";

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelectServer } from '@/components/ui/searchable-select-server';
import { 
  Loader2, 
  AlertTriangle, 
  Info, 
  CheckCircle, 
  User as UserIcon, 
  Mail, 
  Shield,
  MapPin,
  Building2,
  Map,
  Users,
  UserCog,
  Sparkles,
  AlertCircle,
  X,
} from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { searchPollingUnits, searchWards, searchZones, searchStates, searchLgas } from '@/lib/api/pollingUnits';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { User, Zone, Ward, PollingUnit } from '@/lib/types';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';
import { apiClient } from '@/lib/api/client';
import { LgaWardScopePicker } from '@/components/admin/LgaWardScopePicker';
import { getRoleOption, roleOptions } from './userRoleConfig';

interface EditUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User | null;
  zones: Zone[];
  wards: Ward[];
  pollingUnits: PollingUnit[];
  onSuccess: () => void;
  onRefresh: () => void;
}

const isLgaAllWards = (value: unknown) => value !== false && value !== 'false' && value !== 0;

const statusOptions = [
  { value: 'Active', label: 'Active', border: 'border-green-500', bg: 'bg-green-50', ring: 'ring-green-200', text: 'text-green-700' },
  { value: 'Inactive', label: 'Inactive', border: 'border-gray-400', bg: 'bg-gray-100', ring: 'ring-gray-200', text: 'text-gray-700' },
  { value: 'Pending', label: 'Pending', border: 'border-yellow-500', bg: 'bg-yellow-50', ring: 'ring-yellow-200', text: 'text-yellow-700' },
  { value: 'Suspended', label: 'Suspended', border: 'border-red-500', bg: 'bg-red-50', ring: 'ring-red-200', text: 'text-red-700' },
];

export const EditUserDialog: React.FC<EditUserDialogProps> = ({
  open,
  onOpenChange,
  user,
  zones,
  wards,
  pollingUnits,
  onSuccess,
  onRefresh,
}) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoDetectedWard, setAutoDetectedWard] = useState<{ id: string; name: string; zoneId?: string } | null>(null);
  const [autoDetectedZone, setAutoDetectedZone] = useState<{ id: string; name: string } | null>(null);
  const [isFetchingPollingUnit, setIsFetchingPollingUnit] = useState(false);
  const [selectedPollingUnitName, setSelectedPollingUnitName] = useState<string>('');
  const [selectedWardName, setSelectedWardName] = useState<string>('');
  const [isManualOverride, setIsManualOverride] = useState(false);
  // Cascade filters for the Role & Assignment section. They narrow where the
  // assignment picker searches: zone -> LGA -> ward -> polling unit. Orthogonal
  // to the assignment itself - choosing a polling unit still auto-detects its
  // ward and zone.
  const [filterZoneId, setFilterZoneId] = useState('');
  const [filterLgaId, setFilterLgaId] = useState('');
  const [filterWardId, setFilterWardId] = useState('');
  const [filterStateId, setFilterStateId] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    username: '',
    role: '',
    pollingUnitId: '',
    wardId: '',
    lgaId: '',
    stateId: '',
    zoneId: '',
    allLgaWards: true,
    assignedWardIds: [] as string[],
    status: 'Active',
  });

  // Populate form when user changes
  useEffect(() => {
    if (!open || !user) return;

    const pollingUnitName = user.pollingUnit?.name || '';
    setSelectedPollingUnitName(pollingUnitName);

    const wardName = user.ward?.name || '';
    setSelectedWardName(wardName);

    setFormData({
      name: user.name || '',
      email: user.email || '',
      username: user.username || '',
      role: user.role || '',
      pollingUnitId: user.pollingUnitId || '',
      wardId: user.wardId || '',
      lgaId: user.lgaId || '',
      stateId: user.stateId || '',
      zoneId: user.zoneId || '',
      allLgaWards: user.role === 'Ward Admin' ? false : isLgaAllWards(user.allLgaWards),
      assignedWardIds: isLgaAllWards(user.allLgaWards) ? [] : (user.assignedWardIds || []),
      status: user.status || 'Active',
    });

    if (user.ward) {
      setAutoDetectedWard({
        id: user.ward.id,
        name: user.ward.name,
        zoneId: user.ward.zoneId || undefined
      });
    }
    if (user.zone) {
      setAutoDetectedZone({
        id: user.zone.id,
        name: user.zone.name
      });
    }

    if (['LGA Admin', 'Ward Admin'].includes(user.role) && user.lgaId) {
      let cancelled = false;
      const endpoint = user.role === 'Ward Admin' ? '/admin/ward-admin/assignments' : '/admin/lga-admin/assignments';
      const loadAssignments = async () => {
        try {
          const token = apiClient.getAuthToken();
          const res = await fetch(
            `${API_BASE_URL}${endpoint}?adminId=${user.id}`,
            { headers: withTenantHeaders({ Authorization: `Bearer ${token}` }) }
          );
          if (res.ok && !cancelled) {
            const data = await res.json();
            const allWards = data.allWards !== false && data.allWards !== 'false';
            const isWardAdmin = user.role === 'Ward Admin';
            setFormData(prev => ({
              ...prev,
              allLgaWards: isWardAdmin ? false : allWards,
              assignedWardIds: allWards && isWardAdmin
                ? (data.availableWards || []).map((ward: { id: string }) => ward.id)
                : (allWards ? [] : (data.assignedWardIds || [])),
            }));
          }
        } catch (error) {
          console.error('Error fetching LGA Admin ward assignments:', error);
        }
      };
      loadAssignments();
      return () => { cancelled = true; };
    }
  }, [open, user]);

  // Reset form when dialog closes
  useEffect(() => {
    if (!open) {
      setError(null);
      setIsManualOverride(false);
      setSelectedWardName('');
      setFilterZoneId('');
      setFilterLgaId('');
      setFilterWardId('');
      setFilterStateId('');
    }
  }, [open]);

  const fetchPollingUnitDetails = async (pollingUnitId: string) => {
    if (!pollingUnitId) {
      setAutoDetectedWard(null);
      setAutoDetectedZone(null);
      setSelectedPollingUnitName('');
      return;
    }

    setIsFetchingPollingUnit(true);
    try {
      const token = apiClient.getAuthToken();
      
      const response = await fetch(
        `${API_BASE_URL}/admin/system/polling-units/${pollingUnitId}`,
        {
          headers: withTenantHeaders({
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        const pollingUnit = data.data || data;

        if (pollingUnit.name) {
          setSelectedPollingUnitName(pollingUnit.name);
        }

        if (pollingUnit.ward) {
          const ward = pollingUnit.ward;
          setAutoDetectedWard({
            id: ward.id,
            name: ward.name,
            zoneId: ward.zoneId || undefined
          });
          setFormData(prev => ({ ...prev, wardId: ward.id }));
          setIsManualOverride(false);
        } else {
          setAutoDetectedWard(null);
          setFormData(prev => ({ ...prev, wardId: '' }));
          setIsManualOverride(true);
        }

        let zone = pollingUnit.zone || pollingUnit.ward?.zone;
        if (zone) {
          setAutoDetectedZone({
            id: zone.id,
            name: zone.name
          });
          setFormData(prev => ({ ...prev, zoneId: zone.id }));
        } else {
          setAutoDetectedZone(null);
          setFormData(prev => ({ ...prev, zoneId: '' }));
          setIsManualOverride(true);
        }

        if (pollingUnit.ward && (pollingUnit.zone || pollingUnit.ward?.zone)) {
          const zoneName = pollingUnit.zone?.name || pollingUnit.ward?.zone?.name || 'Unknown Zone';
          toast({
            title: "✅ Auto-detected",
            description: `Ward: ${pollingUnit.ward.name}, Zone: ${zoneName}`,
          });
        } else if (pollingUnit.ward) {
          toast({
            title: "⚠️ Partial Detection",
            description: `Ward: ${pollingUnit.ward.name} (No state found)`,
            variant: "default",
          });
        }
      }
    } catch (error) {
      console.error('Error fetching polling unit details:', error);
    } finally {
      setIsFetchingPollingUnit(false);
    }
  };

  const handlePollingUnitChange = (value: string) => {
    setFormData(prev => ({ ...prev, pollingUnitId: value }));
    if (value) {
      fetchPollingUnitDetails(value);
    } else {
      setAutoDetectedWard(null);
      setAutoDetectedZone(null);
      setSelectedPollingUnitName('');
    }
  };

  const handleZoneFilterChange = (zoneId: string) => {
    setFilterZoneId(zoneId);
    setFilterLgaId('');
    setFilterWardId('');
    // A changed filter invalidates whatever was picked under the old one.
    setFormData(prev => ({ ...prev, pollingUnitId: '', wardId: '', zoneId: '' }));
    setAutoDetectedWard(null);
    setAutoDetectedZone(null);
    setSelectedPollingUnitName('');
    setIsManualOverride(false);
  };

  const handleLgaFilterChange = (lgaId: string) => {
    setFilterLgaId(lgaId);
    setFilterWardId('');
    setFormData(prev => ({ ...prev, pollingUnitId: '', wardId: '', zoneId: '' }));
    setAutoDetectedWard(null);
    setAutoDetectedZone(null);
    setSelectedPollingUnitName('');
    setIsManualOverride(false);
  };

  const handleWardFilterChange = (wardId: string) => {
    setFilterWardId(wardId);
    setFormData(prev => ({ ...prev, pollingUnitId: '', wardId: '', zoneId: '' }));
    setAutoDetectedWard(null);
    setAutoDetectedZone(null);
    setSelectedPollingUnitName('');
    setIsManualOverride(false);
  };

  // ✅ NEW: Handle ward selection for Ward Admin - auto-detect zone
  const handleWardChange = (wardId: string) => {
    setFormData(prev => ({ ...prev, wardId }));
    setSelectedWardName('');
    
    if (wardId) {
      // Find the selected ward
      const selectedWard = wards.find(w => w.id === wardId);
      if (selectedWard) {
        setSelectedWardName(selectedWard.name);
        
        // Auto-detect zone from ward
        if (selectedWard.zoneId) {
          const zone = zones.find(z => z.id === selectedWard.zoneId);
          if (zone) {
            setAutoDetectedZone({
              id: zone.id,
              name: zone.name
            });
            setFormData(prev => ({ ...prev, zoneId: zone.id }));
            toast({
              title: "✅ Zone Auto-detected",
              description: `Zone: ${zone.name}`,
            });
          }
        } else {
          setAutoDetectedZone(null);
          setFormData(prev => ({ ...prev, zoneId: '' }));
          toast({
            title: "⚠️ No Zone Found",
            description: "This ward is not assigned to any zone",
            variant: "default",
          });
        }
      }
    } else {
      setAutoDetectedZone(null);
      setFormData(prev => ({ ...prev, zoneId: '' }));
    }
  };

  const clearPollingUnit = () => {
    setFormData(prev => ({ ...prev, pollingUnitId: '' }));
    setSelectedPollingUnitName('');
    setAutoDetectedWard(null);
    setAutoDetectedZone(null);
  };

  const handleSubmit = async () => {
    try {
      setError(null);
      setLoading(true);

      if (!user) return;

      // Validation
      if (!formData.name.trim()) {
        setError('Name is required');
        return;
      }
      if (!formData.email.trim()) {
        setError('Email is required');
        return;
      }
      if (!formData.role) {
        setError('Please select a role');
        return;
      }

      if (formData.role === 'Polling Agent' && !formData.pollingUnitId) {
        setError('Please select a polling unit');
        return;
      }
      if (formData.role === 'Ward Admin') {
        if (!formData.lgaId) {
          setError('Please select an LGA');
          return;
        }
        if (formData.assignedWardIds.length === 0) {
          setError('Select at least one ward for this Ward Admin');
          return;
        }
      }
      if (formData.role === 'LGA Admin') {
        if (!formData.lgaId) {
          setError('Please select an LGA');
          return;
        }
        if (!formData.allLgaWards && formData.assignedWardIds.length === 0) {
          setError('Select at least one ward, or enable "Manage all wards in this LGA"');
          return;
        }
      }
      if (formData.role === 'State Admin' && !formData.stateId) {
        setError('Please select a state');
        return;
      }

      const token = apiClient.getAuthToken();
      
      // Prepare payload - only send what's needed
      const payload: any = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        role: formData.role,
        status: formData.status,
      };

      // Always send the username (empty string clears it). The admin endpoints
      // treat "" as "remove the username" rather than "leave unchanged".
      payload.username = formData.username.trim().toLowerCase();

      if (formData.role === 'Polling Agent') {
        payload.pollingUnitId = formData.pollingUnitId;
        // Only send wardId/zoneId if manually overridden
        if (isManualOverride) {
          if (formData.wardId) payload.wardId = formData.wardId;
          if (formData.zoneId) payload.zoneId = formData.zoneId;
        }
      } else if (formData.role === 'Ward Admin') {
        payload.lgaId = formData.lgaId;
        payload.allLgaWards = false;
        payload.assignedWardIds = formData.assignedWardIds;
        if (formData.stateId) {
          payload.stateId = formData.stateId;
        }
      } else if (formData.role === 'LGA Admin') {
        payload.lgaId = formData.lgaId;
        payload.allLgaWards = formData.allLgaWards;
        payload.assignedWardIds = formData.allLgaWards ? [] : formData.assignedWardIds;
        if (formData.stateId) {
          payload.stateId = formData.stateId;
        }
      } else if (formData.role === 'State Admin') {
        payload.stateId = formData.stateId;
      }

      console.log('📤 Updating user with payload:', payload);

      const response = await fetch(
        `${API_BASE_URL}/admin/system/users/${user.id}`,
        {
          method: 'PUT',
          headers: withTenantHeaders({
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (response.ok) {
        toast({
          title: "✅ User Updated",
          description: `User "${formData.name}" has been updated successfully.`,
        });
        onSuccess();
        onRefresh();
        onOpenChange(false);
      } else {
        throw new Error(data.error || data.message || 'Failed to update user');
      }
    } catch (error: any) {
      setError(error.message || 'Failed to update user');
      toast({
        title: "Error",
        description: error.message || "Failed to update user",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = (value: string) => {
    setFormData({
      ...formData,
      role: value,
      pollingUnitId: '',
      wardId: '',
      lgaId: '',
      stateId: '',
      zoneId: '',
      allLgaWards: value === 'Ward Admin' ? false : true,
      assignedWardIds: [],
    });
    setAutoDetectedWard(null);
    setAutoDetectedZone(null);
    setSelectedPollingUnitName('');
    setSelectedWardName('');
    setIsManualOverride(false);
    setFilterZoneId('');
    setFilterLgaId('');
    setFilterWardId('');
    setFilterStateId('');
  };

  const selectedRole = getRoleOption(formData.role);

  if (!user) return null;

  const isPollingAgent = formData.role === 'Polling Agent';
  const isWardAdmin = formData.role === 'Ward Admin';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent 
        className="max-w-4xl w-full p-0 overflow-hidden sm:max-w-4xl max-h-[90vh] flex flex-col [&>button]:hidden"
        showCloseButton={false}
      >
        {/* Custom Close Button */}
        <button
          onClick={() => onOpenChange(false)}
          className="absolute top-4 right-4 z-20 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-white hover:text-gray-200"
          >
            <path d="M18 6L6 18" />
            <path d="M6 6l12 12" />
          </svg>
          <span className="sr-only">Close</span>
        </button>

        {/* Header - Fixed */}
        <div className="sticky top-0 z-10 bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-4 flex-shrink-0">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3 text-white text-xl">
              <div className="p-2 bg-white/20 rounded-lg">
                <UserCog className="h-5 w-5 text-white" />
              </div>
              <div>
                <span>Edit User</span>
                <DialogDescription className="text-blue-100 text-sm mt-0.5">
                  Update user details, role, and assignments
                </DialogDescription>
              </div>
            </DialogTitle>
          </DialogHeader>
        </div>

        {/* Body - Scrollable */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-red-700 text-sm">
              <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 2-Column Layout */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Column - Basic Info */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-6 w-1 bg-blue-500 rounded-full" />
                <h3 className="font-semibold text-sm text-gray-700">Personal Information</h3>
              </div>

              {/* Name */}
              <div>
                <Label htmlFor="editUserName" className="text-xs font-medium text-gray-600 flex items-center gap-1">
                  <UserIcon className="h-3.5 w-3.5" />
                  Full Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="editUserName"
                  placeholder="e.g., John Doe"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="mt-1 h-10 bg-gray-50 border-gray-200 focus:bg-white transition-colors"
                />
              </div>

              {/* Email */}
              <div>
                <Label htmlFor="editUserEmail" className="text-xs font-medium text-gray-600 flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" />
                  Email Address <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="userEmail"
                  type="email"
                  placeholder="e.g., john@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="mt-1 h-10 bg-gray-50 border-gray-200 focus:bg-white transition-colors"
                />
              </div>

              {/* Username (optional) */}
              <div>
                <Label htmlFor="userUsername" className="text-xs font-medium text-gray-600 flex items-center gap-1">
                  <UserIcon className="h-3.5 w-3.5" />
                  Username
                </Label>
                <Input
                  id="userUsername"
                  type="text"
                  placeholder="optional, e.g., john.doe"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  autoComplete="off"
                  className="mt-1 h-10 bg-gray-50 border-gray-200 focus:bg-white transition-colors"
                />
                <p className="text-xs text-gray-400 mt-1">
                  Optional. Lowercase letters, numbers, dot, underscore or hyphen (3-30). Clear it to remove the username.
                </p>
              </div>


              {/* Status */}
              <div>
                <Label className="text-xs font-medium text-gray-600 flex items-center gap-1 mb-2">
                  <Shield className="h-3.5 w-3.5" />
                  Status
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {statusOptions.map((status) => {
                    const isSelected = formData.status === status.value;
                    return (
                      <button
                        key={status.value}
                        type="button"
                        onClick={() => setFormData({ ...formData, status: status.value })}
                        className={cn(
                          "p-2 rounded-lg border-2 text-center transition-all duration-200",
                          isSelected
                            ? `${status.border} ${status.bg} ring-2 ${status.ring}`
                            : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                        )}
                      >
                        <span className={cn(
                          "text-sm font-medium",
                          isSelected ? status.text : "text-gray-700"
                        )}>
                          {status.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column - Role & Assignment */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-6 w-1 bg-indigo-500 rounded-full" />
                <h3 className="font-semibold text-sm text-gray-700">Role & Assignment</h3>
              </div>

              {/* Role Selection */}
              <div>
                <Label className="text-xs font-medium text-gray-600 flex items-center gap-1 mb-2">
                  <Shield className="h-3.5 w-3.5" />
                  Select Role <span className="text-red-500">*</span>
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {roleOptions.map((role) => {
                    const Icon = role.icon;
                    const isSelected = formData.role === role.value;
                    return (
                      <button
                        key={role.value}
                        type="button"
                        onClick={() => handleRoleChange(role.value)}
                        className={cn(
                          "p-2 rounded-lg border-2 text-left transition-all duration-200 flex items-center gap-2",
                          isSelected
                            ? `${role.classes.border} ${role.classes.bg} ring-2 ${role.classes.ring}`
                            : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                        )}
                      >
                        <div className={cn(
                          "p-1.5 rounded-md",
                          isSelected ? `${role.classes.iconBg} ${role.classes.iconText}` : "bg-gray-100 text-gray-500"
                        )}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className={cn(
                          "text-sm font-medium",
                          isSelected ? role.classes.text : "text-gray-700"
                        )}>
                          {role.label}
                        </span>
                        {isSelected && (
                          <CheckCircle className={cn("h-3.5 w-3.5 ml-auto", role.classes.check)} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedRole && (
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-700 flex items-center gap-1">
                      <Shield className="h-3.5 w-3.5" />
                      Permissions &amp; Scope
                    </span>
                    <Badge variant="outline" className={cn("text-[10px]", selectedRole.classes.badge)}>
                      {selectedRole.scope}
                    </Badge>
                  </div>
                  <ul className="space-y-1">
                    {selectedRole.permissions.map((permission) => (
                      <li key={permission} className="text-xs text-gray-600 flex items-start gap-1.5">
                        <CheckCircle className="h-3 w-3 text-green-500 mt-0.5 flex-shrink-0" />
                        <span>{permission}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Role-specific assignment */}
              {isPollingAgent && (
                <div className="mt-2 space-y-3">
                  {/* Zone filter */}
                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      Filter by Zone
                    </Label>
                    <SearchableSelectServer
                      value={filterZoneId}
                      onChange={handleZoneFilterChange}
                      fetchOptions={searchZones}
                      placeholder="All zones"
                      searchPlaceholder="Type to search..."
                      emptyMessage="No zones found"
                      className="mt-1"
                      initialOptions={zones.slice(0, 20)}
                    />
                    <p className="text-xs text-gray-400 mt-1">
                      Optional - narrows the LGA, ward and polling unit lists below
                    </p>
                  </div>

                  {/* LGA filter */}
                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                      <Map className="h-3.5 w-3.5" />
                      Filter by LGA
                    </Label>
                    <SearchableSelectServer
                      value={filterLgaId}
                      onChange={handleLgaFilterChange}
                      fetchOptions={searchLgas}
                      placeholder="All LGAs"
                      searchPlaceholder="Type to search..."
                      emptyMessage="No LGAs found"
                      className="mt-1"
                    />
                    <p className="text-xs text-gray-400 mt-1">
                      Optional - narrows the ward list below
                    </p>
                  </div>

                  {/* Ward filter */}
                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5" />
                      Filter by Ward
                    </Label>
                    <SearchableSelectServer
                      value={filterWardId}
                      onChange={handleWardFilterChange}
                      fetchOptions={searchWards}
                      fetchParams={filterLgaId ? { lgaId: filterLgaId } : (filterZoneId ? { zoneId: filterZoneId } : undefined)}
                      placeholder={filterLgaId ? 'Select a ward in LGA...' : (filterZoneId ? 'Select a ward in zone...' : 'All wards')}
                      searchPlaceholder="Type to search..."
                      emptyMessage="No wards found"
                      className="mt-1"
                      initialOptions={wards.slice(0, 20)}
                    />
                  </div>

                  {/* Polling Unit assignment */}
                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      Polling Unit <span className="text-red-500">*</span>
                    </Label>
                    
                    {/* Show selected polling unit name with clear button */}
                    {selectedPollingUnitName ? (
                      <div className="mt-1 flex items-center gap-2 p-2 bg-blue-50 border border-blue-200 rounded-md">
                        <MapPin className="h-4 w-4 text-blue-500 flex-shrink-0" />
                        <span className="text-sm font-medium text-blue-700 flex-1 truncate">
                          {selectedPollingUnitName}
                        </span>
                        <button
                          type="button"
                          onClick={clearPollingUnit}
                          className="p-1 hover:bg-blue-100 rounded-full transition-colors"
                        >
                          <X className="h-4 w-4 text-blue-500" />
                        </button>
                      </div>
                    ) : (
                      <SearchableSelectServer
                        value={formData.pollingUnitId}
                        onChange={handlePollingUnitChange}
                        fetchOptions={searchPollingUnits}
                        fetchParams={
                          filterWardId
                            ? { wardId: filterWardId }
                            : filterZoneId
                              ? { zoneId: filterZoneId }
                              : undefined
                        }
                        placeholder={
                          filterWardId
                            ? 'Select polling unit in ward...'
                            : filterZoneId
                              ? 'Select polling unit in zone...'
                              : 'Search polling unit...'
                        }
                        searchPlaceholder="Type to search..."
                        emptyMessage="No polling units found"
                        className="mt-1"
                        initialOptions={pollingUnits.slice(0, 20)}
                      />
                    )}
                    
                    <p className="text-xs text-gray-400 mt-1">
                      {filterWardId
                        ? 'Listed for the selected ward'
                        : filterZoneId
                          ? 'Listed for the selected zone'
                          : `${pollingUnits.length.toLocaleString()} polling units available`}
                    </p>
                  </div>
                </div>
              )}

              {isWardAdmin && (
                <div className="mt-2 space-y-3">
                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                      <Map className="h-3.5 w-3.5" />
                      State
                    </Label>
                    <SearchableSelectServer
                      value={filterStateId}
                      onChange={(value) => {
                        setFilterStateId(value);
                        setFormData(prev => ({ ...prev, lgaId: '', stateId: value, allLgaWards: false, assignedWardIds: [] }));
                      }}
                      fetchOptions={searchStates}
                      placeholder="All states"
                      searchPlaceholder="Type to search..."
                      emptyMessage="No states found"
                      className="mt-1"
                    />
                    <p className="text-xs text-gray-400 mt-1">
                      Optional - narrows the LGA list below
                    </p>
                  </div>

                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5" />
                      LGA <span className="text-red-500">*</span>
                    </Label>
                    <SearchableSelectServer
                      value={formData.lgaId}
                      onChange={(value) => setFormData(prev => ({
                        ...prev,
                        lgaId: value,
                        allLgaWards: false,
                        assignedWardIds: [],
                      }))}
                      fetchOptions={searchLgas}
                      fetchParams={filterStateId ? { stateId: filterStateId } : undefined}
                      placeholder={filterStateId ? 'Select an LGA in state...' : 'Search LGA...'}
                      searchPlaceholder="Type to search..."
                      emptyMessage="No LGAs found"
                      className="mt-1"
                    />
                  </div>

                  <LgaWardScopePicker
                    lgaId={formData.lgaId}
                    allWards={false}
                    assignedWardIds={formData.assignedWardIds}
                    assignmentsEndpoint="/admin/ward-admin/assignments"
                    allowAllWards={false}
                    onChange={({ assignedWardIds }) =>
                      setFormData(prev => ({ ...prev, allLgaWards: false, assignedWardIds }))
                    }
                  />
                </div>
              )}

              {formData.role === 'State Admin' && (
                <div className="mt-2">
                  <Label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                    <Map className="h-3.5 w-3.5" />
                    State <span className="text-red-500">*</span>
                  </Label>
                  <SearchableSelectServer
                    value={formData.stateId}
                    onChange={(value) => setFormData({ ...formData, stateId: value })}
                    fetchOptions={searchStates}
                    placeholder="Search state..."
                    searchPlaceholder="Type to search..."
                    emptyMessage="No states found"
                    className="mt-1"
                  />
                </div>
              )}

              {formData.role === 'LGA Admin' && (
                <div className="mt-2 space-y-3">
                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                      <Map className="h-3.5 w-3.5" />
                      State
                    </Label>
                    <SearchableSelectServer
                      value={filterStateId}
                      onChange={(value) => {
                        setFilterStateId(value);
                        setFormData(prev => ({ ...prev, lgaId: '', stateId: value }));
                      }}
                      fetchOptions={searchStates}
                      placeholder="All zones"
                      searchPlaceholder="Type to search..."
                      emptyMessage="No states found"
                      className="mt-1"
                    />
                    <p className="text-xs text-gray-400 mt-1">
                      Optional - narrows the LGA list below
                    </p>
                  </div>

                  <div>
                    <Label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5" />
                      LGA <span className="text-red-500">*</span>
                    </Label>
                    <SearchableSelectServer
                      value={formData.lgaId}
                      onChange={(value) => setFormData(prev => ({
                        ...prev,
                        lgaId: value,
                        allLgaWards: true,
                        assignedWardIds: [],
                      }))}
                      fetchOptions={searchLgas}
                      fetchParams={filterStateId ? { stateId: filterStateId } : undefined}
                      placeholder={filterStateId ? 'Select an LGA in state...' : 'Search LGA...'}
                      searchPlaceholder="Type to search..."
                      emptyMessage="No LGAs found"
                      className="mt-1"
                    />
                  </div>

                  <LgaWardScopePicker
                    lgaId={formData.lgaId}
                    allWards={formData.allLgaWards}
                    assignedWardIds={formData.assignedWardIds}
                    onChange={({ allWards, assignedWardIds }) =>
                      setFormData(prev => ({ ...prev, allLgaWards: allWards, assignedWardIds }))
                    }
                  />
                </div>
              )}
            </div>
          </div>

          {/* Auto-detection Section - Only for Polling Agent */}
          {isPollingAgent && formData.pollingUnitId && (
            <div className="mt-4 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-200">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <h4 className="text-sm font-semibold text-blue-700">Auto-detected Assignment</h4>
                <Badge variant="outline" className="ml-auto bg-blue-100 text-blue-700 border-blue-200 text-xs">
                  {isFetchingPollingUnit ? 'Detecting...' : 'AI Powered'}
                </Badge>
              </div>

              {isFetchingPollingUnit ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
                  <span className="ml-2 text-sm text-blue-600">Detecting ward and state...</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Ward Status */}
                  <div className="flex items-center justify-between p-2 bg-white rounded-md border border-gray-100">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-gray-500" />
                      <span className="text-sm font-medium text-gray-600">Ward</span>
                    </div>
                    {autoDetectedWard ? (
                      <Badge className="bg-green-100 text-green-700 border-green-200 flex items-center gap-1">
                        <CheckCircle className="h-3 w-3" />
                        {autoDetectedWard.name}
                      </Badge>
                    ) : (
                      <Badge variant="destructive" className="flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" />
                        Not found
                      </Badge>
                    )}
                  </div>

                  {/* Zone Status */}
                  <div className="flex items-center justify-between p-2 bg-white rounded-md border border-gray-100">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-gray-500" />
                      <span className="text-sm font-medium text-gray-600">Zone</span>
                    </div>
                    {autoDetectedZone ? (
                      <Badge className="bg-green-100 text-green-700 border-green-200 flex items-center gap-1">
                        <CheckCircle className="h-3 w-3" />
                        {autoDetectedZone.name}
                      </Badge>
                    ) : (
                      <Badge variant="destructive" className="flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" />
                        Not found
                      </Badge>
                    )}
                  </div>
                </div>
              )}

              {/* Manual Override */}
              {(!autoDetectedWard || !autoDetectedZone) && !isFetchingPollingUnit && (
                <div className="mt-3 pt-3 border-t border-blue-200">
                  <p className="text-xs text-amber-600 flex items-center gap-1 mb-2">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Manual override required - please select below:
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {!autoDetectedWard && (
                      <div>
                        <Label className="text-xs text-gray-600">Select Ward</Label>
                        <SearchableSelectServer
                          value={formData.wardId}
                          onChange={(value) => {
                            setFormData({ ...formData, wardId: value });
                            setIsManualOverride(true);
                          }}
                          fetchOptions={searchWards}
                          fetchParams={filterLgaId ? { lgaId: filterLgaId } : (filterZoneId ? { zoneId: filterZoneId } : undefined)}
                          placeholder="Search ward..."
                          searchPlaceholder="Type to search..."
                          emptyMessage="No wards found"
                          className="mt-0.5"
                          initialOptions={wards.slice(0, 20)}
                        />
                      </div>
                    )}
                    {!autoDetectedZone && (
                      <div>
                        <Label className="text-xs text-gray-600">Select Zone</Label>
                        <SearchableSelectServer
                          value={formData.zoneId}
                          onChange={(value) => {
                            setFormData({ ...formData, zoneId: value });
                            setIsManualOverride(true);
                          }}
                          fetchOptions={searchZones}
                          placeholder="Search zone..."
                          searchPlaceholder="Type to search..."
                          emptyMessage="No zones found"
                          className="mt-0.5"
                          initialOptions={zones.slice(0, 20)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <p className="text-xs text-blue-600 mt-2 flex items-center gap-1">
                <Info className="h-3 w-3" />
                Ward and Zone are automatically assigned based on the selected polling unit
              </p>
            </div>
          )}

          {/* Current Assignment Info */}
          {formData.role && (
            <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-gray-500" />
                <span className="text-sm text-gray-600">
                  {formData.role === 'Polling Agent' && 'Assign a polling unit to this agent'}
                  {formData.role === 'Ward Admin' && 'Assign selected wards within one LGA'}
                  {formData.role === 'LGA Admin' && (formData.allLgaWards
                    ? 'This LGA Admin manages all wards in the selected LGA'
                    : `This LGA Admin manages ${formData.assignedWardIds.length} selected ward(s) in the LGA`)}
                  {formData.role === 'State Admin' && 'Assign a state to this admin'}
                  {(formData.role === 'Situation Room Admin' || formData.role === 'System Admin') &&
                    'This role does not require specific geographic assignments'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer - Fixed */}
        <DialogFooter className="sticky bottom-0 bg-gray-50 border-t px-6 py-3 flex-shrink-0">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="hover:bg-gray-100"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={loading}
            className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Updating...
              </>
            ) : (
              <>
                <UserCog className="h-4 w-4 mr-2" />
                Update User
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EditUserDialog;