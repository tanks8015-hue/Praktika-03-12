import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Globe,
  IdCard,
  LogOut,
  Menu,
  Package,
  PlusSquare,
  ReceiptText,
  SlidersHorizontal,
  Wheat,
  X,
} from 'lucide-react';
import { ROLE_LABELS } from '../data/seedData';
import type { AdminModuleTab, SessionUser, UserRole } from '../types/canteen';

interface AdminLayoutProps {
  currentUser: SessionUser;
  activeTab: AdminModuleTab;
  onSelectTab: (tab: AdminModuleTab) => void;
  onGoPublic: () => void;
  onLogout: () => void;
  newFeedbackCount: number;
  lowStockCount: number;
  storageWarning?: string | null;
  children: React.ReactNode;
}

interface NavItem {
  id: AdminModuleTab;
  label: string;
  roles: UserRole[];
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV_ITEMS: NavItem[] = [
  {
    id: 'pos',
    label: 'Касса и выдача',
    roles: ['admin', 'cashier'],
    icon: ReceiptText,
  },
  {
    id: 'catalog',
    label: 'Ввод блюд и склада',
    roles: ['admin', 'storekeeper'],
    icon: PlusSquare,
  },
  {
    id: 'warehouse',
    label: 'Склад продуктов',
    roles: ['admin', 'storekeeper'],
    icon: Package,
  },
  {
    id: 'benefits',
    label: 'БД льготников',
    roles: ['admin', 'cashier'],
    icon: IdCard,
  },
  {
    id: 'analytics',
    label: 'Аналитика',
    roles: ['admin'],
    icon: BarChart3,
  },
  {
    id: 'cms',
    label: 'CMS и настройки',
    roles: ['admin'],
    icon: SlidersHorizontal,
  },
];

const TAB_TITLES: Record<AdminModuleTab, string> = {
  pos: 'Касса и выдача (РМК продавца)',
  catalog: 'Добавление блюд и продуктов на склад',
  warehouse: 'Склад продуктов',
  benefits: 'База данных льготников (ФИО)',
  analytics: 'Аналитика и Z-отчет (только Администратор)',
  cms: 'CMS и настройки',
};

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentUser,
  activeTab,
  onSelectTab,
  onGoPublic,
  onLogout,
  newFeedbackCount,
  lowStockCount,
  storageWarning,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isSidebarHidden = !isDesktop && !sidebarOpen;

  const allowedItems = ADMIN_NAV_ITEMS.filter((item) =>
    item.roles.includes(currentUser.role)
  );

  return (
    <div className="min-h-screen flex bg-[#F6F7F5] text-[#18201B]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Навигация панели управления"
        aria-hidden={isSidebarHidden || undefined}
        inert={isSidebarHidden || undefined}
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-[#E2E5E1] flex flex-col justify-between transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-[#E2E5E1] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[#15803d] text-white flex items-center justify-center shrink-0">
                <Wheat className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="font-bold text-sm tracking-tight text-[#18201B] whitespace-nowrap">
                БТМСХ · ИС Столовой
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Закрыть боковую панель"
              className="lg:hidden p-1.5 rounded-md text-[#525C55] hover:bg-[#F6F7F5]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            <p className="px-3 py-1.5 text-[11px] font-semibold text-[#6B726D]">
              Доступные модули
            </p>
            {allowedItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const counter =
                item.id === 'warehouse' && lowStockCount > 0
                  ? lowStockCount
                  : item.id === 'cms' && newFeedbackCount > 0
                    ? newFeedbackCount
                    : null;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setSidebarOpen(false);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#F0FDF4] text-[#15803d] font-semibold'
                      : 'text-[#525C55] hover:bg-[#F6F7F5] hover:text-[#18201B]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {counter !== null && (
                    <span className="text-xs font-mono tabular-nums font-semibold text-[#d97706]">
                      {counter}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E2E5E1] space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-[#18201B] truncate">{currentUser.fullName}</p>
            <p className="text-[#525C55] mt-0.5">{ROLE_LABELS[currentUser.role]}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onGoPublic}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#D4D9D2] bg-white hover:bg-[#F6F7F5] text-xs font-medium text-[#18201B] cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#15803d]" aria-hidden="true" />
              <span>На сайт</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#D4D9D2] bg-white hover:bg-[#FEF2F2] hover:text-[#b91c1c] text-xs font-medium text-[#525C55] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Выйти</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 h-16 bg-white border-b border-[#E2E5E1] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Открыть меню модулей"
              className="lg:hidden p-2 rounded-lg border border-[#E2E5E1] text-[#18201B] hover:bg-[#F6F7F5]"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#6B726D] whitespace-nowrap">
                Столовая БТМСХ
              </span>
              <span className="hidden sm:inline text-[#D4D9D2]" aria-hidden="true">
                /
              </span>
              <h1 className="font-bold text-[#18201B] truncate">{TAB_TITLES[activeTab]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 lg:hidden">
            <button
              type="button"
              onClick={onGoPublic}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4D9D2] bg-white hover:bg-[#F6F7F5] text-xs font-medium text-[#18201B] whitespace-nowrap cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#15803d]" aria-hidden="true" />
              <span>На сайт</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {storageWarning && (
            <div
              role="alert"
              className="no-print mb-5 flex items-start gap-2.5 px-4 py-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs font-medium text-[#92400E]"
            >
              <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{storageWarning}</span>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
};
