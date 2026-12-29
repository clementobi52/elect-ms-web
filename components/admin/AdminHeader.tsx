// components/admin/AdminHeader.tsx
"use client";

import React, { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { NotificationsPanel } from '@/components/admin/NotificationsPanel';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Bell, LogOut, Menu, Settings, UserCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import { ROLES, getRoleKey } from '@/lib/types';
import { useAdminMobileNav } from '@/components/admin/mobile-nav-context';

interface AdminHeaderProps {
  title: string;
  subtitle?: string;
  onMenuClick?: () => void;
  actions?: React.ReactNode;
  // ✅ Add option to hide notifications if already rendered in page
  hideNotifications?: boolean;
}

export default function AdminHeader({ 
  title, 
  subtitle, 
  onMenuClick,
  actions,
  hideNotifications = false, // ✅ Default to false
}: AdminHeaderProps) {
  const { user, signOut } = useAuth();
  const mobileNav = useAdminMobileNav();
  const router = useRouter();
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const getInitials = (name: string) => {
    if (!name) return 'AD';
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'System Admin':
        return 'bg-purple-100 text-purple-800';
      case 'Zone Admin':
        return 'bg-blue-100 text-blue-800';
      case 'State Admin':
        return 'bg-indigo-100 text-indigo-800';
      case 'LGA Admin':
        return 'bg-teal-100 text-teal-800';
      case 'Ward Admin':
        return 'bg-green-100 text-green-800';
      case 'Situation Room Admin':
        return 'bg-orange-100 text-orange-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
      <div className="px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 py-2">
          <div className="flex min-w-0 flex-1 items-center">
            {(onMenuClick || mobileNav) && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onMenuClick || mobileNav?.openMobileNav}
                className="md:hidden mr-2 shrink-0"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold sm:text-xl">{title}</h1>
              {subtitle && (
                <p className="truncate text-xs text-muted-foreground sm:text-sm">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {actions && (
              <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
                {actions}
              </div>
            )}

            {/* ✅ Notifications - Only show if not hidden */}
            {user?.id && !hideNotifications && (
              <NotificationsPanel 
                userId={user.id}
                userRole={user.role}
                wardId={String(user.role) === 'Ward Admin' ? user.wardId : undefined}
              />
            )}

            {/* ✅ If notifications are hidden, show a bell icon with count */}
            {/* {user?.id && hideNotifications && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="relative"
              >
                <Bell className="h-5 w-5" />
              </Button>
            )} */}

            {/* Profile Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="flex min-h-11 shrink-0 items-center gap-2 px-1.5 sm:px-2">
                  <Avatar className="h-8 w-8 shrink-0">
                    <AvatarImage src={`https://ui-avatars.com/api/?name=${user?.name || 'Admin'}&background=random`} />
                    <AvatarFallback>{user?.name ? getInitials(user.name) : 'AD'}</AvatarFallback>
                  </Avatar>
                  <div className="hidden max-w-[180px] text-left lg:block">
                    <p className="truncate text-sm font-medium">{user?.name || 'Admin'}</p>
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs text-muted-foreground">{user?.email || ''}</p>
                      {user?.role && (
                        <Badge className={getRoleBadgeColor(user.role)}>
                          {user.role}
                        </Badge>
                      )}
                    </div>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 max-w-[calc(100vw-1.5rem)]">
                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push('/admin/profile')}>
                  <UserCircle className="mr-2 h-4 w-4" />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    router.push(
                      getRoleKey(user?.role || '') === ROLES.SYSTEM_ADMIN
                        ? '/admin/system/settings'
                        : '/admin/settings'
                    )
                  }
                >
                  <Settings className="mr-2 h-4 w-4" />
                  Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut} className="text-red-600">
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </header>
  );
}