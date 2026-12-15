'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { getActiveSection, withSectionPath } from '@/lib/sections';

export default function DashboardPage() {
  const { user, loading, isAdmin } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    const activeSection = getActiveSection(pathname);
    if (!user) {
      router.replace(withSectionPath('/login', activeSection));
      return;
    }
    if (user.isPlatformAdmin && activeSection === 'platform') {
      router.replace('/platform');
      return;
    }
    const targetSection = user.isPlatformAdmin
      ? activeSection
      : user.section || activeSection;
    router.replace(
      withSectionPath(
        isAdmin() ? '/dashboard/admin' : '/dashboard/teacher',
        targetSection
      )
    );
  }, [user, loading, isAdmin, router, pathname]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center space-y-3">
        <div className="inline-block w-9 h-9 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-slate-500">جاري التحويل...</p>
      </div>
    </div>
  );
}
