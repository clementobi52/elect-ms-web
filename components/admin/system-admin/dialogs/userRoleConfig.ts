import type { LucideIcon } from 'lucide-react';
import { Building2, Map, MapPin, Shield } from 'lucide-react';

export interface RoleOption {
  value: string;
  label: string;
  icon: LucideIcon;
  scope: string;
  permissions: string[];
  requiredAssignment?: 'pollingUnit' | 'ward' | 'lga' | 'state';
  classes: {
    border: string;
    bg: string;
    ring: string;
    iconBg: string;
    iconText: string;
    text: string;
    check: string;
    badge: string;
  };
}

export const roleOptions: RoleOption[] = [
  {
    value: 'Polling Agent',
    label: 'Polling Agent',
    icon: MapPin,
    scope: 'Single polling unit',
    requiredAssignment: 'pollingUnit',
    permissions: [
      'View assigned polling unit details',
      'Upload election results and report incidents',
    ],
    classes: {
      border: 'border-blue-500',
      bg: 'bg-blue-50',
      ring: 'ring-blue-200',
      iconBg: 'bg-blue-100',
      iconText: 'text-blue-600',
      text: 'text-blue-700',
      check: 'text-blue-500',
      badge: 'bg-blue-100 text-blue-700 border-blue-200',
    },
  },
  {
    value: 'Ward Admin',
    label: 'Ward Admin',
    icon: Building2,
    scope: 'All or selected wards in one LGA',
    requiredAssignment: 'lga',
    permissions: [
      'View polling units, agents and incidents across assigned wards',
      'Review and approve results within assigned wards',
    ],
    classes: {
      border: 'border-green-500',
      bg: 'bg-green-50',
      ring: 'ring-green-200',
      iconBg: 'bg-green-100',
      iconText: 'text-green-600',
      text: 'text-green-700',
      check: 'text-green-500',
      badge: 'bg-green-100 text-green-700 border-green-200',
    },
  },
  {
    value: 'LGA Admin',
    label: 'LGA Admin',
    icon: Building2,
    scope: 'All or selected wards in one LGA',
    requiredAssignment: 'lga',
    permissions: [
      'View and review polling units, agents and results in scope',
      'Assign selected wards to LGA Admins and monitor LGA reports',
    ],
    classes: {
      border: 'border-cyan-500',
      bg: 'bg-cyan-50',
      ring: 'ring-cyan-200',
      iconBg: 'bg-cyan-100',
      iconText: 'text-cyan-600',
      text: 'text-cyan-700',
      check: 'text-cyan-500',
      badge: 'bg-cyan-100 text-cyan-700 border-cyan-200',
    },
  },
  {
    value: 'State Admin',
    label: 'State Admin',
    icon: Map,
    scope: 'One state',
    requiredAssignment: 'state',
    permissions: [
      'View and review data across all LGAs in the state',
      'Manage LGA Admin access and state reports',
    ],
    classes: {
      border: 'border-purple-500',
      bg: 'bg-purple-50',
      ring: 'ring-purple-200',
      iconBg: 'bg-purple-100',
      iconText: 'text-purple-600',
      text: 'text-purple-700',
      check: 'text-purple-500',
      badge: 'bg-purple-100 text-purple-700 border-purple-200',
    },
  },
  {
    value: 'Situation Room Admin',
    label: 'Situation Room Admin',
    icon: Shield,
    scope: 'Tenant-wide oversight',
    permissions: [
      'Monitor aggregated dashboard, results and incidents',
      'View reports across the organization',
    ],
    classes: {
      border: 'border-orange-500',
      bg: 'bg-orange-50',
      ring: 'ring-orange-200',
      iconBg: 'bg-orange-100',
      iconText: 'text-orange-600',
      text: 'text-orange-700',
      check: 'text-orange-500',
      badge: 'bg-orange-100 text-orange-700 border-orange-200',
    },
  },
  {
    value: 'System Admin',
    label: 'System Admin',
    icon: Shield,
    scope: 'Full tenant administration',
    permissions: [
      'Create and manage users, roles and assignments',
      'Configure tenant data and administrative settings',
    ],
    classes: {
      border: 'border-red-500',
      bg: 'bg-red-50',
      ring: 'ring-red-200',
      iconBg: 'bg-red-100',
      iconText: 'text-red-600',
      text: 'text-red-700',
      check: 'text-red-500',
      badge: 'bg-red-100 text-red-700 border-red-200',
    },
  },
];

export const getRoleOption = (role: string): RoleOption | undefined =>
  roleOptions.find((option) => option.value === role);
