import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Minus,
  PackageMinus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
  BENEFIT_CATEGORY_LABELS,
  DISH_CATEGORY_LABELS,
  getIsoDateOffset,
  MEAL_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  SERVING_MODE_LABELS,
} from '../../data/seedData';
import { useCanteen } from '../../store/CanteenContext';
import type {
  CanteenOrder,
  CoPayMethod,
  Dish,
  DishCategory,
  MealType,
  OrderLineItem,
  PaymentMethod,
  ServingMode,
} from '../../types/canteen';
import {
  calculateCartTotals,
  calculateComplexLunchDiscount,
  checkBenefitDailyLimit,
  evaluateOrderStockDeductions,
  formatIngredientAmount,
  formatRub,
  formatTicketNumber,
  getDishStockAvailability,
  selectComplexLunchPresetDishes,
  splitOrderFinancials,
} from '../../utils/canteenLogic';
import { ReceiptTicketModal } from './ReceiptTicketModal';

const CATEGORY_FILTERS: Array<{ value: DishCategory | 'all'; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'first', label: 'Первое' },
  { value: 'second', label: 'Второе' },
  { value: 'side', label: 'Гарнир' },
  { value: 'drink', label: 'Напиток' },
  { value: 'bakery', label: 'Выпечка' },
];

const VOID_REASON_PRESETS = [
  'Ошибка кассира',
  'Отказ посетителя',
  'Замена блюда',
] as const;

/**
 * Модуль 3: «Касса и выдача (РМК продавца)».
 * Реальный сценарий работы столовой: продавец-кассир быстро набирает заказанные
 * посетителем блюда (кликом или вводом кода + Enter), применяет скидку комплексного
 * обеда, выбирает оплату (наличные со строгим вводом суммы, карта, льгота с лимитом
 * и опциональной доплатой разницы), пробивает чек с отрывным талоном и оформляет
 * возвраты через подтверждение с указанием причины.
 */
