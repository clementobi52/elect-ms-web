"use client";

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { ROLES, getRoleKey } from '@/lib/types';
import AdminHeader from '@/components/admin/AdminHeader';
import { useToast } from '@/components/ui/use-toast';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowRight, Building2, Loader2, Lock, Shield, UserCircle } from 'lucide-react';

export default function SettingsPage() {
  const router = useRouter();
  const { user, refreshProfile } = useAuth();
  const { toast } = useToast();
  const isSystemAdmin = getRoleKey(user?.role || '') === ROLES.SYSTEM_ADMIN;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isSystemAdmin) {
      router.replace('/admin/system/settings');
    }
  }, [isSystemAdmin, router]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('All password fields are required');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const token = localStorage.getItem('authToken');
      const response = await fetch(`${API_BASE_URL}/auth/password`, {
        method: 'PUT',
        headers: withTenantHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to update password');
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({
        title: 'Password updated',
        description: 'Your password has been changed successfully.',
      });
    } catch (err: any) {
      setError(err.message || 'Failed to update password');
      toast({
        title: 'Error',
        description: err.message || 'Failed to update password',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (isSystemAdmin) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <AdminHeader title="Settings" subtitle="Manage your account settings" />

      <div className="p-4 sm:p-6 max-w-2xl space-y-6">
        <div className="bg-white rounded-lg shadow-sm border">
          <div className="border-b px-6 py-4 flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <UserCircle className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-900">Account Information</h2>
              <p className="text-sm text-gray-500">Your signed-in details and assigned role</p>
            </div>
          </div>
          <div className="px-6 py-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">Name</span>
              <span className="font-medium text-gray-900">{user?.name || '—'}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="shrink-0 text-gray-500">Email</span>
              <span className="truncate font-medium text-gray-900">{user?.email || '—'}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="shrink-0 text-gray-500">Username</span>
              <span className="truncate font-medium text-gray-900">{user?.username || 'Not set'}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="flex shrink-0 items-center gap-1 text-gray-500"><Shield className="h-3.5 w-3.5" /> Role</span>
              <span className="truncate font-medium text-gray-900">{user?.role || '—'}</span>
            </div>
          </div>
          <div className="border-t px-6 py-4 flex justify-end bg-gray-50 rounded-b-lg">
            <Button variant="outline" onClick={() => router.push('/admin/profile')}>
              Edit Profile
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>

        <form onSubmit={handlePasswordSubmit}>
          <div className="bg-white rounded-lg shadow-sm border">
            <div className="border-b px-6 py-4 flex items-center gap-3">
              <div className="p-2 bg-amber-100 rounded-lg">
                <Lock className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <h2 className="font-semibold text-gray-900">Change Password</h2>
                <p className="text-sm text-gray-500">Update the password used to sign in</p>
              </div>
            </div>

            <div className="px-6 py-5 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="currentPassword" className="text-sm font-medium text-gray-700">
                  Current Password
                </label>
                <Input
                  id="currentPassword"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  disabled={saving}
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="newPassword" className="text-sm font-medium text-gray-700">
                  New Password
                </label>
                <Input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  disabled={saving}
                />
                <p className="text-xs text-gray-400">At least 6 characters.</p>
              </div>

              <div className="space-y-2">
                <label htmlFor="confirmPassword" className="text-sm font-medium text-gray-700">
                  Confirm New Password
                </label>
                <Input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  disabled={saving}
                />
              </div>
            </div>

            <div className="border-t px-6 py-4 flex justify-end bg-gray-50 rounded-b-lg">
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Updating...
                  </>
                ) : (
                  'Update Password'
                )}
              </Button>
            </div>
          </div>
        </form>

        <div className="bg-white rounded-lg shadow-sm border">
          <div className="border-b px-6 py-4 flex items-center gap-3">
            <div className="p-2 bg-slate-100 rounded-lg">
              <Building2 className="h-5 w-5 text-slate-600" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-900">Organization Settings</h2>
              <p className="text-sm text-gray-500">System-wide configuration is managed by System Admins</p>
            </div>
          </div>
          <div className="px-6 py-4 text-sm text-gray-500">
            Contact your System Admin to change organization-wide settings.
          </div>
        </div>
      </div>
    </div>
  );
}
