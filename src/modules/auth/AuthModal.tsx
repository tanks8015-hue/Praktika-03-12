import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  KeyRound,
  Package,
  ReceiptText,
  Shield,
  X,
} from 'lucide-react';
import { DEMO_USERS } from '../../data/seedData';
import { useCanteen } from '../../store/CanteenContext';
import type { UserRole } from '../../types/canteen';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccessLogin: () => void;
}

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin:
    'Полный доступ: касса, ввод блюд и продуктов на склад, склад, БД льготников (ФИО), Аналитика (только админ) и CMS.',
  cashier:
    'Касса и выдача (выбор блюд, пометка С собой/Сразу, чек и талон) и проверка ФИО в БД льготников.',
  storekeeper:
    'Склад продуктов (остатки, приход/списание) и добавление новых продуктов на склад.',
};

const ROLE_ICONS: Record<UserRole, React.ReactNode> = {
  admin: <Shield className="w-4 h-4 text-[#15803d]" aria-hidden="true" />,
  cashier: <ReceiptText className="w-4 h-4 text-[#d97706]" aria-hidden="true" />,
  storekeeper: <Package className="w-4 h-4 text-[#15803d]" aria-hidden="true" />,
};

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onSuccessLogin }) => {
  const { loginWithCredentials } = useCanteen();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showDemoHints, setShowDemoHints] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!login.trim() || !password.trim()) {
      setError('Введите логин и пароль сотрудника.');
      return;
    }
    const res = loginWithCredentials(login, password);
    if (!res.ok) {
      setError(res.error ?? 'Ошибка авторизации.');
      return;
    }
    setError(null);
    setLogin('');
    setPassword('');
    setShowDemoHints(false);
    onSuccessLogin();
  };

  const handleSelectRoleAccount = (userLogin: string) => {
    setLogin(userLogin);
    setPassword('');
    setError(null);
    passwordInputRef.current?.focus();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-lg bg-white rounded-2xl border border-[#E2E5E1] shadow-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-[#E2E5E1] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#F0FDF4] text-[#15803d] flex items-center justify-center">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="auth-modal-title" className="text-lg font-bold text-[#18201B]">
                Вход для сотрудников столовой
              </h2>
              <p className="text-xs text-[#525C55]">
                Модуль авторизации и разграничения прав БТМСХ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно входа"
            className="w-9 h-9 rounded-lg text-[#525C55] hover:bg-[#F6F7F5] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#b91c1c]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="auth-login"
                  className="block text-xs font-medium text-[#18201B] mb-1"
                >
                  Логин
                </label>
                <input
                  id="auth-login"
                  type="text"
                  autoComplete="username"
                  value={login}
                  onChange={(e) => {
                    setLogin(e.target.value);
                    setError(null);
                  }}
                  placeholder="Логин сотрудника"
                  className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm focus:outline-none focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/20"
                />
              </div>
              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#18201B] mb-1"
                >
                  Пароль
                </label>
                <input
                  ref={passwordInputRef}
                  id="auth-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm focus:outline-none focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/20"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Войти по логину и паролю
            </button>
          </form>

          {/* Выбор учетной записи для подстановки логина (без обхода проверки пароля) */}
          <div className="pt-4 border-t border-[#E2E5E1] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#525C55]">
                Роли сотрудников (нажмите, чтобы подставить логин)
              </p>
              <button
                type="button"
                onClick={() => setShowDemoHints((prev) => !prev)}
                aria-expanded={showDemoHints}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803d] hover:underline cursor-pointer"
              >
                <span>{showDemoHints ? 'Скрыть демо-пароли' : 'Демо-пароли'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showDemoHints ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="space-y-2">
              {DEMO_USERS.map((user) => {
                const isSelected = login.trim().toLowerCase() === user.login.toLowerCase();
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => handleSelectRoleAccount(user.login)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer group ${
                      isSelected
                        ? 'border-[#15803d] bg-[#F0FDF4]/60'
                        : 'border-[#E2E5E1] hover:border-[#15803d] hover:bg-[#FAFBF9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {ROLE_ICONS[user.role]}
                        <span className="text-sm font-semibold text-[#18201B] group-hover:text-[#15803d]">
                          {user.position}
                        </span>
                      </div>
                      <span className="text-xs font-mono text-[#6B726D] tabular-nums shrink-0">
                        {showDemoHints ? `${user.login} / ${user.password}` : `логин: ${user.login}`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#525C55] leading-relaxed">
                      {user.fullName} — {ROLE_DESCRIPTIONS[user.role]}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