export const PosModule: React.FC = () => {
  const { state, posDraft, setPosDraft, resetPosDraft, createOrder, voidOrder } = useCanteen();

  // Живая дата смены (автообновление при переходе через полночь)
  const [todayIso, setTodayIso] = useState<string>(() => getIsoDateOffset(0));
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = getIsoDateOffset(0);
      setTodayIso((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Фильтры быстрого каталога блюд на кассе
  const [mealFilter, setMealFilter] = useState<MealType | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<DishCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [benefitSearch, setBenefitSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSuccessMsg, setLastSuccessMsg] = useState<string | null>(null);

  // Раскрытые выпадающие списки «Состав» у карточек блюд
  const [expandedDishIds, setExpandedDishIds] = useState<Record<string, boolean>>({});
  const [showDeductionsPanel, setShowDeductionsPanel] = useState(true);

  // Модальное окно печати чека и талона
  const [activeReceiptOrder, setActiveReceiptOrder] = useState<CanteenOrder | null>(null);

  // Модальное окно подтверждения возврата чека с обязательной причиной
  const [voidTargetOrder, setVoidTargetOrder] = useState<CanteenOrder | null>(null);
  const [voidReasonInput, setVoidReasonInput] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);

  const {
    cart,
    paymentMethod,
    coPayMethod,
    allowCoPay,
    servingMode,
    selectedBenefitId,
    cashInputStr,
    orderComment,
  } = posDraft;

  const setCart = (updater: OrderLineItem[] | ((prev: OrderLineItem[]) => OrderLineItem[])) => {
    setPosDraft((prev) => ({
      ...prev,
      cart: typeof updater === 'function' ? updater(prev.cart) : updater,
    }));
  };

  const setPaymentMethod = (pm: PaymentMethod) => {
    setPosDraft((prev) => ({
      ...prev,
      paymentMethod: pm,
      allowCoPay: pm === 'subsidy' ? prev.allowCoPay : false,
    }));
  };

  const setCoPayMethod = (cm: CoPayMethod) => {
    setPosDraft((prev) => ({ ...prev, coPayMethod: cm }));
  };

  const setAllowCoPay = (val: boolean) => {
    setPosDraft((prev) => ({ ...prev, allowCoPay: val, cashInputStr: val ? prev.cashInputStr : '' }));
  };

  const setServingMode = (mode: ServingMode) => {
    setPosDraft((prev) => ({ ...prev, servingMode: mode }));
  };

  const setSelectedBenefitId = (id: string) => {
    setPosDraft((prev) => ({ ...prev, selectedBenefitId: id, allowCoPay: false }));
  };

  const setCashInputStr = (val: string) => {
    setPosDraft((prev) => ({ ...prev, cashInputStr: val }));
  };

  const setOrderComment = (val: string) => {
    setPosDraft((prev) => ({ ...prev, orderComment: val }));
  };

  // Справочник продуктов склада и блюд для быстрого отображения состава и остатков
  const warehouseMap = useMemo(
    () => new Map(state.warehouse.map((w) => [w.id, w])),
    [state.warehouse]
  );
  const dishMap = useMemo(
    () => new Map(state.dishes.map((d) => [d.id, d])),
    [state.dishes]
  );

  // Активные льготники из БД льгот для быстрого выбора на кассе
  const activeRecipients = useMemo(
    () => state.benefitRecipients.filter((r) => r.active),
    [state.benefitRecipients]
  );

  const filteredRecipients = useMemo(() => {
    const q = benefitSearch.trim().toLowerCase();
    if (!q) return activeRecipients;
    return activeRecipients.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.documentNumber.toLowerCase().includes(q)
    );
  }, [activeRecipients, benefitSearch]);

  const selectedRecipient = useMemo(
    () => activeRecipients.find((r) => r.id === selectedBenefitId),
    [activeRecipients, selectedBenefitId]
  );

  // На кассе доступны только опубликованные в меню блюда
  const availableDishes = useMemo(
    () => state.dishes.filter((d) => d.published),
    [state.dishes]
  );

  const filteredDishes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableDishes.filter((d) => {
      if (mealFilter !== 'all' && d.mealType !== mealFilter) return false;
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      if (
        q &&
        !d.name.toLowerCase().includes(q) &&
        !d.code.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [availableDishes, categoryFilter, mealFilter, searchQuery]);

  const parsedCashReceived = useMemo(() => {
    if (!cashInputStr.trim()) return undefined;
    const n = Number(cashInputStr.replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  }, [cashInputStr]);

  // Автоматическая скидка комплексного обеда (4 блюда комплекса = complexLunchPrice)
  const complexInfo = useMemo(
    () => calculateComplexLunchDiscount(cart, state.settings.complexLunchPrice),
    [cart, state.settings.complexLunchPrice]
  );

  // Предварительный итог заказа (до применения лимита льготы)
  const provisionalTotals = useMemo(
    () =>
      calculateCartTotals(cart, paymentMethod, undefined, {
        discountAmount: complexInfo.discountAmount,
      }),
    [cart, complexInfo.discountAmount, paymentMethod]
  );

  // Сводка текущей смены (сегодняшние чеки)
  const todayOrders = useMemo(
    () => state.orders.filter((o) => o.date === todayIso),
    [state.orders, todayIso]
  );

  // Использованная сегодня сумма бюджетной льготы по каждому льготнику
  const usedTodayByRecipient = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of todayOrders) {
      if (o.status === 'paid' && o.paymentMethod === 'subsidy' && o.benefitRecipientId) {
        const usedPart = o.subsidyCoveredAmount ?? o.totalAmount;
        map.set(o.benefitRecipientId, (map.get(o.benefitRecipientId) ?? 0) + usedPart);
      }
    }
    return map;
  }, [todayOrders]);

  // Строгий расчет дневного лимита для выбранного льготника с учетом текущего чека
  const benefitLimitCheck = useMemo(() => {
    if (paymentMethod !== 'subsidy' || !selectedRecipient) return null;
    return checkBenefitDailyLimit(
      selectedRecipient,
      state.orders,
      todayIso,
      provisionalTotals.totalAmount
    );
  }, [paymentMethod, provisionalTotals.totalAmount, selectedRecipient, state.orders, todayIso]);

  const canUseCoPay = Boolean(
    paymentMethod === 'subsidy' &&
      benefitLimitCheck &&
      !benefitLimitCheck.isExpired &&
      benefitLimitCheck.isOverLimit &&
      benefitLimitCheck.remainingBefore > 0
  );

  const effectiveAllowCoPay = canUseCoPay && allowCoPay;
  const subsidyCoverLimit =
    paymentMethod === 'subsidy' && benefitLimitCheck
      ? effectiveAllowCoPay
        ? benefitLimitCheck.remainingBefore
        : provisionalTotals.totalAmount
      : undefined;

  // Финальный расчет корзины (строгий ввод наличных + скидка комплекса + доплата сверх льготы)
  const cartTotals = useMemo(
    () =>
      calculateCartTotals(cart, paymentMethod, parsedCashReceived, {
        discountAmount: complexInfo.discountAmount,
        subsidyCoverLimit,
        coPayMethod: effectiveAllowCoPay ? coPayMethod : undefined,
      }),
    [
      cart,
      coPayMethod,
      complexInfo.discountAmount,
      effectiveAllowCoPay,
      parsedCashReceived,
      paymentMethod,
      subsidyCoverLimit,
    ]
  );

  // Живой расчет автосписания продуктов со склада по составу текущего чека
  const orderStockEval = useMemo(
    () => evaluateOrderStockDeductions(cart, state.dishes, state.warehouse),
    [cart, state.dishes, state.warehouse]
  );

  // Карта уже зарезервированных в текущем чеке продуктов склада
  const reservedByWarehouseId = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of orderStockEval.rows) {
      map.set(row.warehouseItemId, row.required);
    }
    return map;
  }, [orderStockEval.rows]);

  const isBlockedByBenefitLimit = Boolean(
    paymentMethod === 'subsidy' &&
      benefitLimitCheck &&
      (benefitLimitCheck.isExpired || (benefitLimitCheck.isOverLimit && !effectiveAllowCoPay))
  );
  const isBlockedByStock = cart.length > 0 && !orderStockEval.ok;
  const isBlockedByCash =
    cart.length > 0 && (cartTotals.needsCashInput || cartTotals.cashShortage > 0);
  const needsCashPaymentSection =
    paymentMethod === 'cash' ||
    (effectiveAllowCoPay && coPayMethod === 'cash' && cartTotals.customerPayAmount > 0);

  const shiftStats = useMemo(() => {
    let paidCount = 0;
    let cashTotal = 0;
    let cardTotal = 0;
    let subsidyBudgetTotal = 0;
    let subsidyCount = 0;

    for (const o of todayOrders) {
      if (o.status === 'voided') continue;
      paidCount += 1;
      const fin = splitOrderFinancials(o);
      cashTotal += fin.cash;
      cardTotal += fin.card;
      subsidyBudgetTotal += fin.subsidy;
      if (o.paymentMethod === 'subsidy') subsidyCount += 1;
    }
    return {
      paidCount,
      actualRegisterRevenue: cashTotal + cardTotal,
      cashTotal,
      cardTotal,
      subsidyBudgetTotal,
      subsidyCount,
    };
  }, [todayOrders]);

  // Переключение выезжающего списка «Состав» у конкретного блюда
  const toggleDishComposition = (dishId: string) => {
    setExpandedDishIds((prev) => ({ ...prev, [dishId]: !prev[dishId] }));
  };

  // Добавление блюда в текущий заказ (+1) с проверкой достаточности продуктов на складе
  const addDishToCart = (dish: Dish) => {
    const avail = getDishStockAvailability(dish, state.warehouse, reservedByWarehouseId);
    if (!avail.canAddOne) {
      const missingText = avail.missingIngredients
        .map((m) => `${m.itemName} (ост. ${m.available} ${m.unit})`)
        .join(', ');
      setErrorMsg(
        `Нельзя добавить «${dish.name}»: недостаточно продуктов на складе (${missingText}).`
      );
      return;
    }

    setErrorMsg(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.dishId === dish.id);
      if (existing) {
        return prev.map((i) =>
          i.dishId === dish.id
            ? {
                ...i,
                quantity: i.quantity + 1,
                lineTotal: (i.quantity + 1) * i.unitPrice,
              }
            : i
        );
      }
      return [
        ...prev,
        {
          dishId: dish.id,
          dishCode: dish.code,
          dishName: dish.name,
          category: dish.category,
          weightGrams: dish.weightGrams,
          unitPrice: dish.price,
          quantity: 1,
          lineTotal: dish.price,
        },
      ];
    });
  };

  // Быстрый ввод с клавиатуры: Enter добавляет блюдо по точному кассовому коду или единственному совпадению
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exactCodeMatch = availableDishes.find((d) => d.code.toLowerCase() === q);
    const candidate = exactCodeMatch ?? (filteredDishes.length === 1 ? filteredDishes[0] : null);
    if (candidate) {
      e.preventDefault();
      addDishToCart(candidate);
      setSearchQuery('');
    }
  };

  // Изменение количества позиции в заказе
  const updateItemQty = (dishId: string, delta: number) => {
    if (delta > 0) {
      const dish = dishMap.get(dishId);
      if (dish) {
        const avail = getDishStockAvailability(dish, state.warehouse, reservedByWarehouseId);
        if (!avail.canAddOne) {
          const missingText = avail.missingIngredients
            .map((m) => `${m.itemName} (ост. ${m.available} ${m.unit})`)
            .join(', ');
          setErrorMsg(
            `Недостаточно продуктов на складе для еще одной порции «${dish.name}» (${missingText}).`
          );
          return;
        }
      }
    }

    setErrorMsg(null);
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.dishId !== dishId) return i;
          const nextQty = i.quantity + delta;
          return { ...i, quantity: nextQty, lineTotal: nextQty * i.unitPrice };
        })
        .filter((i) => i.quantity > 0)
    );
  };

  const removeItem = (dishId: string) => {
    setErrorMsg(null);
    setCart((prev) => prev.filter((i) => i.dishId !== dishId));
  };

  const clearCart = () => {
    resetPosDraft();
    setBenefitSearch('');
    setErrorMsg(null);
  };

  // Быстрый набор комплексного обеда (автоподбор доступных блюд по категориям + контроль склада)
  const addComplexLunchPreset = () => {
    const presetRes = selectComplexLunchPresetDishes(
      state.dishes,
      state.warehouse,
      reservedByWarehouseId
    );
    if (!presetRes.ok) {
      const missingLabels = presetRes.missingCategories
        .map((cat) => DISH_CATEGORY_LABELS[cat].toLowerCase())
        .join(', ');
      setErrorMsg(
        `Невозможно собрать комплексный обед: нет опубликованных блюд в наличии для категорий — ${missingLabels}.`
      );
      return;
    }

    const found = presetRes.dishes;
    const nextCart = [...cart];
    for (const d of found) {
      const idx = nextCart.findIndex((i) => i.dishId === d.id);
      if (idx >= 0) {
        nextCart[idx] = {
          ...nextCart[idx],
          quantity: nextCart[idx].quantity + 1,
          lineTotal: (nextCart[idx].quantity + 1) * nextCart[idx].unitPrice,
        };
      } else {
        nextCart.push({
          dishId: d.id,
          dishCode: d.code,
          dishName: d.name,
          category: d.category,
          weightGrams: d.weightGrams,
          unitPrice: d.price,
          quantity: 1,
          lineTotal: d.price,
        });
      }
    }

    const evalRes = evaluateOrderStockDeductions(nextCart, state.dishes, state.warehouse);
    if (!evalRes.ok) {
      const missingText = evalRes.shortages
        .map((s) => `${s.itemName} (нужно ${s.required} ${s.unit}, есть ${s.available} ${s.unit})`)
        .join(', ');
      setErrorMsg(`Недостаточно продуктов на складе для комплексного обеда: ${missingText}.`);
      return;
    }

    setErrorMsg(null);
    setCart(nextCart);
  };

  // Пробитие чека и печать талона на раздачу
  const handleCheckout = () => {
    if (cart.length === 0) {
      setErrorMsg('Выберите блюда из меню слева перед пробитием чека.');
      return;
    }

    if (paymentMethod === 'subsidy') {
      if (!selectedBenefitId || !selectedRecipient) {
        setErrorMsg('Выберите ФИО льготника из базы данных льгот перед пробитием талона.');
        return;
      }
      if (benefitLimitCheck?.isExpired) {
        setErrorMsg(
          `Срок действия справки льготника ${selectedRecipient.fullName} истек (${selectedRecipient.validUntil}).`
        );
        return;
      }
      if (benefitLimitCheck?.isOverLimit && !effectiveAllowCoPay) {
        setErrorMsg(
          `Превышен дневной лимит льготника ${selectedRecipient.fullName}: доступно ${formatRub(benefitLimitCheck.remainingBefore)}, а сумма чека ${formatRub(provisionalTotals.totalAmount)} (превышение на ${formatRub(benefitLimitCheck.exceededBy)}).`
        );
        return;
      }
    }

    if (cartTotals.needsCashInput) {
      setErrorMsg('Введите полученную сумму наличными или нажмите «Без сдачи».');
      return;
    }

    if (cartTotals.cashShortage > 0) {
      setErrorMsg(`Недостаточно внесенных наличных: не хватает ${formatRub(cartTotals.cashShortage)}.`);
      return;
    }

    if (!orderStockEval.ok) {
      const missingList = orderStockEval.shortages
        .map((s) => `${s.itemName} (нужно ${s.required} ${s.unit}, на складе ${s.available} ${s.unit})`)
        .join('; ');
      setErrorMsg(`Недостаточно продуктов на складе: ${missingList}.`);
      return;
    }

    const result = createOrder({
      items: cart,
      paymentMethod,
      servingMode,
      benefitRecipientId: paymentMethod === 'subsidy' ? selectedBenefitId : undefined,
      allowCoPay: effectiveAllowCoPay,
      coPayMethod: effectiveAllowCoPay ? coPayMethod : undefined,
      cashReceived: needsCashPaymentSection ? parsedCashReceived : undefined,
      comment: orderComment,
    });

    if (!result.ok || !result.order) {
      setErrorMsg(result.error ?? 'Не удалось пробить чек.');
      return;
    }

    const padded = formatTicketNumber(result.order.ticketNumber);
    const deductedDetails = result.deductedSummary?.length
      ? ` Автосписание склада: ${result.deductedSummary
          .slice(0, 4)
          .map((d) => `${d.itemName} −${d.amount} ${d.unit}`)
          .join(', ')}${result.deductedSummary.length > 4 ? ` и ещё ${result.deductedSummary.length - 4} поз.` : ''}.`
      : '';
    setLastSuccessMsg(
      `Пробит чек ${result.order.receiptNumber} · Выдан ТАЛОН №${padded} (${SERVING_MODE_LABELS[result.order.servingMode]}, ${formatRub(result.order.totalAmount)}).${deductedDetails}`
    );
    setActiveReceiptOrder(result.order);
    clearCart();
  };

  // Подтверждение возврата чека с обязательной причиной
  const openVoidModal = (order: CanteenOrder) => {
    setVoidTargetOrder(order);
    setVoidReasonInput('');
    setVoidError(null);
  };

  const handleConfirmVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTargetOrder) return;
    const res = voidOrder(voidTargetOrder.id, voidReasonInput);
    if (!res.ok) {
      setVoidError(res.error ?? 'Не удалось оформить возврат чека.');
      return;
    }
    setLastSuccessMsg(
      `Оформлен возврат чека ${voidTargetOrder.receiptNumber} (Талон №${formatTicketNumber(voidTargetOrder.ticketNumber)}). Продукты возвращены на склад.`
    );
    setVoidTargetOrder(null);
    setVoidReasonInput('');
    setVoidError(null);
  };

  const nextTicketPreview = formatTicketNumber(
    state.lastTicketDate !== todayIso ? 1 : state.nextTicketNumber
  );

  return (
    <div className="space-y-6">
      {/* Сводка текущей кассовой смены */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Следующий талон</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#15803d]">
            № {nextTicketPreview}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">Смена за {todayIso}</p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Пробито чеков сегодня</p>
          <p
            data-testid="shift-orders-count"
            className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#18201B]"
          >
            {shiftStats.paidCount}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5">
            Из них льготных талонов: {shiftStats.subsidyCount}
          </p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">В кассе (Нал + Карта)</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#18201B]">
            {formatRub(shiftStats.actualRegisterRevenue)}
          </p>
          <p className="text-[11px] text-[#6B726D] mt-0.5 tabular-nums">
            Нал: {formatRub(shiftStats.cashTotal)} · Карта: {formatRub(shiftStats.cardTotal)} · Льготы: {formatRub(shiftStats.subsidyBudgetTotal)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#525C55]">
            Быстрый ввод · {formatRub(state.settings.complexLunchPrice)}
          </p>
          <button
            type="button"
            onClick={addComplexLunchPreset}
            className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] hover:bg-[#FEF3C7] text-[#b45309] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>+ Комплексный обед</span>
          </button>
        </div>
      </div>

      {lastSuccessMsg && (
        <div
          role="status"
          className="no-print flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-sm text-[#166534]"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{lastSuccessMsg}</span>
          </div>
          {todayOrders[0] && (
            <button
              type="button"
              onClick={() => setActiveReceiptOrder(todayOrders[0])}
              className="px-3 py-1 rounded-md bg-white border border-[#BBF7D0] text-xs font-semibold text-[#15803d] hover:bg-[#F0FDF4] whitespace-nowrap cursor-pointer"
            >
              Открыть чек
            </button>
          )}
        </div>
      )}

      {/* Основная рабочая зона кассира: Слева плитки блюд — Справа сборка чека и оплата */}
      <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Левая панель (7 колонок): Быстрый выбор блюд */}
        <div className="xl:col-span-7 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#6B726D] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                aria-label="Поиск блюда по названию или кассовому коду"
                placeholder="Код (напр. 201 + Enter) или название блюда..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D4D9D2] text-sm focus:outline-none focus:border-[#15803d]"
              />
            </div>

            <div
              role="group"
              aria-label="Фильтр по приему пищи"
              className="inline-flex items-center p-1 rounded-lg bg-[#F1F3F0] border border-[#E2E5E1] self-start"
            >
              {(
                [
                  { value: 'all', label: 'Все' },
                  { value: 'breakfast', label: 'Завтрак' },
                  { value: 'lunch', label: 'Обед' },
                ] as const
              ).map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setMealFilter(m.value)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    mealFilter === m.value
                      ? 'bg-white text-[#18201B] shadow-xs'
                      : 'text-[#525C55] hover:text-[#18201B]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Фильтр категорий */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategoryFilter(cat.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === cat.value
                    ? 'bg-[#18201B] text-white border-[#18201B]'
                    : 'bg-white text-[#525C55] border-[#E2E5E1] hover:border-[#15803d] hover:text-[#15803d]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Плитки блюд для быстрого пробития с выезжающим списком «Состав» */}
          {filteredDishes.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#525C55] bg-[#FAFBF9] rounded-lg border border-[#E2E5E1]">
              Блюда по вашему запросу не найдены.
            </div>
          ) : (
            <div
              data-testid="pos-dish-grid"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-start"
            >
              {filteredDishes.map((dish) => {
                const inCart = cart.find((i) => i.dishId === dish.id);
                const stockAvail = getDishStockAvailability(
                  dish,
                  state.warehouse,
                  reservedByWarehouseId
                );
                const isExpanded = Boolean(expandedDishIds[dish.id]);
                const recipeCount = dish.recipe?.length ?? 0;
                const isOutOfStock = !stockAvail.canAddOne && !inCart;

                return (
                  <article
                    key={dish.id}
                    className={`rounded-xl border transition-colors flex flex-col overflow-hidden ${
                      isOutOfStock
                        ? 'border-[#FECACA] bg-[#FEF2F2]/40'
                        : inCart
                          ? 'border-[#15803d] bg-[#F0FDF4]/60'
                          : 'border-[#E2E5E1] bg-white hover:border-[#15803d]'
                    }`}
                  >
                    {/* Основная кликабельная область добавления блюда в чек */}
                    <button
                      type="button"
                      onClick={() => addDishToCart(dish)}
                      disabled={!stockAvail.canAddOne}
                      aria-label={`Добавить в чек: ${dish.name} (${dish.price} ₽)`}
                      className={`text-left p-3.5 flex-1 flex flex-col justify-between min-h-[108px] transition-colors ${
                        stockAvail.canAddOne
                          ? 'cursor-pointer hover:bg-[#FAFBF9]/80'
                          : 'cursor-not-allowed opacity-75'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#525C55]">
                          <span className="font-mono font-semibold text-[#15803d]">
                            #{dish.code} · {DISH_CATEGORY_LABELS[dish.category]}
                          </span>
                          {inCart ? (
                            <span className="px-1.5 py-0.5 rounded bg-[#15803d] text-white font-mono font-bold tabular-nums">
                              ×{inCart.quantity}
                            </span>
                          ) : isOutOfStock ? (
                            <span className="px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#b91c1c] text-[10px] font-semibold">
                              Нет продуктов
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-[#18201B] leading-snug line-clamp-2">
                          {dish.name}
                        </p>
                      </div>

                      <div className="mt-2.5 pt-2 border-t border-[#E2E5E1]/70 flex items-center justify-between text-xs">
                        <span className="text-[#6B726D] font-mono tabular-nums">
                          {dish.weightGrams} г · {MEAL_TYPE_LABELS[dish.mealType]}
                        </span>
                        <span className="text-sm font-bold font-mono tabular-nums text-[#18201B]">
                          {formatRub(dish.price)}
                        </span>
                      </div>
                    </button>

                    {/* Кнопка «Состав» с раскрывающимся списком ингредиентов со склада */}
                    <div className="border-t border-[#E2E5E1]/80 bg-[#FAFBF9]">
                      <button
                        type="button"
                        onClick={() => toggleDishComposition(dish.id)}
                        aria-expanded={isExpanded}
                        aria-controls={`dish-composition-${dish.id}`}
                        aria-label={`Состав блюда: ${dish.name}`}
                        className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-medium text-[#525C55] hover:text-[#15803d] hover:bg-[#F1F5F1] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Utensils className="w-3.5 h-3.5 text-[#15803d]" aria-hidden="true" />
                          <span>Состав</span>
                          {recipeCount > 0 && (
                            <span className="font-mono text-[11px] text-[#6B726D]">
                              ({recipeCount})
                            </span>
                          )}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[#6B726D] transition-transform duration-200 ${
                            isExpanded ? 'rotate-180 text-[#15803d]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isExpanded && (
                        <div
                          id={`dish-composition-${dish.id}`}
                          className="px-3.5 pb-3 pt-1.5 border-t border-[#E2E5E1]/70 bg-white space-y-1.5"
                        >
                          {dish.recipe && dish.recipe.length > 0 ? (
                            <>
                              <ul
                                data-testid={`dish-ingredients-${dish.id}`}
                                className="space-y-1 text-[11px]"
                              >
                                {dish.recipe.map((ing) => {
                                  const wh = warehouseMap.get(ing.warehouseItemId);
                                  const reserved =
                                    reservedByWarehouseId.get(ing.warehouseItemId) ?? 0;
                                  const liveRemaining = Math.max(
                                    0,
                                    Math.round(((wh?.quantity ?? 0) - reserved) * 1000) / 1000
                                  );
                                  const lacks =
                                    ing.amountPerPortion > liveRemaining + 0.0001;
                                  return (
                                    <li
                                      key={ing.warehouseItemId}
                                      className="flex items-start justify-between gap-2 leading-snug"
                                    >
                                      <span
                                        className={
                                          lacks
                                            ? 'text-[#b91c1c] font-medium'
                                            : 'text-[#18201B]'
                                        }
                                      >
                                        {wh?.name ?? ing.warehouseItemId}
                                      </span>
                                      <span className="font-mono tabular-nums text-right shrink-0">
                                        <span className="font-semibold text-[#18201B]">
                                          {formatIngredientAmount(
                                            ing.amountPerPortion,
                                            wh?.unit ?? 'кг'
                                          )}
                                        </span>
                                        <span
                                          className={`block text-[10px] ${
                                            lacks
                                              ? 'text-[#dc2626] font-semibold'
                                              : reserved > 0
                                                ? 'text-[#d97706]'
                                                : 'text-[#6B726D]'
                                          }`}
                                        >
                                          склад: {liveRemaining} {wh?.unit ?? 'кг'}
                                        </span>
                                      </span>
                                    </li>
                                  );
                                })}
                              </ul>
                              {stockAvail.maxAdditionalPortions < 10 && (
                                <p
                                  className={`text-[10px] font-medium pt-1 border-t border-[#E2E5E1]/60 ${
                                    stockAvail.maxAdditionalPortions === 0
                                      ? 'text-[#dc2626]'
                                      : 'text-[#b45309]'
                                  }`}
                                >
                                  {stockAvail.maxAdditionalPortions === 0
                                    ? 'Недостаточно продуктов на складе для добавления'
                                    : `Доступно еще порций со склада: ${stockAvail.maxAdditionalPortions}`}
                                </p>
                              )}
                            </>
                          ) : (
                            <p className="text-[11px] text-[#6B726D]">
                              Техкарта состава не задана ({dish.description})
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Правая панель (5 колонок): Текущий чек, оплата, сдача и кнопка печати */}
        <div className="xl:col-span-5 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden sticky top-20">
          <div className="px-5 py-4 border-b border-[#E2E5E1] flex items-center justify-between bg-[#FAFBF9]">
            <div>
              <h2 className="text-base font-bold text-[#18201B]">
                Текущий заказ · Талон №{nextTicketPreview}
              </h2>
              <p className="text-xs text-[#525C55]">
                Позиций в чеке:{' '}
                <span className="font-mono font-semibold">{cartTotals.totalItemsCount}</span>
              </p>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-medium text-[#b91c1c] hover:underline cursor-pointer"
              >
                Очистить
              </button>
            )}
          </div>

          <div className="p-4 space-y-3.5">
            {/* Список выбранных блюд */}
            {cart.length === 0 ? (
              <div className="py-8 px-4 text-center rounded-lg border border-dashed border-[#D4D9D2] bg-[#FAFBF9]">
                <p className="text-sm font-medium text-[#18201B]">Чек пока пуст</p>
                <p className="text-xs text-[#525C55] mt-1">
                  Нажимайте на блюда слева или введите кассовый код и нажмите Enter.
                </p>
              </div>
            ) : (
              <ul
                data-testid="pos-cart-list"
                className="divide-y divide-[#E2E5E1] max-h-48 overflow-y-auto pr-1"
              >
                {cart.map((item) => (
                  <li
                    key={item.dishId}
                    className="py-2 flex items-center justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-[#18201B] truncate">{item.dishName}</p>
                      <p className="text-xs text-[#6B726D] font-mono tabular-nums">
                        {formatRub(item.unitPrice)} × {item.quantity} ={' '}
                        <strong className="text-[#18201B]">{formatRub(item.lineTotal)}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.dishId, -1)}
                        aria-label={`Уменьшить количество: ${item.dishName}`}
                        className="w-7 h-7 rounded-md border border-[#D4D9D2] flex items-center justify-center text-[#18201B] hover:bg-[#F6F7F5] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.dishId, 1)}
                        aria-label={`Увеличить количество: ${item.dishName}`}
                        className="w-7 h-7 rounded-md border border-[#D4D9D2] flex items-center justify-center text-[#18201B] hover:bg-[#F6F7F5] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.dishId)}
                        aria-label={`Удалить из чека: ${item.dishName}`}
                        className="w-7 h-7 rounded-md text-[#b91c1c] hover:bg-[#FEF2F2] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Уведомление об автоматической скидке комплексного обеда */}
            {complexInfo.discountAmount > 0 && (
              <div
                data-testid="pos-complex-discount-badge"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534]"
              >
                <span className="font-semibold">
                  Скидка комплексного обеда (×{complexInfo.completeSets}):
                </span>
                <span className="font-mono font-bold tabular-nums">
                  −{formatRub(complexInfo.discountAmount)}
                </span>
              </div>
            )}

            {/* Живая панель автосписания продуктов со склада по составу текущего чека */}
            {cart.length > 0 && orderStockEval.rows.length > 0 && (
              <div
                data-testid="pos-live-stock-deductions"
                className={`rounded-lg border overflow-hidden ${
                  orderStockEval.ok
                    ? 'border-[#BBF7D0] bg-[#F0FDF4]/60'
                    : 'border-[#FECACA] bg-[#FEF2F2]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setShowDeductionsPanel((p) => !p)}
                  aria-expanded={showDeductionsPanel}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"
                >
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      orderStockEval.ok ? 'text-[#166534]' : 'text-[#b91c1c]'
                    }`}
                  >
                    <PackageMinus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Автосписание со склада ({orderStockEval.rows.length} прод.)
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      showDeductionsPanel ? 'rotate-180' : ''
                    } ${orderStockEval.ok ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}
                    aria-hidden="true"
                  />
                </button>
                {showDeductionsPanel && (
                  <ul className="px-3 pb-2.5 pt-1 border-t border-[#E2E5E1]/70 space-y-1 text-[11px] max-h-32 overflow-y-auto">
                    {orderStockEval.rows.map((row) => (
                      <li
                        key={row.warehouseItemId}
                        className="flex items-center justify-between gap-2 tabular-nums"
                      >
                        <span
                          className={`truncate ${
                            row.isShortage ? 'text-[#b91c1c] font-semibold' : 'text-[#18201B]'
                          }`}
                        >
                          {row.itemName}
                        </span>
                        <span className="font-mono shrink-0 whitespace-nowrap">
                          <span
                            className={
                              row.isShortage
                                ? 'text-[#dc2626] font-bold'
                                : 'text-[#b45309] font-semibold'
                            }
                          >
                            −{row.required} {row.unit}
                          </span>{' '}
                          <span className="text-[#525C55]">
                            ({row.available} → {row.remainingAfter} {row.unit})
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Выбор способа оплаты */}
            <div className="pt-3 border-t border-[#E2E5E1] space-y-3">
              <p className="text-xs font-semibold text-[#525C55]">Способ оплаты</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'cash', label: 'Наличные', icon: Banknote },
                    { id: 'card', label: 'Карта', icon: CreditCard },
                    { id: 'subsidy', label: 'Льгота', icon: Ticket },
                  ] as const
                ).map((pm) => {
                  const Icon = pm.icon;
                  const active = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(pm.id);
                        setErrorMsg(null);
                      }}
                      aria-pressed={active}
                      className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#15803d] text-white border-[#15803d]'
                          : 'bg-white text-[#525C55] border-[#D4D9D2] hover:border-[#15803d]'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      <span>{pm.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Выбор льготника из БД льгот (ФИО) + строгий контроль дневного лимита + доплата */}
              {paymentMethod === 'subsidy' && (
                <div
                  data-testid="pos-benefit-limit-panel"
                  className={`p-3 rounded-lg border space-y-2 ${
                    isBlockedByBenefitLimit
                      ? 'bg-[#FEF2F2] border-[#FECACA]'
                      : 'bg-[#FFFBEB] border-[#FDE68A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="pos-benefit-recipient"
                      className={`text-xs font-semibold ${
                        isBlockedByBenefitLimit ? 'text-[#991B1B]' : 'text-[#92400E]'
                      }`}
                    >
                      Льготник из БД (ФИО) <span className="text-[#dc2626]">*</span>
                    </label>
                    <span className="text-[11px] font-mono text-[#92400E] tabular-nums">
                      Активных: {activeRecipients.length}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={benefitSearch}
                    onChange={(e) => setBenefitSearch(e.target.value)}
                    placeholder="Быстрый поиск по ФИО или № справки..."
                    aria-label="Поиск льготника по ФИО"
                    className="w-full px-2.5 py-1.5 rounded-md border border-[#FCD34D] bg-white text-xs focus:outline-none focus:border-[#d97706]"
                  />
                  <select
                    id="pos-benefit-recipient"
                    value={selectedBenefitId}
                    onChange={(e) => {
                      setSelectedBenefitId(e.target.value);
                      setErrorMsg(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-md border border-[#FCD34D] bg-white text-xs font-medium text-[#18201B] focus:outline-none focus:border-[#d97706]"
                  >
                    <option value="">— Выберите ФИО из БД льготников —</option>
                    {filteredRecipients.map((r) => {
                      const used = usedTodayByRecipient.get(r.id) ?? 0;
                      const rem = Math.max(0, r.dailyLimit - used);
                      return (
                        <option key={r.id} value={r.id}>
                          {r.fullName} ({BENEFIT_CATEGORY_LABELS[r.category]} · ост. {rem} /{' '}
                          {r.dailyLimit} ₽)
                        </option>
                      );
                    })}
                  </select>

                  {selectedRecipient && benefitLimitCheck && (
                    <div className="pt-1 space-y-2">
                      <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
                        <div className="bg-white/90 rounded px-2 py-1 border border-[#E2E5E1]">
                          <span className="block text-[10px] text-[#525C55]">Лимит/день</span>
                          <strong className="font-mono text-[#18201B]">
                            {formatRub(benefitLimitCheck.dailyLimit)}
                          </strong>
                        </div>
                        <div className="bg-white/90 rounded px-2 py-1 border border-[#E2E5E1]">
                          <span className="block text-[10px] text-[#525C55]">Использовано</span>
                          <strong className="font-mono text-[#b45309]">
                            {formatRub(benefitLimitCheck.usedToday)}
                          </strong>
                        </div>
                        <div className="bg-white/90 rounded px-2 py-1 border border-[#E2E5E1]">
                          <span className="block text-[10px] text-[#525C55]">Остаток</span>
                          <strong
                            data-testid="pos-benefit-remaining"
                            className={`font-mono ${
                              (benefitLimitCheck.isOverLimit && !effectiveAllowCoPay) ||
                              benefitLimitCheck.remainingBefore === 0
                                ? 'text-[#dc2626]'
                                : 'text-[#15803d]'
                            }`}
                          >
                            {formatRub(benefitLimitCheck.remainingBefore)}
                          </strong>
                        </div>
                      </div>

                      {/* Полоса заполнения дневного лимита с учетом текущего чека */}
                      <div className="space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-white/90 overflow-hidden border border-[#E2E5E1]">
                          <div
                            className={`h-full transition-all duration-200 ${
                              benefitLimitCheck.isOverLimit && !effectiveAllowCoPay
                                ? 'bg-[#dc2626]'
                                : 'bg-[#15803d]'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                benefitLimitCheck.dailyLimit > 0
                                  ? Math.round(
                                      ((benefitLimitCheck.usedToday + cartTotals.subsidyCoveredAmount) /
                                        benefitLimitCheck.dailyLimit) *
                                        100
                                    )
                                  : 100
                              )}%`,
                            }}
                          />
                        </div>
                        {provisionalTotals.totalAmount > 0 && !benefitLimitCheck.isOverLimit && (
                          <p className="text-[11px] text-[#166534] font-mono tabular-nums">
                            После этого чека останется: {formatRub(benefitLimitCheck.remainingAfter)}
                          </p>
                        )}
                      </div>

                      {benefitLimitCheck.isExpired && (
                        <div
                          role="alert"
                          data-testid="pos-benefit-limit-error"
                          className="flex items-start gap-1.5 p-2 rounded-md bg-[#FEE2E2] border border-[#FECACA] text-[11px] font-semibold text-[#b91c1c]"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            Срок действия справки истек ({selectedRecipient.validUntil}). Пробить
                            льготный талон нельзя.
                          </span>
                        </div>
                      )}

                      {benefitLimitCheck.isOverLimit && !benefitLimitCheck.isExpired && (
                        <div className="space-y-2">
                          {!effectiveAllowCoPay && (
                            <div
                              role="alert"
                              data-testid="pos-benefit-limit-error"
                              className="flex items-start gap-1.5 p-2 rounded-md bg-[#FEE2E2] border border-[#FECACA] text-[11px] font-semibold text-[#b91c1c]"
                            >
                              <AlertTriangle
                                className="w-3.5 h-3.5 shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <span>
                                Превышен дневной лимит на {formatRub(benefitLimitCheck.exceededBy)}!
                                Доступно не более {formatRub(benefitLimitCheck.remainingBefore)} (в
                                чеке {formatRub(provisionalTotals.totalAmount)}).
                              </span>
                            </div>
                          )}

                          {canUseCoPay && (
                            <div className="p-2.5 rounded-md bg-white border border-[#FCD34D] space-y-2">
                              <label className="flex items-center gap-2 text-xs font-semibold text-[#18201B] cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  data-testid="pos-copay-toggle"
                                  checked={allowCoPay}
                                  onChange={(e) => {
                                    setAllowCoPay(e.target.checked);
                                    setErrorMsg(null);
                                  }}
                                  className="w-4 h-4 accent-[#15803d]"
                                />
                                <span>
                                  Оформить с доплатой разницы ({formatRub(benefitLimitCheck.exceededBy)})
                                </span>
                              </label>
                              {effectiveAllowCoPay && (
                                <div className="space-y-1.5 pt-1 border-t border-[#E2E5E1]">
                                  <p className="text-[11px] text-[#525C55]">
                                    Бюджет покроет{' '}
                                    <strong className="font-mono text-[#15803d]">
                                      {formatRub(cartTotals.subsidyCoveredAmount)}
                                    </strong>
                                    , доплата посетителем:{' '}
                                    <strong className="font-mono text-[#b45309]">
                                      {formatRub(cartTotals.customerPayAmount)}
                                    </strong>
                                  </p>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setCoPayMethod('cash')}
                                      className={`py-1.5 px-2 rounded border text-[11px] font-semibold cursor-pointer ${
                                        coPayMethod === 'cash'
                                          ? 'bg-[#15803d] text-white border-[#15803d]'
                                          : 'bg-[#FAFBF9] text-[#525C55] border-[#D4D9D2]'
                                      }`}
                                    >
                                      Доплата наличными
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setCoPayMethod('card')}
                                      className={`py-1.5 px-2 rounded border text-[11px] font-semibold cursor-pointer ${
                                        coPayMethod === 'card'
                                          ? 'bg-[#15803d] text-white border-[#15803d]'
                                          : 'bg-[#FAFBF9] text-[#525C55] border-[#D4D9D2]'
                                      }`}
                                    >
                                      Доплата картой
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Блок строгого ввода наличных и расчета сдачи (для наличных и наличной доплаты) */}
              {needsCashPaymentSection && (
                <div className="p-3 rounded-lg bg-[#FAFBF9] border border-[#E2E5E1] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="pos-cash-in" className="text-xs font-semibold text-[#18201B]">
                      {effectiveAllowCoPay ? 'Получено наличными (доплата, ₽)' : 'Получено от клиента (₽)'}
                    </label>
                    <input
                      id="pos-cash-in"
                      type="number"
                      min="0"
                      value={cashInputStr}
                      onChange={(e) => {
                        setCashInputStr(e.target.value);
                        setErrorMsg(null);
                      }}
                      placeholder={`от ${cartTotals.customerPayAmount || 0}`}
                      className="w-28 px-2.5 py-1.5 rounded-md border border-[#D4D9D2] bg-white text-right font-mono text-sm tabular-nums focus:outline-none focus:border-[#15803d]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCashInputStr(String(cartTotals.customerPayAmount))}
                      className="px-2 py-1 rounded border border-[#15803d]/40 bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#166534] text-[11px] font-semibold cursor-pointer"
                    >
                      Без сдачи
                    </button>
                    {[100, 200, 500, 1000].map((nom) => (
                      <button
                        key={nom}
                        type="button"
                        onClick={() => setCashInputStr(String(nom))}
                        className="px-2 py-1 rounded border border-[#D4D9D2] bg-white hover:bg-[#F1F3F0] text-[11px] font-mono tabular-nums cursor-pointer"
                      >
                        {nom} ₽
                      </button>
                    ))}
                  </div>
                  {cart.length > 0 && (
                    <div className="pt-1 border-t border-[#E2E5E1] flex justify-between text-xs">
                      {cartTotals.needsCashInput ? (
                        <span
                          data-testid="pos-cash-prompt"
                          className="text-[#b45309] font-medium"
                        >
                          Введите полученную сумму или нажмите «Без сдачи»
                        </span>
                      ) : cartTotals.cashShortage > 0 ? (
                        <span className="text-[#dc2626] font-semibold">
                          Не хватает: {formatRub(cartTotals.cashShortage)}
                        </span>
                      ) : (
                        <>
                          <span className="text-[#525C55]">Сдача посетителю:</span>
                          <span
                            data-testid="pos-change-amount"
                            className="font-mono font-bold text-[#15803d] tabular-nums"
                          >
                            {formatRub(cartTotals.cashChange ?? 0)}
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Комбобокс: Пометка на талон (Сразу в зале или С собой) */}
              <div className="grid grid-cols-1 gap-2">
                <div>
                  <label
                    htmlFor="pos-serving-mode"
                    className="block text-xs font-semibold text-[#18201B] mb-1"
                  >
                    Пометка на талон для раздачи
                  </label>
                  <select
                    id="pos-serving-mode"
                    value={servingMode}
                    onChange={(e) => setServingMode(e.target.value as ServingMode)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-xs font-medium text-[#18201B] focus:outline-none focus:border-[#15803d]"
                  >
                    <option value="dine_in">Сразу (в зале)</option>
                    <option value="takeaway">С собой (в контейнер)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pos-comment"
                    className="block text-xs font-medium text-[#525C55] mb-1"
                  >
                    Примечание повару (необязательно)
                  </label>
                  <input
                    id="pos-comment"
                    type="text"
                    value={orderComment}
                    onChange={(e) => setOrderComment(e.target.value)}
                    placeholder="Например: без подливы / без лука"
                    className="w-full px-3 py-1.5 rounded-lg border border-[#D4D9D2] text-xs focus:outline-none focus:border-[#15803d]"
                  />
                </div>
              </div>
            </div>

            {/* Итого и кнопка пробития чека */}
            <div className="pt-3 border-t border-[#E2E5E1] space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-[#525C55]">
                  {paymentMethod === 'subsidy'
                    ? effectiveAllowCoPay
                      ? 'Доплата посетителем:'
                      : 'К оплате (льгота):'
                    : 'Итого к оплате:'}
                </span>
                <div className="text-right">
                  <p
                    data-testid="pos-cart-total"
                    className="text-2xl font-extrabold font-mono tabular-nums text-[#18201B]"
                  >
                    {formatRub(cartTotals.customerPayAmount)}
                  </p>
                  {paymentMethod === 'subsidy' && cartTotals.totalAmount > 0 && (
                    <p className="text-[11px] text-[#15803d] font-mono tabular-nums">
                      По бюджету: {formatRub(cartTotals.subsidyCoveredAmount)} (всего{' '}
                      {formatRub(cartTotals.totalAmount)})
                    </p>
                  )}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#b91c1c]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                data-testid="pos-checkout-btn"
                disabled={
                  cart.length === 0 ||
                  isBlockedByBenefitLimit ||
                  isBlockedByStock ||
                  isBlockedByCash
                }
                onClick={handleCheckout}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#15803d] hover:bg-[#166534] disabled:bg-[#9CA3AF] text-white text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isBlockedByBenefitLimit
                    ? 'Превышен дневной лимит льготника'
                    : isBlockedByStock
                      ? 'Недостаточно продуктов на складе'
                      : cart.length > 0 && cartTotals.needsCashInput
                        ? 'Укажите сумму наличных'
                        : cart.length > 0 && cartTotals.cashShortage > 0
                          ? `Не хватает ${formatRub(cartTotals.cashShortage)}`
                          : 'Пробить чек и выдать талон'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Журнал чеков и талонов за текущую смену */}
      <div className="no-print bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E5E1] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#18201B]">
              История чеков и талонов за смену ({todayIso})
            </h3>
            <p className="text-xs text-[#525C55] mt-0.5">
              Повторная печать чека/талона или оформление возврата с указанием причины
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#525C55]">
            Всего чеков: {todayOrders.length}
          </span>
        </div>

        {todayOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#525C55]">
            В текущей смене пока не пробито ни одного чека.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] text-xs font-semibold text-[#525C55]">
                  <th className="py-3 px-4">Талон</th>
                  <th className="py-3 px-4">Время</th>
                  <th className="py-3 px-4">Состав заказа</th>
                  <th className="py-3 px-4">Оплата</th>
                  <th className="py-3 px-4 text-right">Сумма</th>
                  <th className="py-3 px-4 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E1]">
                {todayOrders.map((order) => {
                  const ticketStr = formatTicketNumber(order.ticketNumber);
                  return (
                    <tr
                      key={order.id}
                      className={
                        order.status === 'voided'
                          ? 'bg-[#FEF2F2]/40 text-[#6B726D]'
                          : 'hover:bg-[#FAFBF9]'
                      }
                    >
                      <td className="py-3 px-4 font-mono font-bold tabular-nums whitespace-nowrap">
                        <span
                          className={
                            order.status === 'voided' ? 'line-through' : 'text-[#15803d]'
                          }
                        >
                          № {ticketStr}
                        </span>
                        <div className="text-[11px] font-normal text-[#6B726D]">
                          {order.receiptNumber}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                        {order.time}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                              order.servingMode === 'takeaway'
                                ? 'bg-[#FFFBEB] text-[#b45309] border-[#FDE68A]'
                                : 'bg-[#F0FDF4] text-[#15803d] border-[#BBF7D0]'
                            }`}
                          >
                            {SERVING_MODE_LABELS[order.servingMode ?? 'dine_in']}
                          </span>
                          {order.benefitRecipientName && (
                            <span className="text-[11px] font-semibold text-[#18201B]">
                              {order.benefitRecipientName}
                            </span>
                          )}
                          {order.discountAmount && order.discountAmount > 0 ? (
                            <span className="text-[10px] font-semibold text-[#15803d]">
                              Комплекс (−{order.discountAmount} ₽)
                            </span>
                          ) : null}
                        </div>
                        {order.items.map((i) => `${i.dishName} ×${i.quantity}`).join(', ')}
                        {order.comment && (
                          <span className="block text-[11px] text-[#6B726D] mt-0.5">
                            Примечание: {order.comment}
                          </span>
                        )}
                        {order.status === 'voided' && order.voidReason && (
                          <span className="block text-[11px] text-[#b91c1c] mt-0.5 font-medium">
                            Причина возврата: {order.voidReason}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {order.status === 'voided' ? (
                          <span className="text-[#dc2626] font-semibold">Возврат</span>
                        ) : (
                          <div>
                            <span>{PAYMENT_METHOD_LABELS[order.paymentMethod]}</span>
                            {order.paymentMethod === 'subsidy' && order.customerPayAmount > 0 && (
                              <span className="block text-[10px] text-[#b45309] font-mono">
                                + доплата {order.customerPayAmount} ₽ ({order.coPayMethod === 'card' ? 'карта' : 'нал'})
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {formatRub(order.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveReceiptOrder(order)}
                            aria-label={`Печать чека и талона №${ticketStr}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D4D9D2] bg-white hover:bg-[#F6F7F5] text-xs font-medium text-[#18201B] cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#15803d]" aria-hidden="true" />
                            <span>Чек / талон</span>
                          </button>
                          {order.status === 'paid' && (
                            <button
                              type="button"
                              onClick={() => openVoidModal(order)}
                              aria-label={`Оформить возврат чека №${ticketStr}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#FECACA] text-xs font-medium text-[#b91c1c] hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Возврат</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Модальное окно подтверждения возврата чека с указанием причины */}
      {voidTargetOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="void-modal-title"
        >
          <form
            onSubmit={handleConfirmVoid}
            className="w-full max-w-md bg-white rounded-2xl border border-[#E2E5E1] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E5E1] flex items-center justify-between bg-[#FEF2F2]">
              <div>
                <h3 id="void-modal-title" className="text-base font-bold text-[#991B1B]">
                  Возврат чека {voidTargetOrder.receiptNumber}
                </h3>
                <p className="text-xs text-[#b91c1c] mt-0.5">
                  Талон №{formatTicketNumber(voidTargetOrder.ticketNumber)} на сумму{' '}
                  {formatRub(voidTargetOrder.totalAmount)} · Продукты вернутся на склад
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVoidTargetOrder(null)}
                aria-label="Отменить возврат"
                className="w-8 h-8 rounded-lg text-[#991B1B] hover:bg-[#FEE2E2] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <p className="text-xs font-semibold text-[#525C55] mb-1.5">Быстрый выбор причины:</p>
                <div className="flex flex-wrap gap-1.5">
                  {VOID_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setVoidReasonInput(preset);
                        setVoidError(null);
                      }}
                      className={`px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer ${
                        voidReasonInput === preset
                          ? 'bg-[#18201B] text-white border-[#18201B]'
                          : 'bg-[#FAFBF9] text-[#525C55] border-[#D4D9D2] hover:border-[#15803d]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="void-reason-input"
                  className="block text-xs font-semibold text-[#18201B] mb-1"
                >
                  Причина возврата <span className="text-[#dc2626]">*</span>
                </label>
                <input
                  id="void-reason-input"
                  type="text"
                  value={voidReasonInput}
                  onChange={(e) => {
                    setVoidReasonInput(e.target.value);
                    setVoidError(null);
                  }}
                  placeholder="Укажите причину аннулирования чека (минимум 3 символа)..."
                  autoFocus
                  className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm focus:outline-none focus:border-[#dc2626]"
                />
                {voidError && (
                  <p role="alert" className="mt-1.5 text-xs text-[#dc2626]">
                    {voidError}
                  </p>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVoidTargetOrder(null)}
                  className="px-4 py-2 rounded-lg border border-[#D4D9D2] text-xs font-semibold text-[#18201B] hover:bg-[#F6F7F5] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  data-testid="pos-confirm-void-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Подтвердить возврат</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Модальное окно печати чека с отрывным талоном */}
      <ReceiptTicketModal
        order={activeReceiptOrder}
        settings={state.settings}
        onClose={() => setActiveReceiptOrder(null)}
      />
    </div>
  );
};
