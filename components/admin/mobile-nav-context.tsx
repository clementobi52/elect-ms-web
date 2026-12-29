'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

interface AdminMobileNavContextValue {
  open: boolean;
  openMobileNav: () => void;
  closeMobileNav: () => void;
}

const AdminMobileNavContext = createContext<AdminMobileNavContextValue | null>(null);

export function AdminMobileNavProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const openMobileNav = useCallback(() => setOpen(true), []);
  const closeMobileNav = useCallback(() => setOpen(false), []);

  const value = useMemo(
    () => ({ open, openMobileNav, closeMobileNav }),
    [open, openMobileNav, closeMobileNav]
  );

  return (
    <AdminMobileNavContext.Provider value={value}>
      {children}
    </AdminMobileNavContext.Provider>
  );
}

export function useAdminMobileNav() {
  return useContext(AdminMobileNavContext);
}
