import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Edit3,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { WAREHOUSE_CATEGORIES, WAREHOUSE_UNITS } from '../../data/seedData';
import { useCanteen } from '../../store/CanteenContext';
import type {
  StockStatus,
  WarehouseCategory,
  WarehouseItem,
  WarehouseOperationType,
  WarehouseUnit,
} from '../../types/canteen';
import {
  formatRub,
  getDishesAffectedByWarehouseItem,
  getStockStatus,
  getStockStatusLabel,
  validateWarehouseForm,
  type WarehouseValidationErrors,
} from '../../utils/canteenLogic';

type JournalFilter = 'all' | 'receipt' | 'writeoff' | 'pos_auto' | 'manual';

/**
 * Модуль 4: «Склад продуктов».
 * Учет остатков (без горизонтального обрезания на 1440px), редактирование и защищенное
 * удаление карточек, предупреждение о стоп-листе блюд при списании и фильтруемый журнал
 * операций с пагинацией.
 */
export const WarehouseModule: React.FC = () => {
  const { state, recordWarehouseOperation, updateWarehouseItem, deleteWarehouseItem } =
    useCanteen();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StockStatus | 'all'>('all');

  // Форма прихода / списания
  const [opType, setOpType] = useState<WarehouseOperationType>('receipt');
  const [selectedItemId, setSelectedItemId] = useState<string>(state.warehouse[0]?.id ?? '');
  const [quantityStr, setQuantityStr] = useState('');
  const [reason, setReason] = useState('');
  const [formErrors, setFormErrors] = useState<WarehouseValidationErrors>({});
  const [formNotice, setFormNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Редактирование и двухшаговое удаление карточки склада
  const [editingItem, setEditingItem] = useState<WarehouseItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<WarehouseCategory>('Овощи');
  const [editUnit, setEditUnit] = useState<WarehouseUnit>('кг');
  const [editThresholdStr, setEditThresholdStr] = useState('');
  const [editPriceStr, setEditPriceStr] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Поиск, фильтр и пагинация журнала складских операций
  const [journalSearch, setJournalSearch] = useState('');
  const [journalFilter, setJournalFilter] = useState<JournalFilter>('all');
  const [journalLimit, setJournalLimit] = useState(25);

  useEffect(() => {
    if (!selectedItemId || !state.warehouse.some((w) => w.id === selectedItemId)) {
      setSelectedItemId(state.warehouse[0]?.id ?? '');
    }
  }, [selectedItemId, state.warehouse]);

  const stats = useMemo(() => {
    let ok = 0;
    let low = 0;
    let out = 0;
    let totalValue = 0;

    for (const item of state.warehouse) {
      const st = getStockStatus(item.quantity, item.minThreshold);
      if (st === 'ok') ok += 1;
      else if (st === 'low') low += 1;
      else out += 1;
      totalValue += item.quantity * item.pricePerUnit;
    }

    return { total: state.warehouse.length, ok, low, out, totalValue };
  }, [state.warehouse]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.warehouse.filter((item) => {
      const st = getStockStatus(item.quantity, item.minThreshold);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [searchQuery, state.warehouse, statusFilter]);

  const selectedItem = useMemo(
    () => state.warehouse.find((w) => w.id === selectedItemId),
    [selectedItemId, state.warehouse]
  );

  // Предупреждение о блюдах, которые уйдут в стоп-лист после планируемого списания
  const stopListPreview = useMemo(() => {
    if (opType !== 'writeoff' || !selectedItem) return [];
    const parsedQty = Number(quantityStr.replace(',', '.'));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) return [];
    const projectedQty = Math.max(0, Math.round((selectedItem.quantity - parsedQty) * 1000) / 1000);
    return getDishesAffectedByWarehouseItem(selectedItem.id, state.dishes, projectedQty)
      .willStopListDishes;
  }, [opType, quantityStr, selectedItem, state.dishes]);

  // Запрет смены ед. изм., если продукт привязан к техкартам или имеет ненулевой остаток
  const editingUnitLockReason = useMemo(() => {
    if (!editingItem) return null;
    const { usedInDishes } = getDishesAffectedByWarehouseItem(editingItem.id, state.dishes);
    if (usedInDishes.length > 0) {
      return `Зафиксировано: используется в техкартах (${usedInDishes.length}).`;
    }
    if (editingItem.quantity > 0) {
      return 'Зафиксировано при ненулевом остатке на складе.';
    }
    return null;
  }, [editingItem, state.dishes]);

  // Фильтрованный журнал складских операций
  const filteredOperations = useMemo(() => {
    const q = journalSearch.trim().toLowerCase();
    return state.warehouseOperations.filter((op) => {
      const isPosAuto =
        op.reason.startsWith('Автосписание по чеку') || op.reason.startsWith('Возврат чека');
      if (journalFilter === 'receipt' && op.type !== 'receipt') return false;
      if (journalFilter === 'writeoff' && op.type !== 'writeoff') return false;
      if (journalFilter === 'pos_auto' && !isPosAuto) return false;
      if (journalFilter === 'manual' && isPosAuto) return false;
      if (
        q &&
        !op.itemName.toLowerCase().includes(q) &&
        !op.reason.toLowerCase().includes(q) &&
        !op.performedBy.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [journalFilter, journalSearch, state.warehouseOperations]);

  const handleOperationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateWarehouseForm(
      {
        itemId: selectedItemId,
        type: opType,
        quantityStr,
        reason,
      },
      selectedItem
    );

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      setFormNotice(null);
      return;
    }

    const parsedQty = Number(quantityStr.replace(',', '.'));
    const res = recordWarehouseOperation({
      itemId: selectedItemId,
      type: opType,
      quantity: parsedQty,
      reason,
    });

    if (!res.ok) {
      setFormNotice({ type: 'error', text: res.error ?? 'Ошибка операции.' });
      return;
    }

    setQuantityStr('');
    setReason('');
    setFormErrors({});
    setFormNotice({
      type: 'success',
      text: `${opType === 'receipt' ? 'Приход' : 'Списание'} по позиции «${selectedItem?.name}» (${parsedQty} ${selectedItem?.unit}) успешно проведен.`,
    });
  };

  const quickSelectForOp = (itemId: string, type: WarehouseOperationType) => {
    setSelectedItemId(itemId);
    setOpType(type);
    setFormErrors({});
    setFormNotice(null);
  };

  const openEditModal = (item: WarehouseItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditCategory(item.category);
    setEditUnit(item.unit);
    setEditThresholdStr(String(item.minThreshold));
    setEditPriceStr(String(item.pricePerUnit));
    setEditError(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const minThreshold = Number(editThresholdStr.replace(',', '.'));
    const pricePerUnit = Number(editPriceStr.replace(',', '.'));
    const res = updateWarehouseItem({
      id: editingItem.id,
      name: editName,
      category: editCategory,
      unit: editUnit,
      minThreshold,
      pricePerUnit,
    });
    if (!res.ok) {
      setEditError(res.error ?? 'Ошибка сохранения карточки продукта.');
      return;
    }
    setFormNotice({
      type: 'success',
      text: `Карточка продукта «${editName.trim()}» обновлена.`,
    });
    setEditingItem(null);
  };

  const handleConfirmDelete = (item: WarehouseItem) => {
    const res = deleteWarehouseItem(item.id);
    setConfirmDeleteId(null);
    if (!res.ok) {
      setFormNotice({ type: 'error', text: res.error ?? 'Нельзя удалить позицию.' });
      return;
    }
    setFormNotice({
      type: 'success',
      text: `Позиция «${item.name}» удалена со склада.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Сводные KPI склада */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Номенклатура склада</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#18201B]">
            {stats.total}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">Позиций на учете</p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">В норме</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#15803d]">
            {stats.ok}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">Выше минимального порога</p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Требуют закупки</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#d97706]">
            {stats.low + stats.out}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">
            Заканчивается: {stats.low} · Нет: {stats.out}
          </p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Стоимость остатков</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#18201B]">
            {formatRub(stats.totalValue)}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">По учетным ценам</p>
        </div>
      </div>

      {/* Основная сетка: Компактная таблица остатков (без горизонтального обрезания!) + Форма Приход / Списание */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Таблица остатков продуктов */}
        <div className="xl:col-span-8 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#E2E5E1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search
                className="w-4 h-4 text-[#6B726D] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Поиск продукта на складе"
                placeholder="Поиск продукта или категории..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#D4D9D2] text-sm focus:outline-none focus:border-[#15803d]"
              />
            </div>

            <div
              role="group"
              aria-label="Фильтр остатков по статусу"
              className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F1F3F0] border border-[#E2E5E1]"
            >
              {(
                [
                  { value: 'all', label: 'Все' },
                  { value: 'ok', label: 'В норме' },
                  { value: 'low', label: 'Мало' },
                  { value: 'out', label: 'Нет' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === opt.value
                      ? 'bg-white text-[#18201B] shadow-xs'
                      : 'text-[#525C55] hover:text-[#18201B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div data-testid="warehouse-table-wrapper" className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] text-[11px] font-semibold text-[#525C55]">
                  <th className="py-2.5 px-3">Продукт / Категория</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Остаток / Мин.</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Цена</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Статус</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E1]">
                {filteredItems.map((item) => {
                  const status = getStockStatus(item.quantity, item.minThreshold);
                  return (
                    <tr key={item.id} className="hover:bg-[#FAFBF9]">
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-[#18201B] leading-snug">{item.name}</p>
                        <p className="text-[11px] text-[#6B726D]">{item.category}</p>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-[#18201B]">
                          {item.quantity} {item.unit}
                        </p>
                        <p className="text-[10px] text-[#6B726D]">
                          мин. {item.minThreshold} {item.unit}
                        </p>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-xs text-[#525C55] whitespace-nowrap">
                        {formatRub(item.pricePerUnit)}
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium border ${
                            status === 'ok'
                              ? 'bg-[#F0FDF4] text-[#15803d] border-[#BBF7D0]'
                              : status === 'low'
                                ? 'bg-[#FFFBEB] text-[#b45309] border-[#FDE68A]'
                                : 'bg-[#FEF2F2] text-[#b91c1c] border-[#FECACA]'
                          }`}
                        >
                          {status === 'ok' && (
                            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          {status === 'low' && (
                            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          {status === 'out' && (
                            <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>{getStockStatusLabel(status)}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-md px-1.5 py-0.5">
                            <span className="text-[11px] font-medium text-[#b91c1c]">Удалить?</span>
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(item)}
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
                              onClick={() => quickSelectForOp(item.id, 'receipt')}
                              aria-label={`Оформить приход: ${item.name}`}
                              title="Оформить приход"
                              className="px-1.5 py-1 rounded border border-[#D4D9D2] text-[11px] font-semibold text-[#15803d] hover:bg-[#F0FDF4] cursor-pointer"
                            >
                              + Приход
                            </button>
                            <button
                              type="button"
                              onClick={() => quickSelectForOp(item.id, 'writeoff')}
                              aria-label={`Оформить списание: ${item.name}`}
                              title="Оформить списание"
                              className="px-1.5 py-1 rounded border border-[#D4D9D2] text-[11px] font-semibold text-[#b45309] hover:bg-[#FFFBEB] cursor-pointer"
                            >
                              − Спис.
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label={`Редактировать продукт: ${item.name}`}
                              title="Редактировать карточку"
                              className="p-1 rounded border border-[#D4D9D2] text-[#525C55] hover:text-[#15803d] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={`Удалить продукт: ${item.name}`}
                              title="Удалить позицию"
                              className="p-1 rounded border border-[#FECACA] text-[#b91c1c] hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Форма прихода и списания продуктов */}
        <div className="xl:col-span-4 bg-white border border-[#E2E5E1] rounded-xl p-5">
          <h2 className="text-base font-bold text-[#18201B]">Оформление складской операции</h2>
          <p className="text-xs text-[#525C55] mt-0.5">
            Строгая проверка остатков, прогноз стоп-листа и фиксация в журнале
          </p>

          {/* Переключатель Приход / Списание */}
          <div className="mt-4 grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#F1F3F0] border border-[#E2E5E1]">
            <button
              type="button"
              onClick={() => {
                setOpType('receipt');
                setFormErrors({});
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                opType === 'receipt'
                  ? 'bg-[#15803d] text-white'
                  : 'text-[#525C55] hover:text-[#18201B]'
              }`}
            >
              <ArrowDownCircle className="w-4 h-4" aria-hidden="true" />
              <span>Приход</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpType('writeoff');
                setFormErrors({});
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                opType === 'writeoff'
                  ? 'bg-[#d97706] text-white'
                  : 'text-[#525C55] hover:text-[#18201B]'
              }`}
            >
              <ArrowUpCircle className="w-4 h-4" aria-hidden="true" />
              <span>Списание</span>
            </button>
          </div>

          {formNotice && (
            <div
              role={formNotice.type === 'error' ? 'alert' : 'status'}
              className={`mt-4 p-3 rounded-lg border text-xs ${
                formNotice.type === 'success'
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#b91c1c]'
              }`}
            >
              {formNotice.text}
            </div>
          )}

          <form onSubmit={handleOperationSubmit} noValidate className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="wh-item"
                className="block text-xs font-semibold text-[#18201B] mb-1"
              >
                Продукт
              </label>
              <select
                id="wh-item"
                value={selectedItemId}
                onChange={(e) => {
                  setSelectedItemId(e.target.value);
                  setFormErrors((prev) => ({ ...prev, itemId: undefined }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm bg-white focus:outline-none focus:border-[#15803d]"
              >
                {state.warehouse.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} (ост. {item.quantity} {item.unit})
                  </option>
                ))}
              </select>
              {formErrors.itemId && (
                <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                  {formErrors.itemId}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="wh-qty"
                className="block text-xs font-semibold text-[#18201B] mb-1"
              >
                Количество ({selectedItem?.unit ?? 'ед.'})
              </label>
              <input
                id="wh-qty"
                type="number"
                step="0.001"
                min="0"
                value={quantityStr}
                onChange={(e) => {
                  setQuantityStr(e.target.value);
                  setFormErrors((prev) => ({ ...prev, quantityStr: undefined }));
                }}
                placeholder="Например: 10"
                className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums focus:outline-none ${
                  formErrors.quantityStr
                    ? 'border-[#dc2626]'
                    : 'border-[#D4D9D2] focus:border-[#15803d]'
                }`}
              />
              {formErrors.quantityStr && (
                <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                  {formErrors.quantityStr}
                </p>
              )}
            </div>

            {/* Предупреждение о влиянии списания на стоп-лист кассы и меню */}
            {stopListPreview.length > 0 && (
              <div
                role="alert"
                data-testid="warehouse-stoplist-warning"
                className="flex items-start gap-2 p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]"
              >
                <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Внимание: блюда уйдут в стоп-лист!</p>
                  <p className="mt-0.5">
                    После списания на кассе и сайте станут недоступны:{' '}
                    {stopListPreview.map((d) => `«${d.name}»`).join(', ')}.
                  </p>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="wh-reason"
                className="block text-xs font-semibold text-[#18201B] mb-1"
              >
                Основание операции
              </label>
              <input
                id="wh-reason"
                type="text"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setFormErrors((prev) => ({ ...prev, reason: undefined }));
                }}
                placeholder={
                  opType === 'receipt'
                    ? 'Накладная №418 (ООО «БалашовМолПром»)'
                    : 'Списание на приготовление по меню дня'
                }
                className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none ${
                  formErrors.reason
                    ? 'border-[#dc2626]'
                    : 'border-[#D4D9D2] focus:border-[#15803d]'
                }`}
              />
              {formErrors.reason && (
                <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                  {formErrors.reason}
                </p>
              )}
            </div>

            <button
              type="submit"
              className={`w-full py-2.5 px-4 rounded-lg text-white text-sm font-medium transition-colors cursor-pointer ${
                opType === 'receipt'
                  ? 'bg-[#15803d] hover:bg-[#166534]'
                  : 'bg-[#d97706] hover:bg-[#b45309]'
              }`}
            >
              {opType === 'receipt' ? 'Провести приход' : 'Провести списание'}
            </button>
          </form>
        </div>
      </div>

      {/* Журнал складских операций с поиском, фильтром и пагинацией */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E5E1] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#18201B]">Журнал складских операций</h3>
            <p className="text-xs text-[#525C55] mt-0.5">
              Показано {Math.min(journalLimit, filteredOperations.length)} из{' '}
              {filteredOperations.length} (всего в базе: {state.warehouseOperations.length})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#6B726D] absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={journalSearch}
                onChange={(e) => {
                  setJournalSearch(e.target.value);
                  setJournalLimit(25);
                }}
                aria-label="Поиск по журналу складских операций"
                placeholder="Поиск по продукту, чеку..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[#D4D9D2] text-xs focus:outline-none focus:border-[#15803d]"
              />
            </div>
            <select
              value={journalFilter}
              onChange={(e) => {
                setJournalFilter(e.target.value as JournalFilter);
                setJournalLimit(25);
              }}
              aria-label="Фильтр журнала складских операций"
              className="px-2.5 py-1.5 rounded-lg border border-[#D4D9D2] bg-white text-xs font-medium"
            >
              <option value="all">Все операции</option>
              <option value="receipt">Только приход</option>
              <option value="writeoff">Только списание</option>
              <option value="pos_auto">Автосписание / возвраты кассы</option>
              <option value="manual">Ручные операции склада</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] text-xs font-semibold text-[#525C55]">
                <th className="py-2.5 px-4">Дата и время</th>
                <th className="py-2.5 px-4">Тип</th>
                <th className="py-2.5 px-4">Продукт</th>
                <th className="py-2.5 px-4 text-right">Количество</th>
                <th className="py-2.5 px-4 text-right">Сумма</th>
                <th className="py-2.5 px-4">Основание</th>
                <th className="py-2.5 px-4">Ответственный</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5E1]">
              {filteredOperations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-xs text-[#525C55]">
                    Операции по заданному фильтру не найдены.
                  </td>
                </tr>
              ) : (
                filteredOperations.slice(0, journalLimit).map((op) => (
                  <tr key={op.id} className="hover:bg-[#FAFBF9]">
                    <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-[#525C55] whitespace-nowrap">
                      {op.date}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          op.type === 'receipt' ? 'text-[#15803d]' : 'text-[#b45309]'
                        }`}
                      >
                        {op.type === 'receipt' ? 'Приход' : 'Списание'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#18201B]">{op.itemName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {op.type === 'receipt' ? '+' : '−'}
                      {op.quantity} {op.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#525C55] whitespace-nowrap">
                      {formatRub(op.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#525C55]">{op.reason}</td>
                    <td className="py-2.5 px-4 text-xs text-[#525C55] whitespace-nowrap">
                      {op.performedBy}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {filteredOperations.length > journalLimit && (
          <div className="px-5 py-3 border-t border-[#E2E5E1] bg-[#FAFBF9] flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setJournalLimit((prev) => prev + 25)}
              className="px-3.5 py-1.5 rounded-lg border border-[#D4D9D2] bg-white hover:bg-[#F1F3F0] text-xs font-semibold text-[#18201B] cursor-pointer"
            >
              Показать ещё (+25)
            </button>
            <button
              type="button"
              onClick={() => setJournalLimit(filteredOperations.length)}
              className="text-xs font-medium text-[#15803d] hover:underline cursor-pointer"
            >
              Показать все ({filteredOperations.length})
            </button>
          </div>
        )}
      </div>

      {/* Модальное окно редактирования карточки продукта склада */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-wh-modal-title"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md bg-white rounded-2xl border border-[#E2E5E1] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E5E1] flex items-center justify-between bg-[#FAFBF9]">
              <h3 id="edit-wh-modal-title" className="text-base font-bold text-[#18201B]">
                Редактирование карточки продукта
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Закрыть окно редактирования"
                className="w-8 h-8 rounded-lg text-[#525C55] hover:bg-[#E2E5E1]/60 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              {editError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#b91c1c]"
                >
                  {editError}
                </div>
              )}
              <div>
                <label htmlFor="edit-wh-name" className="block text-xs font-semibold mb-1">
                  Наименование
                </label>
                <input
                  id="edit-wh-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-wh-cat" className="block text-xs font-semibold mb-1">
                    Категория
                  </label>
                  <select
                    id="edit-wh-cat"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as WarehouseCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-sm"
                  >
                    {WAREHOUSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-wh-unit" className="block text-xs font-semibold mb-1">
                    Ед. изм.
                  </label>
                  <select
                    id="edit-wh-unit"
                    value={editUnit}
                    disabled={Boolean(editingUnitLockReason)}
                    onChange={(e) => setEditUnit(e.target.value as WarehouseUnit)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-sm disabled:bg-[#F1F3F0] disabled:text-[#6B726D] disabled:cursor-not-allowed"
                  >
                    {WAREHOUSE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  {editingUnitLockReason && (
                    <p
                      data-testid="edit-wh-unit-lock-note"
                      className="mt-1 text-[11px] text-[#6B726D] leading-snug"
                    >
                      {editingUnitLockReason}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-wh-min" className="block text-xs font-semibold mb-1">
                    Мин. порог ({editUnit})
                  </label>
                  <input
                    id="edit-wh-min"
                    type="number"
                    step="0.001"
                    min="0"
                    value={editThresholdStr}
                    onChange={(e) => setEditThresholdStr(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="edit-wh-price" className="block text-xs font-semibold mb-1">
                    Цена / ед. (₽)
                  </label>
                  <input
                    id="edit-wh-price"
                    type="number"
                    step="1"
                    min="1"
                    value={editPriceStr}
                    onChange={(e) => setEditPriceStr(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-lg border border-[#D4D9D2] text-xs font-semibold text-[#18201B] hover:bg-[#F6F7F5] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
