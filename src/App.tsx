/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from './components/AdminLayout';
import { AnalyticsModule } from './modules/analytics/AnalyticsModule';
import { AuthModal } from './modules/auth/AuthModal';
import { BenefitsModule } from './modules/benefits/BenefitsModule';
import { CatalogEntryModule } from './modules/catalog/CatalogEntryModule';
import { CmsModule } from './modules/cms/CmsModule';
import { PosModule } from './modules/pos/PosModule';
import { PublicPortal } from './modules/public/PublicPortal';
import { WarehouseModule } from './modules/warehouse/WarehouseModule';
import { CanteenProvider, useCanteen } from './store/CanteenContext';
import type { AdminModuleTab, UserRole } from './types/canteen';
import { getStockStatus } from './utils/canteenLogic';

/** Определение стартового модуля и допустимых вкладок для каждой роли */
function getAllowedTabsForRole(role: UserRole): AdminModuleTab[] {
  switch (role) {
    case 'admin':
      return ['pos', 'catalog', 'warehouse', 'benefits', 'analytics', 'cms'];
    case 'cashier':
      return ['pos', 'benefits'];
    case 'storekeeper':
      return ['warehouse', 'catalog'];
  }
}

const VIEW_MODE_KEY = 'btmskh_view_mode';
const ACTIVE_TAB_KEY = 'btmskh_admin_tab';

const CanteenAppShell: React.FC = () => {
  const { state, currentUser, storageWarning, logout } = useCanteen();

  const [viewMode, setViewMode] = useState<'public' | 'admin'>(() => {
    try {
      const saved = window.sessionStorage.getItem(VIEW_MODE_KEY);
      if (saved === 'admin' && currentUser) return 'admin';
    } catch {
      // ignore
    }
    return 'public';
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [activeAdminTab, setActiveAdminTab] = useState<AdminModuleTab>(() => {
    try {
      const saved = window.sessionStorage.getItem(ACTIVE_TAB_KEY) as AdminModuleTab | null;
      if (saved && currentUser && getAllowedTabsForRole(currentUser.role).includes(saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return currentUser ? getAllowedTabsForRole(currentUser.role)[0] : 'pos';
  });
  const [pendingCatalogDishId, setPendingCatalogDishId] = useState<string | null>(null);

  // Синхронизируем выбранный режим и вкладку в sessionStorage (чтобы F5 не выкидывал сотрудника на главную)
  useEffect(() => {
    try {
      window.sessionStorage.setItem(VIEW_MODE_KEY, viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(ACTIVE_TAB_KEY, activeAdminTab);
    } catch {
      // ignore
    }
  }, [activeAdminTab]);

  // При смене сотрудника/выходе проверяем допустимость текущей вкладки
  useEffect(() => {
    if (!currentUser) {
      setViewMode('public');
      return;
    }
    const allowed = getAllowedTabsForRole(currentUser.role);
    setActiveAdminTab((prev) => (allowed.includes(prev) ? prev : allowed[0]));
  }, [currentUser?.id, currentUser?.role]);

  const lowStockCount = useMemo(
    () =>
      state.warehouse.filter((w) => getStockStatus(w.quantity, w.minThreshold) !== 'ok').length,
    [state.warehouse]
  );

  const newFeedbackCount = useMemo(
    () => state.feedbacks.filter((f) => f.status === 'new').length,
    [state.feedbacks]
  );

  const handleSuccessLogin = () => {
    setAuthModalOpen(false);
    setViewMode('admin');
  };

  const handleLogout = () => {
    logout();
    setViewMode('public');
    setActiveAdminTab('pos');
    setPendingCatalogDishId(null);
    try {
      window.sessionStorage.removeItem(VIEW_MODE_KEY);
      window.sessionStorage.removeItem(ACTIVE_TAB_KEY);
    } catch {
      // ignore
    }
  };

  const handleNavigateToCatalog = (dishId?: string) => {
    setPendingCatalogDishId(dishId ?? null);
    setActiveAdminTab('catalog');
  };

  if (viewMode === 'admin' && currentUser) {
    const allowedTabs = getAllowedTabsForRole(currentUser.role);
    const safeTab = allowedTabs.includes(activeAdminTab) ? activeAdminTab : allowedTabs[0];

    return (
      <AdminLayout
        currentUser={currentUser}
        activeTab={safeTab}
        onSelectTab={(tab) => {
          if (allowedTabs.includes(tab)) {
            setActiveAdminTab(tab);
          }
        }}
        onGoPublic={() => setViewMode('public')}
        onLogout={handleLogout}
        newFeedbackCount={newFeedbackCount}
        lowStockCount={lowStockCount}
        storageWarning={storageWarning}
      >
        {safeTab === 'pos' && <PosModule />}
        {safeTab === 'catalog' && (
          <CatalogEntryModule
            initialEditDishId={pendingCatalogDishId}
            onClearInitialEditDish={() => setPendingCatalogDishId(null)}
          />
        )}
        {safeTab === 'warehouse' && <WarehouseModule />}
        {safeTab === 'benefits' && <BenefitsModule />}
        {safeTab === 'analytics' && currentUser.role === 'admin' && <AnalyticsModule />}
        {safeTab === 'cms' && currentUser.role === 'admin' && (
          <CmsModule onNavigateToCatalog={handleNavigateToCatalog} />
        )}
      </AdminLayout>
    );
  }

  return (
    <>
      <PublicPortal
        onOpenAuth={() => setAuthModalOpen(true)}
        onEnterAdmin={() => setViewMode('admin')}
      />
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccessLogin={handleSuccessLogin}
      />
    </>
  );
};

export default function App() {
  return (
    <CanteenProvider>
      <CanteenAppShell />
    </CanteenProvider>
  );
}
