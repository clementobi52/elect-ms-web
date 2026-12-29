"use client";

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import AdminHeader from '@/components/admin/AdminHeader';
import { useToast } from '@/components/ui/use-toast';
import { withTenantHeaders } from '@/lib/tenant';
import { API_BASE_URL } from '@/lib/config';
import { Loader2, User as UserIcon, Mail, AtSign, Shield } from 'lucide-react';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      if (!user) {
        if (active) setLoading(false);
        return;
      }
      setName(user.name || '');
      setUsername(user.username || '');
      try {
        const token = localStorage.getItem('authToken');
        const response = await fetch(`${API_BASE_URL}/auth/profile`, {
          headers: withTenantHeaders({
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          }),
        });
        if (response.ok) {
          const data = await response.json();
          if (active && data?.user) {
            setName(data.user.name || '');
            setUsername(data.user.username || '');
            updateUser(data.user);
          }
        }
      } catch (err) {
        console.error('Error loading profile:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProfile();
    return () => {
      active = false;
    };
  }, [user?.id, updateUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUsername = username.trim();
    if (!trimmedName) {
      setError('Full name is required');
      return;
    }
    if (trimmedUsername && !/^[a-z0-9._-]{3,30}$/.test(trimmedUsername)) {
      setError('Username must be 3-30 lowercase letters, numbers, dot, underscore or hyphen');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const token = localStorage.getItem('authToken');
      const response = await fetch(`${API_BASE_URL}/auth/profile`, {
        method: 'PUT',
        headers: withTenantHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ name: trimmedName, username: trimmedUsername }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to update profile');
      }

      updateUser(data.user);
      toast({
        title: 'Profile updated',
        description: 'Your profile changes have been saved.',
      });
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
      toast({
        title: 'Error',
        description: err.message || 'Failed to update profile',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col">
      <AdminHeader title="My Profile" subtitle="Manage your personal details" />

      <div className="p-4 sm:p-6 max-w-2xl">
        <form onSubmit={handleSubmit}>
          <div className="bg-white rounded-lg shadow-sm border">
            <div className="border-b px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <UserIcon className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <h2 className="font-semibold text-gray-900">Personal Information</h2>
                  <p className="text-sm text-gray-500">
                    Update your display name and username
                  </p>
                </div>
              </div>
            </div>

            <div className="px-6 py-5 space-y-5">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="profileName" className="text-sm font-medium text-gray-700 flex items-center gap-1">
                  <UserIcon className="h-3.5 w-3.5" />
                  Full Name
                </label>
                <input
                  id="profileName"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={loading || saving}
                  className="w-full h-10 rounded-md border border-gray-200 bg-gray-50 px-3 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="profileUsername" className="text-sm font-medium text-gray-700 flex items-center gap-1">
                  <AtSign className="h-3.5 w-3.5" />
                  Username
                </label>
                <input
                  id="profileUsername"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="optional, e.g., john.doe"
                  autoComplete="off"
                  disabled={loading || saving}
                  className="w-full h-10 rounded-md border border-gray-200 bg-gray-50 px-3 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                />
                <p className="text-xs text-gray-400">
                  Lowercase letters, numbers, dot, underscore or hyphen (3-30). You can sign in with your username instead of your email. Clear it to remove it.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Mail className="h-4 w-4 text-gray-400" />
                  <span className="truncate">{user?.email}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Shield className="h-4 w-4 text-gray-400" />
                  <span>{user?.role}</span>
                </div>
              </div>
            </div>

            <div className="border-t px-6 py-4 flex justify-end bg-gray-50 rounded-b-lg">
              <button
                type="submit"
                disabled={saving || loading}
                className="inline-flex items-center h-10 px-5 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
              >
                {loading ? (
                  'Loading...'
                ) : saving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
