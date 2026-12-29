// components/platform/PlatformHeader.tsx
"use client";

// Its own header rather than the shared AdminHeader, for one reason: AdminHeader
// reads `useAuth()`, the tenant auth context. A Platform Admin is not in that
// context - they have no tenant and their token lives in lib/platform/session.ts -
// so the shared header would render as signed out over a working session.

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, LogOut, Shield, Flag, MapPin, Menu, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { getPlatformUser, clearPlatformSession } from '@/lib/platform/session';

const mobileNavItems = [
  { name: 'Dashboard', href: '/platform', icon: LayoutDashboard },
  { name: 'Parties', href: '/platform/parties', icon: Flag },
  { name: 'Geography', href: '/platform/geography', icon: MapPin },
];

interface PlatformHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export default function PlatformHeader({ title, subtitle, actions }: PlatformHeaderProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const user = getPlatformUser();

  const initials = (user?.name || user?.email || 'PA')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const handleSignOut = () => {
    clearPlatformSession();
    // Full navigation rather than a client push: the page behind this one reads
    // the session on mount, and a back/forward cache entry could otherwise
    // re-render it with a token that is already gone.
    window.location.href = '/platform/login';
  };

  return (
    <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur">
      <div className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden shrink-0" aria-label="Open navigation menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 max-w-[85vw] p-0 sm:max-w-[18rem]">
              <SheetTitle className="sr-only">Platform navigation</SheetTitle>
              <div className="flex h-full flex-col">
                <div className="flex h-16 shrink-0 items-center gap-2 border-b px-5 pr-14">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
                    <Shield className="h-4 w-4" aria-hidden />
                  </div>
                  <span className="text-lg font-semibold">Elect-MS</span>
                </div>
                <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
                  {mobileNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.href === '/platform' ? pathname === '/platform' : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.name}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                          isActive ? 'bg-slate-900 text-white' : 'text-gray-700 hover:bg-gray-100'
                        )}
                      >
                        <Icon className="h-5 w-5 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </Link>
                    );
                  })}
                </nav>
                <div className="border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                  <Button variant="outline" className="w-full" onClick={handleSignOut}>
                    <LogOut className="h-4 w-4 mr-2" />
                    Sign out
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Shield className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-semibold">{title}</h1>
              <Badge variant="secondary" className="gap-1">
                <Building2 className="h-3 w-3" aria-hidden />
                Platform
              </Badge>
            </div>
            {subtitle ? <p className="truncate text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-start gap-2 sm:justify-end sm:gap-3">
          {actions}
          <div className="flex min-w-0 items-center gap-2 border-l pl-2 sm:pl-3">
            <Avatar className="h-8 w-8 shrink-0">
              <AvatarFallback className="text-xs">{initials}</AvatarFallback>
            </Avatar>
            <div className="hidden max-w-[140px] text-sm leading-tight sm:block">
              <div className="truncate font-medium">{user?.name || user?.email}</div>
              <div className="text-xs text-muted-foreground">Platform Admin</div>
            </div>
            <Button variant="ghost" size="icon" onClick={handleSignOut} title="Sign out">
              <LogOut className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}