import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Edit3,
  History,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  BENEFIT_CATEGORY_LABELS,
  getIsoDateOffset,
  SERVING_MODE_LABELS,
} from '../../data/seedData';
import { useCanteen } from '../../store/CanteenContext';
import type { BenefitCategory, BenefitRecipient, CanteenOrder } from '../../types/canteen';
import {
  formatRub,
  formatTicketNumber,
  validateBenefitRecipientForm,
  type BenefitRecipientValidationErrors,
} from '../../utils/canteenLogic';

const CATEGORY_ENTRIES = Object.entries(BENEFIT_CATEGORY_LABELS) as Array<
  [BenefitCategory, string]
>;

/**
 * Модуль «БД льготников (ФИО)».
 * Ведение базы данных студентов и сотрудников, имеющих право на льготное питание:
 * ФИО, категория льготы, номер справки/удостоверения, срок действия, дневной лимит,
 * история выдач по чекам и контроль дубликатов.
 */
export const BenefitsModule: React.FC = () => {
  const {
    state,
    currentUser,
    saveBenefitRecipient,
    toggleBenefitRecipientActive,
    deleteBenefitRecipient,
  } = useCanteen();

  const canEdit = currentUser?.role === 'admin';
  const todayIso = getIsoDateOffset(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<BenefitCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Состояние формы добавления / редактирования льготника
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [category, setCategory] = useState<BenefitCategory>('orphan');
  const [documentNumber, setDocumentNumber] = useState('');
  const [validUntil, setValidUntil] = useState('2027-06-30');
  const [dailyLimitStr, setDailyLimitStr] = useState('250');
  const [active, setActive] = useState(true);
  const [formErrors, setFormErrors] = useState<BenefitRecipientValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Двухшаговое подтверждение удаления и раскрытие истории чеков по льготнику
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  // Статистика выдач и история чеков по каждому льготнику (учитываем именно бюджетную долю)
  const { usageMap, ordersByRecipient } = useMemo(() => {
    const usage = new Map<
      string,
      { todayCount: number; todaySum: number; totalCount: number; totalSum: number }
    >();
    const history = new Map<string, CanteenOrder[]>();

    for (const order of state.orders) {
      if (order.paymentMethod !== 'subsidy' || !order.benefitRecipientId) {
        continue;
      }
      const list = history.get(order.benefitRecipientId) ?? [];
      list.push(order);
      history.set(order.benefitRecipientId, list);

      if (order.status !== 'paid') continue;

      const budgetPart = order.subsidyCoveredAmount ?? order.totalAmount;
      const prev = usage.get(order.benefitRecipientId) ?? {
        todayCount: 0,
        todaySum: 0,
        totalCount: 0,
        totalSum: 0,
      };
      prev.totalCount += 1;
      prev.totalSum += budgetPart;
      if (order.date === todayIso) {
        prev.todayCount += 1;
        prev.todaySum += budgetPart;
      }
      usage.set(order.benefitRecipientId, prev);
    }
    return { usageMap: usage, ordersByRecipient: history };
  }, [state.orders, todayIso]);

  const kpis = useMemo(() => {
    const total = state.benefitRecipients.length;
    const activeCount = state.benefitRecipients.filter((r) => r.active).length;
    let servedTodayCount = 0;
    let servedTodaySum = 0;
    for (const [, stat] of usageMap) {
      if (stat.todayCount > 0) servedTodayCount += 1;
      servedTodaySum += stat.todaySum;
    }
    return { total, activeCount, servedTodayCount, servedTodaySum };
  }, [state.benefitRecipients, usageMap]);

  const filteredRecipients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.benefitRecipients.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (statusFilter === 'active' && !r.active) return false;
      if (statusFilter === 'inactive' && r.active) return false;
      if (
        q &&
        !r.fullName.toLowerCase().includes(q) &&
        !r.documentNumber.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [categoryFilter, searchQuery, state.benefitRecipients, statusFilter]);

  const resetForm = () => {
    setEditingId(null);
    setFullName('');
    setCategory('orphan');
    setDocumentNumber('');
    setValidUntil('2027-06-30');
    setDailyLimitStr('250');
    setActive(true);
    setFormErrors({});
    setSubmitError(null);
  };

  const startEdit = (r: BenefitRecipient) => {
    setEditingId(r.id);
    setFullName(r.fullName);
    setCategory(r.category);
    setDocumentNumber(r.documentNumber);
    setValidUntil(r.validUntil);
    setDailyLimitStr(String(r.dailyLimit));
    setActive(r.active);
    setFormErrors({});
    setSubmitError(null);
    setNotice(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSubmitError(null);

    const usedToday = editingId ? (usageMap.get(editingId)?.todaySum ?? 0) : 0;
    const errors = validateBenefitRecipientForm(
      {
        fullName,
        documentNumber,
        validUntil,
        dailyLimitStr,
      },
      {
        existingRecipients: state.benefitRecipients,
        editingId,
        todayIso,
        usedToday,
        active,
      }
    );
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      setNotice(null);
      return;
    }

    const res = saveBenefitRecipient({
      id: editingId ?? undefined,
      fullName: fullName.trim().replace(/\s+/g, ' '),
      category,
      documentNumber: documentNumber.trim(),
      validUntil,
      dailyLimit: Math.round(Number(dailyLimitStr.replace(',', '.'))),
      active,
    });

    if (!res.ok) {
      setSubmitError(res.error ?? 'Не удалось сохранить запись.');
      setNotice(null);
      return;
    }

    setNotice(
      editingId
        ? `Карточка льготника «${fullName.trim()}» обновлена.`
        : `Льготник «${fullName.trim()}» добавлен в БД и доступен на кассе.`
    );
    resetForm();
  };

  const handleConfirmDelete = (recipient: BenefitRecipient) => {
    const res = deleteBenefitRecipient(recipient.id);
    setConfirmDeleteId(null);
    if (res.ok) {
      setNotice(`Запись льготника «${recipient.fullName}» удалена из БД.`);
      if (editingId === recipient.id) resetForm();
    } else {
      setSubmitError(res.error ?? 'Не удалось удалить запись.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Сводные KPI по БД льготников */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Всего записей в БД</p>
          <p
            data-testid="benefits-total-count"
            className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#18201B]"
          >
            {kpis.total}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">Реестр льготников БТМСХ</p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Действующих льгот</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#15803d]">
            {kpis.activeCount}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">Доступны к выбору на кассе</p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Питались сегодня</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#18201B]">
            {kpis.servedTodayCount}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">Уникальных льготников за {todayIso}</p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Выдано по льготам сегодня</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#d97706]">
            {formatRub(kpis.servedTodaySum)}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">Бюджетное покрытие за смену</p>
        </div>
      </div>

      {!canEdit && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#FAFBF9] border border-[#E2E5E1] text-xs text-[#525C55]">
          <ShieldCheck className="w-4 h-4 text-[#15803d] shrink-0" aria-hidden="true" />
          <span>
            Режим проверки для кассира: вы можете искать льготников по ФИО, проверять остаток
            лимита и историю выдач. Редактирование базы доступно только Администратору.
          </span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-sm text-[#166534]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#b91c1c]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Таблица БД льготников */}
        <div
          className={`${
            canEdit ? 'xl:col-span-8' : 'xl:col-span-12'
          } bg-white border border-[#E2E5E1] rounded-xl overflow-hidden`}
        >
          <div className="p-4 sm:p-5 border-b border-[#E2E5E1] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-[#6B726D] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Поиск льготника по ФИО или номеру справки"
                placeholder="Поиск по ФИО или № справки..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D4D9D2] text-sm focus:outline-none focus:border-[#15803d]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as BenefitCategory | 'all')}
                aria-label="Фильтр по категории льготы"
                className="px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-xs font-medium focus:outline-none focus:border-[#15803d]"
              >
                <option value="all">Все категории</option>
                {CATEGORY_ENTRIES.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
                }
                aria-label="Фильтр по статусу льготы"
                className="px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-xs font-medium focus:outline-none focus:border-[#15803d]"
              >
                <option value="all">Все статусы</option>
                <option value="active">Действует</option>
                <option value="inactive">Приостановлена</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] text-xs font-semibold text-[#525C55]">
                  <th className="py-3 px-3.5">ФИО льготника</th>
                  <th className="py-3 px-3.5">Категория / Справка</th>
                  <th className="py-3 px-3.5 text-right">Лимит / день</th>
                  <th className="py-3 px-3.5 text-right">Выдач</th>
                  <th className="py-3 px-3.5">Статус</th>
                  {canEdit && <th className="py-3 px-3.5 text-right">Действия</th>}
                </tr>
              </thead>
              <tbody data-testid="benefits-table-body" className="divide-y divide-[#E2E5E1]">
                {filteredRecipients.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canEdit ? 6 : 5}
                      className="py-10 px-4 text-center text-sm text-[#525C55]"
                    >
                      По заданному фильтру записи в БД льготников не найдены.
                    </td>
                  </tr>
                ) : (
                  filteredRecipients.map((r) => {
                    const stat = usageMap.get(r.id);
                    const recipientOrders = ordersByRecipient.get(r.id) ?? [];
                    const isHistoryOpen = expandedHistoryId === r.id;
                    const remaining = Math.max(0, r.dailyLimit - (stat?.todaySum ?? 0));
                    const isExpired = r.validUntil < todayIso;

                    return (
                      <React.Fragment key={r.id}>
                        <tr className="hover:bg-[#FAFBF9]">
                          <td className="py-3 px-3.5">
                            <p className="font-semibold text-[#18201B]">{r.fullName}</p>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <span
                                className={`text-[11px] font-mono tabular-nums ${
                                  isExpired ? 'text-[#dc2626] font-semibold' : 'text-[#6B726D]'
                                }`}
                              >
                                {isExpired ? `Истекла ${r.validUntil}` : `До ${r.validUntil}`}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedHistoryId(isHistoryOpen ? null : r.id)
                                }
                                aria-expanded={isHistoryOpen}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803d] hover:underline cursor-pointer"
                              >
                                <History className="w-3 h-3" aria-hidden="true" />
                                <span>Чеки ({recipientOrders.length})</span>
                                <ChevronDown
                                  className={`w-3 h-3 transition-transform ${
                                    isHistoryOpen ? 'rotate-180' : ''
                                  }`}
                                  aria-hidden="true"
                                />
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            <p className="text-xs font-medium text-[#18201B]">
                              {BENEFIT_CATEGORY_LABELS[r.category]}
                            </p>
                            <p className="text-[11px] font-mono text-[#6B726D] tabular-nums">
                              {r.documentNumber}
                            </p>
                          </td>
                          <td className="py-3 px-3.5 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                            {formatRub(r.dailyLimit)}
                            <div
                              className={`text-[10px] ${
                                remaining === 0 ? 'text-[#dc2626] font-semibold' : 'text-[#15803d]'
                              }`}
                            >
                              {remaining === 0 ? 'Лимит исчерпан' : `Ост. ${formatRub(remaining)}`}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                            {stat && stat.todayCount > 0 ? (
                              <span className="text-[#d97706] font-semibold">
                                {stat.todayCount} ({formatRub(stat.todaySum)})
                              </span>
                            ) : (
                              <span className="text-[#6B726D]">0</span>
                            )}
                            <div className="text-[10px] text-[#6B726D]">
                              Всего: {stat?.totalCount ?? 0}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium border ${
                                r.active
                                  ? 'bg-[#F0FDF4] text-[#15803d] border-[#BBF7D0]'
                                  : 'bg-[#F3F4F6] text-[#525C55] border-[#E2E5E1]'
                              }`}
                            >
                              {r.active ? (
                                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>{r.active ? 'Активна' : 'Пауза'}</span>
                            </span>
                          </td>
                          {canEdit && (
                            <td className="py-3 px-3.5 text-right whitespace-nowrap">
                              {confirmDeleteId === r.id ? (
                                <div className="inline-flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-md px-1.5 py-0.5">
                                  <span className="text-[11px] font-medium text-[#b91c1c]">
                                    Удалить?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDelete(r)}
                                    className="px-1.5 py-0.5 rounded bg-[#dc2626] text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Да
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-1.5 py-0.5 rounded bg-white border border-[#D4D9D2] text-[11px] text-[#18201B] cursor-pointer"
                                  >
                                    Нет
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleBenefitRecipientActive(r.id)}
                                    className="px-2 py-1 rounded-md border border-[#D4D9D2] text-xs font-medium text-[#18201B] hover:bg-[#F6F7F5] cursor-pointer"
                                  >
                                    {r.active ? 'Пауза' : 'Вкл.'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startEdit(r)}
                                    aria-label={`Редактировать: ${r.fullName}`}
                                    className="p-1.5 rounded-md border border-[#D4D9D2] text-[#525C55] hover:text-[#15803d] cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={recipientOrders.length > 0}
                                    onClick={() => {
                                      if (recipientOrders.length === 0) {
                                        setConfirmDeleteId(r.id);
                                      }
                                    }}
                                    title={
                                      recipientOrders.length > 0
                                        ? 'Нельзя удалить: есть история чеков — используйте «Пауза»'
                                        : 'Удалить запись'
                                    }
                                    aria-label={`Удалить: ${r.fullName}`}
                                    className={`p-1.5 rounded-md border ${
                                      recipientOrders.length > 0
                                        ? 'border-[#E2E5E1] text-[#A0A8A2] bg-[#FAFBF9] cursor-not-allowed'
                                        : 'border-[#FECACA] text-[#b91c1c] hover:bg-[#FEF2F2] cursor-pointer'
                                    }`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                        {isHistoryOpen && (
                          <tr className="bg-[#FAFBF9]">
                            <td colSpan={canEdit ? 6 : 5} className="px-4 py-3">
                              <p className="text-xs font-semibold text-[#18201B] mb-2">
                                История льготных чеков: {r.fullName}
                              </p>
                              {recipientOrders.length === 0 ? (
                                <p className="text-xs text-[#6B726D]">
                                  По данному льготнику еще не пробивалось чеков.
                                </p>
                              ) : (
                                <ul className="space-y-1.5 text-xs">
                                  {recipientOrders.slice(0, 10).map((ord) => (
                                    <li
                                      key={ord.id}
                                      className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg border ${
                                        ord.status === 'voided'
                                          ? 'bg-[#FEF2F2]/60 border-[#FECACA] text-[#6B726D]'
                                          : 'bg-white border-[#E2E5E1]'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-mono font-semibold text-[#15803d]">
                                          №{formatTicketNumber(ord.ticketNumber)}
                                        </span>
                                        <span className="font-mono text-[11px] text-[#525C55]">
                                          {ord.createdAt}
                                        </span>
                                        <span className="text-[11px] text-[#525C55]">
                                          ({SERVING_MODE_LABELS[ord.servingMode ?? 'dine_in']})
                                        </span>
                                        <span className="text-[#18201B]">
                                          {ord.items
                                            .map((i) => `${i.dishName} ×${i.quantity}`)
                                            .join(', ')}
                                        </span>
                                      </div>
                                      <div className="font-mono tabular-nums whitespace-nowrap">
                                        {ord.status === 'voided' ? (
                                          <span className="text-[#dc2626] font-semibold">
                                            Возврат{ord.voidReason ? ` (${ord.voidReason})` : ''}
                                          </span>
                                        ) : (
                                          <span>
                                            Бюджет:{' '}
                                            <strong className="text-[#d97706]">
                                              {formatRub(
                                                ord.subsidyCoveredAmount ?? ord.totalAmount
                                              )}
                                            </strong>
                                            {ord.customerPayAmount > 0 && (
                                              <span className="text-[#525C55]">
                                                {' '}
                                                + доплата {formatRub(ord.customerPayAmount)}
                                              </span>
                                            )}
                                          </span>
                                        )}
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Форма добавления / редактирования льготника (только Администратор) */}
        {canEdit && (
          <div className="xl:col-span-4 bg-white border border-[#E2E5E1] rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-[#18201B]">
                  {editingId ? 'Редактировать льготника' : 'Добавить в БД льготников'}
                </h2>
                <p className="text-xs text-[#525C55] mt-0.5">
                  Запись сразу появится на кассе при выборе «Льгота»
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-[#525C55] hover:text-[#18201B] underline cursor-pointer"
                >
                  Отмена
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              <div>
                <label
                  htmlFor="ben-fullname"
                  className="block text-xs font-semibold text-[#18201B] mb-1"
                >
                  ФИО льготника <span className="text-[#dc2626]">*</span>
                </label>
                <input
                  id="ben-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setFormErrors((p) => ({ ...p, fullName: undefined }));
                  }}
                  placeholder="Например: Соколов Андрей Викторович"
                  className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none ${
                    formErrors.fullName
                      ? 'border-[#dc2626]'
                      : 'border-[#D4D9D2] focus:border-[#15803d]'
                  }`}
                />
                {formErrors.fullName && (
                  <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                    {formErrors.fullName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="ben-category"
                  className="block text-xs font-semibold text-[#18201B] mb-1"
                >
                  Категория льготы
                </label>
                <select
                  id="ben-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BenefitCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-sm focus:outline-none focus:border-[#15803d]"
                >
                  {CATEGORY_ENTRIES.map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="ben-doc"
                    className="block text-xs font-semibold text-[#18201B] mb-1"
                  >
                    № справки / уд. <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="ben-doc"
                    type="text"
                    value={documentNumber}
                    onChange={(e) => {
                      setDocumentNumber(e.target.value);
                      setFormErrors((p) => ({ ...p, documentNumber: undefined }));
                    }}
                    placeholder="СПР-2026-145"
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono focus:outline-none ${
                      formErrors.documentNumber
                        ? 'border-[#dc2626]'
                        : 'border-[#D4D9D2] focus:border-[#15803d]'
                    }`}
                  />
                  {formErrors.documentNumber && (
                    <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                      {formErrors.documentNumber}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="ben-limit"
                    className="block text-xs font-semibold text-[#18201B] mb-1"
                  >
                    Лимит / день (₽) <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="ben-limit"
                    type="number"
                    min="50"
                    max="2000"
                    value={dailyLimitStr}
                    onChange={(e) => {
                      setDailyLimitStr(e.target.value);
                      setFormErrors((p) => ({ ...p, dailyLimitStr: undefined }));
                    }}
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums focus:outline-none ${
                      formErrors.dailyLimitStr
                        ? 'border-[#dc2626]'
                        : 'border-[#D4D9D2] focus:border-[#15803d]'
                    }`}
                  />
                  {formErrors.dailyLimitStr && (
                    <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                      {formErrors.dailyLimitStr}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="ben-valid"
                  className="block text-xs font-semibold text-[#18201B] mb-1"
                >
                  Действует до <span className="text-[#dc2626]">*</span>
                </label>
                <input
                  id="ben-valid"
                  type="date"
                  value={validUntil}
                  onChange={(e) => {
                    setValidUntil(e.target.value);
                    setFormErrors((p) => ({ ...p, validUntil: undefined }));
                  }}
                  className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums focus:outline-none ${
                    formErrors.validUntil
                      ? 'border-[#dc2626]'
                      : 'border-[#D4D9D2] focus:border-[#15803d]'
                  }`}
                />
                {formErrors.validUntil && (
                  <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                    {formErrors.validUntil}
                  </p>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#18201B] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#15803d]"
                />
                <span>Льгота активна (доступна для пробития на кассе)</span>
              </label>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{editingId ? 'Сохранить изменения' : 'Добавить в БД льготников'}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
