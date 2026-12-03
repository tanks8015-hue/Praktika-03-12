import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  BENEFIT_CATEGORY_LABELS,
  createSeedState,
  DEMO_USERS,
  getIsoDateOffset,
  PAYMENT_METHOD_LABELS,
  SERVING_MODE_LABELS,
} from '../data/seedData';
import type {
  Announcement,
  BenefitRecipient,
  CanteenOrder,
  CanteenSettings,
  CanteenState,
  CoPayMethod,
  DeductedStockRecord,
  Dish,
  FeedbackItem,
  OrderLineItem,
  PaymentMethod,
  PosDraftState,
  ServingMode,
  SessionUser,
  SystemLogEntry,
  SystemModuleName,
  UserRole,
  WarehouseCategory,
  WarehouseItem,
  WarehouseOperationType,
  WarehouseUnit,
} from '../types/canteen';
import {
  applyWarehouseOperation,
  calculateCartTotals,
  calculateComplexLunchDiscount,
  calculateOrderRecipeDeductions,
  checkBenefitDailyLimit,
  evaluateOrderStockDeductions,
  formatNowTime,
  formatNowTimestamp,
  formatTicketNumber,
  getDishesAffectedByWarehouseItem,
  signAuthSession,
  validateBenefitRecipientForm,
  validateDishForm,
  validateNewWarehouseItemForm,
  validateSettingsForm,
  verifyAuthSession,
} from '../utils/canteenLogic';

const STORAGE_KEY = 'btmskh_canteen_state_v4';
const AUTH_STORAGE_KEY = 'btmskh_canteen_auth_v4';
const FEEDBACK_COOLDOWN_KEY = 'btmskh_last_feedback_ms';
const FEEDBACK_COOLDOWN_MS = 15_000;

export const INITIAL_POS_DRAFT: PosDraftState = {
  cart: [],
  paymentMethod: 'cash',
  coPayMethod: 'cash',
  allowCoPay: false,
  servingMode: 'dine_in',
  selectedBenefitId: '',
  cashInputStr: '',
  orderComment: '',
};

export interface CreateOrderPayload {
  items: OrderLineItem[];
  paymentMethod: PaymentMethod;
  servingMode: ServingMode;
  benefitRecipientId?: string;
  allowCoPay?: boolean;
  coPayMethod?: CoPayMethod;
  cashReceived?: number;
  comment?: string;
}

export interface DeductedStockItemSummary {
  itemName: string;
  amount: number;
  unit: WarehouseUnit;
  remaining: number;
}

export interface CreateOrderResult {
  ok: boolean;
  error?: string;
  order?: CanteenOrder;
  deductedItemsCount?: number;
  deductedSummary?: DeductedStockItemSummary[];
}

export interface AddWarehouseItemPayload {
  name: string;
  category: WarehouseCategory;
  unit: WarehouseUnit;
  quantity: number;
  minThreshold: number;
  pricePerUnit: number;
  supplierNote?: string;
}

export interface UpdateWarehouseItemPayload {
  id: string;
  name: string;
  category: WarehouseCategory;
  unit: WarehouseUnit;
  minThreshold: number;
  pricePerUnit: number;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
}

interface CanteenContextValue {
  state: CanteenState;
  currentUser: SessionUser | null;
  storageWarning: string | null;
  // Черновик кассы (сохраняется при переключении вкладок)
  posDraft: PosDraftState;
  setPosDraft: React.Dispatch<React.SetStateAction<PosDraftState>>;
  resetPosDraft: () => void;
  // Авторизация
  loginWithCredentials: (login: string, password: string) => ActionResult;
  logout: () => void;
  // Модуль публичной части
  submitFeedback: (payload: Omit<FeedbackItem, 'id' | 'createdAt' | 'status'>) => ActionResult;
  // Модуль кассы и выдачи (РМК продавца)
  createOrder: (payload: CreateOrderPayload) => CreateOrderResult;
  voidOrder: (orderId: string, reason: string) => ActionResult;
  // Модуль склада и ввода товаров
  addWarehouseItem: (payload: AddWarehouseItemPayload) => ActionResult;
  updateWarehouseItem: (payload: UpdateWarehouseItemPayload) => ActionResult;
  deleteWarehouseItem: (itemId: string) => ActionResult;
  recordWarehouseOperation: (payload: {
    itemId: string;
    type: WarehouseOperationType;
    quantity: number;
    reason: string;
  }) => ActionResult;
  // Модуль БД льготников (ФИО)
  saveBenefitRecipient: (recipient: Omit<BenefitRecipient, 'id'> & { id?: string }) => ActionResult;
  toggleBenefitRecipientActive: (recipientId: string) => ActionResult;
  deleteBenefitRecipient: (recipientId: string) => ActionResult;
  // Модуль аналитики
  logAnalyticsAction: (action: string, details: string) => void;
  // Модуль ввода блюд и CMS
  saveDish: (dish: Omit<Dish, 'id'> & { id?: string }) => ActionResult;
  toggleDishPublished: (dishId: string) => ActionResult;
  deleteDish: (dishId: string) => ActionResult;
  updateSettings: (settings: CanteenSettings) => ActionResult;
  saveAnnouncement: (ann: Omit<Announcement, 'id'> & { id?: string }) => ActionResult;
  toggleAnnouncementPublished: (annId: string) => ActionResult;
  deleteAnnouncement: (annId: string) => ActionResult;
  toggleFeedbackStatus: (feedbackId: string) => ActionResult;
  deleteFeedback: (feedbackId: string) => ActionResult;
  resetDemoData: () => ActionResult;
}

const CanteenContext = createContext<CanteenContextValue | null>(null);

/** Безопасная загрузка состояния из localStorage с мягким дозаполнением фото базовых блюд */
function loadInitialState(): CanteenState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as Partial<CanteenState>;
    if (
      !parsed ||
      !Array.isArray(parsed.dishes) ||
      !Array.isArray(parsed.orders) ||
      !Array.isArray(parsed.warehouse) ||
      !Array.isArray(parsed.benefitRecipients)
    ) {
      return createSeedState();
    }

    // Если в сохраненном состоянии у базовых блюд ранее не было фото, подставляем актуальные фото каталога
    const seedState = createSeedState();
    const seedImageById = new Map(seedState.dishes.map((d) => [d.id, d.imageUrl]));
    const hydratedDishes = parsed.dishes.map((dish) => {
      if (dish.imageUrl && dish.imageUrl.trim().length > 0) return dish;
      const defaultImg = seedImageById.get(dish.id);
      return defaultImg ? { ...dish, imageUrl: defaultImg } : dish;
    });

    const hydratedSettings = parsed.settings
      ? {
          ...parsed.settings,
          address:
            !parsed.settings.address || parsed.settings.address.includes('Пушкина')
              ? seedState.settings.address
              : parsed.settings.address,
        }
      : seedState.settings;

    return {
      ...(parsed as CanteenState),
      settings: hydratedSettings,
      dishes: hydratedDishes,
    };
  } catch {
    return createSeedState();
  }
}

/** Загрузка и криптографическая проверка подписи сессии (защита от подмены роли в localStorage) */
function loadInitialAuth(): { user: SessionUser | null; tampered: boolean } {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { user: null, tampered: false };
    const parsed = JSON.parse(raw);
    const verified = verifyAuthSession(parsed);
    if (!verified) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return { user: null, tampered: true };
    }
    return { user: verified, tampered: false };
  } catch {
    try {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // ignore
    }
    return { user: null, tampered: true };
  }
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Ограничение объема массивов состояния для защиты от переполнения квоты localStorage */
function compactStateForStorage(st: CanteenState): CanteenState {
  return {
    ...st,
    orders: st.orders.slice(0, 500),
    warehouseOperations: st.warehouseOperations.slice(0, 300),
    feedbacks: st.feedbacks.slice(0, 200),
    systemLogs: st.systemLogs.slice(0, 100),
  };
}

export const CanteenProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialAuthRef = useRef<{ user: SessionUser | null; tampered: boolean } | null>(null);
  if (!initialAuthRef.current) {
    initialAuthRef.current = loadInitialAuth();
  }

  const [state, setState] = useState<CanteenState>(loadInitialState);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(initialAuthRef.current.user);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [posDraft, setPosDraft] = useState<PosDraftState>(INITIAL_POS_DRAFT);
  const lastFeedbackTimeRef = useRef<number>(0);

  // Если при загрузке обнаружена подмена сессии в localStorage — фиксируем событие в журнале
  useEffect(() => {
    if (initialAuthRef.current?.tampered) {
      setState((prev) => ({
        ...prev,
        systemLogs: [
          {
            id: createId('log'),
            timestamp: formatNowTimestamp(),
            module: 'Авторизация',
            actor: 'Система безопасности',
            action: 'Обнаружена некорректная сессия',
            details:
              'Подпись сессии в локальном хранилище не прошла проверку целостности. Сессия принудительно сброшена.',
            level: 'warning',
          },
          ...prev.systemLogs.slice(0, 99),
        ],
      }));
    }
  }, []);

  // Синхронизация единого хранилища с localStorage с защитой от QuotaExceededError
  useEffect(() => {
    const compacted = compactStateForStorage(state);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compacted));
      setStorageWarning(null);
    } catch {
      // Попытка агрессивной очистки старой истории не-сегодняшних чеков и операций
      try {
        const todayIso = getIsoDateOffset(0);
        const pruned: CanteenState = {
          ...compacted,
          orders: compacted.orders.filter((o) => o.date === todayIso).concat(
            compacted.orders.filter((o) => o.date !== todayIso).slice(0, 100)
          ),
          warehouseOperations: compacted.warehouseOperations.slice(0, 80),
          systemLogs: compacted.systemLogs.slice(0, 50),
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pruned));
        setStorageWarning(
          'Локальное хранилище браузера почти заполнено: часть архивных записей была сжата.'
        );
      } catch {
        setStorageWarning(
          'Не удалось сохранить изменения в localStorage (превышена квота или приватный режим браузера).'
        );
      }
    }
  }, [state]);

  // Запись подписанной сессии (без пароля!) в localStorage
  useEffect(() => {
    try {
      if (currentUser) {
        const envelope = {
          user: currentUser,
          sig: signAuthSession(currentUser),
        };
        window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(envelope));
      } else {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [currentUser]);

  // Межвкладочная синхронизация (storage event) между открытыми вкладками браузера
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Partial<CanteenState>;
          if (
            parsed &&
            Array.isArray(parsed.dishes) &&
            Array.isArray(parsed.orders) &&
            Array.isArray(parsed.warehouse) &&
            Array.isArray(parsed.benefitRecipients)
          ) {
            setState(parsed as CanteenState);
          }
        } catch {
          // ignore malformed cross-tab data
        }
      } else if (e.key === AUTH_STORAGE_KEY) {
        if (!e.newValue) {
          setCurrentUser(null);
        } else {
          try {
            const verified = verifyAuthSession(JSON.parse(e.newValue));
            setCurrentUser(verified);
          } catch {
            setCurrentUser(null);
          }
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Автосинхронизация цен и названий в черновике корзины кассы, если блюда изменили в каталоге
  useEffect(() => {
    setPosDraft((prev) => {
      if (prev.cart.length === 0) return prev;
      const dishById = new Map(state.dishes.map((d) => [d.id, d]));
      let changed = false;
      const nextCart: OrderLineItem[] = [];
      for (const item of prev.cart) {
        const fresh = dishById.get(item.dishId);
        if (!fresh || !fresh.published) {
          changed = true;
          continue;
        }
        if (
          fresh.price !== item.unitPrice ||
          fresh.name !== item.dishName ||
          fresh.code !== item.dishCode
        ) {
          changed = true;
          nextCart.push({
            ...item,
            dishCode: fresh.code,
            dishName: fresh.name,
            unitPrice: fresh.price,
            weightGrams: fresh.weightGrams,
            lineTotal: fresh.price * item.quantity,
          });
        } else {
          nextCart.push(item);
        }
      }
      return changed ? { ...prev, cart: nextCart } : prev;
    });
  }, [state.dishes]);

  // Автоочистка выбранного льготника в черновике кассы, если его приостановили или удалили в БД льготников
  useEffect(() => {
    setPosDraft((prev) => {
      if (!prev.selectedBenefitId) return prev;
      const stillActive = state.benefitRecipients.some(
        (r) => r.id === prev.selectedBenefitId && r.active
      );
      if (stillActive) return prev;
      return {
        ...prev,
        selectedBenefitId: '',
        allowCoPay: false,
      };
    });
  }, [state.benefitRecipients]);

  const resetPosDraft = useCallback(() => {
    setPosDraft(INITIAL_POS_DRAFT);
  }, []);

  /** Проверка ролевых прав доступа (RBAC) внутри самого хранилища */
  const requireRole = useCallback(
    (allowedRoles: UserRole[]): ActionResult => {
      if (!currentUser) {
        return { ok: false, error: 'Требуется авторизация сотрудника.' };
      }
      if (!allowedRoles.includes(currentUser.role)) {
        return { ok: false, error: 'Недостаточно прав доступа для выполнения этой операции.' };
      }
      return { ok: true };
    },
    [currentUser]
  );

  /** Вспомогательное создание записи для журнала системных событий */
  const buildLogEntry = useCallback(
    (
      module: SystemModuleName,
      action: string,
      details: string,
      level: SystemLogEntry['level'] = 'info',
      actorOverride?: string
    ): SystemLogEntry => ({
      id: createId('log'),
      timestamp: formatNowTimestamp(),
      module,
      actor: actorOverride ?? currentUser?.fullName ?? 'Гость портала',
      action,
      details,
      level,
    }),
    [currentUser]
  );

  // --- Модуль авторизации ---
  const loginWithCredentials = useCallback(
    (login: string, password: string): ActionResult => {
      const normalized = login.trim().toLowerCase();
      const found = DEMO_USERS.find(
        (u) => u.login.toLowerCase() === normalized && u.password === password
      );
      if (!found) {
        return { ok: false, error: 'Неверный логин или пароль. Проверьте учетные данные.' };
      }
      const safeUser: SessionUser = {
        id: found.id,
        login: found.login,
        fullName: found.fullName,
        position: found.position,
        role: found.role,
      };
      setCurrentUser(safeUser);
      setState((prev) => ({
        ...prev,
        systemLogs: [
          buildLogEntry(
            'Авторизация',
            'Вход в систему',
            `Пользователь ${safeUser.fullName} (${safeUser.position}) выполнил вход.`,
            'success',
            safeUser.fullName
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));
      return { ok: true };
    },
    [buildLogEntry]
  );

  const logout = useCallback(() => {
    const actorName = currentUser?.fullName ?? 'Пользователь';
    setCurrentUser(null);
    setPosDraft(INITIAL_POS_DRAFT);
    setState((prev) => ({
      ...prev,
      systemLogs: [
        buildLogEntry(
          'Авторизация',
          'Выход из системы',
          `Сессия сотрудника ${actorName} завершена.`,
          'info',
          actorName
        ),
        ...prev.systemLogs.slice(0, 99),
      ],
    }));
  }, [buildLogEntry, currentUser]);

  // --- Модуль 1: Публичная обратная связь (с защитой от флуда, сохраняемой между перезагрузками F5) ---
  const submitFeedback = useCallback(
    (payload: Omit<FeedbackItem, 'id' | 'createdAt' | 'status'>): ActionResult => {
      const nowMs = Date.now();
      let lastMs = lastFeedbackTimeRef.current;
      try {
        const stored = Number(window.localStorage.getItem(FEEDBACK_COOLDOWN_KEY) ?? '0');
        if (Number.isFinite(stored) && stored > lastMs) {
          lastMs = stored;
        }
      } catch {
        // ignore storage restrictions
      }
      const elapsed = nowMs - lastMs;
      if (lastMs > 0 && elapsed < FEEDBACK_COOLDOWN_MS) {
        const waitSec = Math.ceil((FEEDBACK_COOLDOWN_MS - elapsed) / 1000);
        return {
          ok: false,
          error: `Пожалуйста, подождите ${waitSec} сек. перед отправкой следующего обращения.`,
        };
      }
      lastFeedbackTimeRef.current = nowMs;
      try {
        window.localStorage.setItem(FEEDBACK_COOLDOWN_KEY, String(nowMs));
      } catch {
        // ignore storage restrictions
      }

      const newFeedback: FeedbackItem = {
        ...payload,
        id: createId('fb'),
        createdAt: formatNowTimestamp(),
        status: 'new',
      };
      setState((prev) => ({
        ...prev,
        feedbacks: [newFeedback, ...prev.feedbacks].slice(0, 200),
        systemLogs: [
          buildLogEntry(
            'Публичный портал',
            'Отправлен отзыв с сайта',
            `${payload.authorName} (${payload.visitorRole}) — тема: «${payload.topic}».`,
            'info',
            `${payload.authorName} (${payload.visitorRole})`
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));
      return { ok: true };
    },
    [buildLogEntry]
  );

  // --- Модуль 3: Касса и печать чека с талоном (РМК продавца) ---
  const createOrder = useCallback(
    (payload: CreateOrderPayload): CreateOrderResult => {
      const perm = requireRole(['admin', 'cashier']);
      if (!perm.ok) return perm;

      if (payload.items.length === 0) {
        return { ok: false, error: 'Добавьте хотя бы одно блюдо в заказ.' };
      }

      const now = new Date();
      const todayIso = getIsoDateOffset(0, now);

      // Расчет скидки комплексного обеда (чтобы 4 блюда комплекса пробивались ровно по complexLunchPrice)
      const complexInfo = calculateComplexLunchDiscount(
        payload.items,
        state.settings.complexLunchPrice
      );

      // Проверка льготника из БД + строгий контроль дневного лимита (и опциональной доплаты)
      let matchedRecipient: BenefitRecipient | undefined;
      let subsidyCoverLimit: number | undefined;
      let effectiveCoPayMethod: CoPayMethod | undefined;

      const provisionalTotals = calculateCartTotals(
        payload.items,
        payload.paymentMethod,
        undefined,
        { discountAmount: complexInfo.discountAmount }
      );

      if (payload.paymentMethod === 'subsidy') {
        if (!payload.benefitRecipientId) {
          return {
            ok: false,
            error: 'Выберите льготника (ФИО) из базы данных льгот.',
          };
        }
        matchedRecipient = state.benefitRecipients.find(
          (r) => r.id === payload.benefitRecipientId
        );
        if (!matchedRecipient || !matchedRecipient.active) {
          return {
            ok: false,
            error: 'Выбранный льготник не найден или его льгота приостановлена.',
          };
        }

        const limitCheck = checkBenefitDailyLimit(
          matchedRecipient,
          state.orders,
          todayIso,
          provisionalTotals.totalAmount
        );
        if (limitCheck.isExpired) {
          return {
            ok: false,
            error: `Срок действия справки льготника ${matchedRecipient.fullName} истек (${matchedRecipient.validUntil}). Пробитие по льготе невозможно.`,
          };
        }

        if (limitCheck.isOverLimit) {
          if (!payload.allowCoPay || limitCheck.remainingBefore <= 0) {
            return {
              ok: false,
              error: `Превышен дневной лимит льготника ${matchedRecipient.fullName}: остаток лимита ${limitCheck.remainingBefore} ₽ из ${limitCheck.dailyLimit} ₽, сумма чека ${provisionalTotals.totalAmount} ₽ (превышение на ${limitCheck.exceededBy} ₽).`,
            };
          }
          // Комбинированная оплата: бюджет покрывает остаток лимита, разницу доплачивает посетитель
          subsidyCoverLimit = limitCheck.remainingBefore;
          effectiveCoPayMethod = payload.coPayMethod ?? 'cash';
        } else {
          subsidyCoverLimit = provisionalTotals.totalAmount;
        }
      }

      const totals = calculateCartTotals(
        payload.items,
        payload.paymentMethod,
        payload.cashReceived,
        {
          discountAmount: complexInfo.discountAmount,
          subsidyCoverLimit,
          coPayMethod: effectiveCoPayMethod,
        }
      );

      if (totals.needsCashInput) {
        return {
          ok: false,
          error: 'Укажите полученную от посетителя сумму наличными или нажмите «Без сдачи».',
        };
      }

      if (totals.cashShortage > 0) {
        return {
          ok: false,
          error: `Недостаточно внесенных наличных: не хватает ${totals.cashShortage} ₽.`,
        };
      }

      // Проверка достаточности продуктов на складе по составу (техкартам) блюд в чеке
      const stockEval = evaluateOrderStockDeductions(
        payload.items,
        state.dishes,
        state.warehouse
      );
      if (!stockEval.ok) {
        const missingList = stockEval.shortages
          .map((s) => `${s.itemName} (нужно ${s.required} ${s.unit}, на складе ${s.available} ${s.unit})`)
          .join('; ');
        return {
          ok: false,
          error: `Недостаточно продуктов на складе для заказа: ${missingList}.`,
        };
      }

      const timeStr = formatNowTime(now);
      const timestamp = `${todayIso} ${timeStr}`;

      // Автоматический суточный сброс нумерации талонов (с №001 в начале нового дня)
      const isNewShiftDay = state.lastTicketDate !== todayIso;
      const ticketNumber = isNewShiftDay ? 1 : state.nextTicketNumber;
      const paddedTicket = formatTicketNumber(ticketNumber);
      const compactDate = todayIso.replace(/-/g, '');
      const cashierName = currentUser?.fullName ?? 'Продавец-кассир';

      // Автоматическое списание продуктов со склада и фиксация точного снимка списаний
      let nextWarehouse = [...state.warehouse];
      const nextOps = [...state.warehouseOperations];
      const deductedSummary: DeductedStockItemSummary[] = [];
      const deductedStock: DeductedStockRecord[] = [];
      const receiptNumber = `Ч-${compactDate}-${paddedTicket}`;

      for (const row of stockEval.rows) {
        const whItem = nextWarehouse.find((w) => w.id === row.warehouseItemId);
        if (!whItem) continue;
        const applied = applyWarehouseOperation(
          nextWarehouse,
          whItem.id,
          'writeoff',
          row.required,
          todayIso
        );
        if (applied.ok && applied.updatedItems && applied.updatedItem) {
          nextWarehouse = applied.updatedItems;
          deductedSummary.push({
            itemName: whItem.name,
            amount: row.required,
            unit: whItem.unit,
            remaining: applied.updatedItem.quantity,
          });
          deductedStock.push({
            warehouseItemId: whItem.id,
            itemName: whItem.name,
            unit: whItem.unit,
            amount: row.required,
          });
          nextOps.unshift({
            id: createId('op'),
            date: timestamp,
            itemId: whItem.id,
            itemName: whItem.name,
            unit: whItem.unit,
            type: 'writeoff',
            quantity: row.required,
            reason: `Автосписание по чеку ${receiptNumber} (Талон №${paddedTicket})`,
            performedBy: cashierName,
            amount: Math.round(row.required * whItem.pricePerUnit),
          });
        }
      }

      const paysCash =
        payload.paymentMethod === 'cash' ||
        (payload.paymentMethod === 'subsidy' &&
          totals.customerPayAmount > 0 &&
          effectiveCoPayMethod === 'cash');

      const newOrder: CanteenOrder = {
        id: createId('ord'),
        ticketNumber,
        receiptNumber,
        date: todayIso,
        time: timeStr,
        createdAt: timestamp,
        cashierName,
        items: payload.items,
        totalItemsCount: totals.totalItemsCount,
        subtotalAmount: totals.subtotalAmount,
        discountAmount: totals.discountAmount,
        isComplexLunchDiscount: complexInfo.completeSets > 0 && totals.discountAmount > 0,
        totalAmount: totals.totalAmount,
        subsidyCoveredAmount:
          payload.paymentMethod === 'subsidy' ? totals.subsidyCoveredAmount : undefined,
        customerPayAmount: totals.customerPayAmount,
        paymentMethod: payload.paymentMethod,
        coPayMethod:
          payload.paymentMethod === 'subsidy' && totals.customerPayAmount > 0
            ? effectiveCoPayMethod
            : undefined,
        servingMode: payload.servingMode,
        benefitRecipientId: matchedRecipient?.id,
        benefitRecipientName: matchedRecipient?.fullName,
        benefitCategory: matchedRecipient?.category,
        cashReceived: paysCash ? payload.cashReceived : undefined,
        cashChange: paysCash ? (totals.cashChange ?? 0) : undefined,
        comment: payload.comment?.trim() || undefined,
        deductedStock,
        status: 'paid',
      };

      const deductedItemsCount = deductedSummary.length;
      const benefitLogSuffix = matchedRecipient
        ? ` · Льготник: ${matchedRecipient.fullName} (${BENEFIT_CATEGORY_LABELS[matchedRecipient.category]})${
            newOrder.customerPayAmount > 0
              ? ` + доплата ${newOrder.customerPayAmount} ₽ (${newOrder.coPayMethod === 'card' ? 'карта' : 'нал'})`
              : ''
          }`
        : '';

      setState((prev) => ({
        ...prev,
        orders: [newOrder, ...prev.orders].slice(0, 500),
        nextTicketNumber: ticketNumber + 1,
        lastTicketDate: todayIso,
        warehouse: nextWarehouse,
        warehouseOperations: nextOps.slice(0, 300),
        systemLogs: [
          buildLogEntry(
            'Касса и чеки',
            `Пробит чек · Талон №${paddedTicket}`,
            `Позиций: ${newOrder.totalItemsCount}, сумма: ${newOrder.totalAmount} ₽ (${PAYMENT_METHOD_LABELS[newOrder.paymentMethod]}, ${SERVING_MODE_LABELS[newOrder.servingMode]})${benefitLogSuffix}. Со склада списано ${deductedItemsCount} поз.`,
            'success',
            cashierName
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));

      return { ok: true, order: newOrder, deductedItemsCount, deductedSummary };
    },
    [
      buildLogEntry,
      currentUser,
      requireRole,
      state.benefitRecipients,
      state.dishes,
      state.lastTicketDate,
      state.nextTicketNumber,
      state.orders,
      state.settings.complexLunchPrice,
      state.warehouse,
      state.warehouseOperations,
    ]
  );

  const voidOrder = useCallback(
    (orderId: string, reason: string): ActionResult => {
      const perm = requireRole(['admin', 'cashier']);
      if (!perm.ok) return perm;

      const trimmedReason = reason.trim();
      if (trimmedReason.length < 3) {
        return { ok: false, error: 'Укажите причину возврата чека (минимум 3 символа).' };
      }

      const target = state.orders.find((o) => o.id === orderId);
      if (!target) {
        return { ok: false, error: 'Чек не найден.' };
      }
      if (target.status === 'voided') {
        return { ok: false, error: 'По этому чеку уже оформлен возврат.' };
      }

      const actor = currentUser?.fullName ?? 'Продавец-кассир';
      const paddedTicket = formatTicketNumber(target.ticketNumber);

      // Возврат ТОЧНОГО снимка списанных продуктов (даже если блюдо/техкарта позже изменились или были удалены)
      const restorePlan =
        target.deductedStock && target.deductedStock.length > 0
          ? target.deductedStock.map((d) => ({
              warehouseItemId: d.warehouseItemId,
              amount: d.amount,
            }))
          : calculateOrderRecipeDeductions(target.items, state.dishes);

      const todayIso = getIsoDateOffset(0);
      const timestamp = formatNowTimestamp();
      let nextWarehouse = [...state.warehouse];
      const nextOps = [...state.warehouseOperations];

      for (const plan of restorePlan) {
        const whItem = nextWarehouse.find((w) => w.id === plan.warehouseItemId);
        if (!whItem) continue;
        const applied = applyWarehouseOperation(
          nextWarehouse,
          whItem.id,
          'receipt',
          plan.amount,
          todayIso
        );
        if (applied.ok && applied.updatedItems) {
          nextWarehouse = applied.updatedItems;
          nextOps.unshift({
            id: createId('op'),
            date: timestamp,
            itemId: whItem.id,
            itemName: whItem.name,
            unit: whItem.unit,
            type: 'receipt',
            quantity: plan.amount,
            reason: `Возврат чека ${target.receiptNumber} (Талон №${paddedTicket}): ${trimmedReason}`,
            performedBy: actor,
            amount: Math.round(plan.amount * whItem.pricePerUnit),
          });
        }
      }

      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? { ...o, status: 'voided', voidReason: trimmedReason, voidedAt: timestamp }
            : o
        ),
        warehouse: nextWarehouse,
        warehouseOperations: nextOps.slice(0, 300),
        systemLogs: [
          buildLogEntry(
            'Касса и чеки',
            `Возврат чека · Талон №${paddedTicket}`,
            `Отменен чек ${target.receiptNumber} на сумму ${target.totalAmount} ₽. Причина: «${trimmedReason}». Продукты возвращены на склад.`,
            'warning',
            actor
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));

      return { ok: true };
    },
    [
      buildLogEntry,
      currentUser,
      requireRole,
      state.dishes,
      state.orders,
      state.warehouse,
      state.warehouseOperations,
    ]
  );

  // --- Модуль склада и ввода новых продуктов ---
  const addWarehouseItem = useCallback(
    (payload: AddWarehouseItemPayload): ActionResult => {
      const perm = requireRole(['admin', 'storekeeper']);
      if (!perm.ok) return perm;

      const normalized = payload.name.trim().toLowerCase();
      if (state.warehouse.some((w) => w.name.trim().toLowerCase() === normalized)) {
        return { ok: false, error: 'Продукт с таким наименованием уже есть на складе.' };
      }

      const todayIso = getIsoDateOffset(0);
      const actor = currentUser?.fullName ?? 'Кладовщик';
      const newItem: WarehouseItem = {
        id: createId('wh'),
        name: payload.name.trim(),
        category: payload.category,
        quantity: Math.round(payload.quantity * 1000) / 1000,
        unit: payload.unit,
        minThreshold: Math.round(payload.minThreshold * 1000) / 1000,
        pricePerUnit: Math.round(payload.pricePerUnit * 100) / 100,
        updatedAt: todayIso,
      };

      const initialOp =
        newItem.quantity > 0
          ? {
              id: createId('op'),
              date: formatNowTimestamp(),
              itemId: newItem.id,
              itemName: newItem.name,
              unit: newItem.unit,
              type: 'receipt' as const,
              quantity: newItem.quantity,
              reason:
                payload.supplierNote?.trim() ||
                'Первичное оприходование новой номенклатуры на склад',
              performedBy: actor,
              amount: Math.round(newItem.quantity * newItem.pricePerUnit),
            }
          : null;

      setState((prev) => ({
        ...prev,
        warehouse: [newItem, ...prev.warehouse],
        warehouseOperations: initialOp
          ? [initialOp, ...prev.warehouseOperations].slice(0, 300)
          : prev.warehouseOperations,
        systemLogs: [
          buildLogEntry(
            'Ввод блюд и склада',
            `Добавлен новый продукт на склад: ${newItem.name}`,
            `Категория: ${newItem.category}. Начальный остаток: ${newItem.quantity} ${newItem.unit}, мин. порог: ${newItem.minThreshold} ${newItem.unit}, цена: ${newItem.pricePerUnit} ₽.`,
            'success'
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));

      return { ok: true };
    },
    [buildLogEntry, currentUser, requireRole, state.warehouse]
  );

  const updateWarehouseItem = useCallback(
    (payload: UpdateWarehouseItemPayload): ActionResult => {
      const perm = requireRole(['admin', 'storekeeper']);
      if (!perm.ok) return perm;

      const target = state.warehouse.find((w) => w.id === payload.id);
      if (!target) {
        return { ok: false, error: 'Позиция склада не найдена.' };
      }

      // Защита техкарт и остатков от искажения при смене единицы измерения
      if (payload.unit !== target.unit) {
        const { usedInDishes } = getDishesAffectedByWarehouseItem(payload.id, state.dishes);
        if (usedInDishes.length > 0) {
          const names = usedInDishes.map((d) => `«${d.name}»`).join(', ');
          return {
            ok: false,
            error: `Нельзя менять единицу измерения у «${target.name}»: продукт используется в техкартах блюд (${names}).`,
          };
        }
        if (target.quantity > 0) {
          return {
            ok: false,
            error: `Нельзя менять единицу измерения при ненулевом остатке (${target.quantity} ${target.unit}). Сначала спишите остаток до 0.`,
          };
        }
      }

      const errs = validateNewWarehouseItemForm(
        {
          name: payload.name,
          quantityStr: String(target.quantity),
          minThresholdStr: String(payload.minThreshold),
          pricePerUnitStr: String(payload.pricePerUnit),
        },
        state.warehouse,
        payload.id
      );
      const firstErr = Object.values(errs).find(Boolean);
      if (firstErr) {
        return { ok: false, error: firstErr };
      }

      const todayIso = getIsoDateOffset(0);
      setState((prev) => ({
        ...prev,
        warehouse: prev.warehouse.map((w) =>
          w.id === payload.id
            ? {
                ...w,
                name: payload.name.trim(),
                category: payload.category,
                unit: payload.unit,
                minThreshold: Math.round(payload.minThreshold * 1000) / 1000,
                pricePerUnit: Math.round(payload.pricePerUnit * 100) / 100,
                updatedAt: todayIso,
              }
            : w
        ),
        systemLogs: [
          buildLogEntry(
            'Склад продуктов',
            `Обновлена карточка продукта: ${payload.name.trim()}`,
            `Категория: ${payload.category}, мин. порог: ${payload.minThreshold} ${payload.unit}, цена: ${payload.pricePerUnit} ₽.`,
            'info'
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));

      return { ok: true };
    },
    [buildLogEntry, requireRole, state.dishes, state.warehouse]
  );

  const deleteWarehouseItem = useCallback(
    (itemId: string): ActionResult => {
      const perm = requireRole(['admin', 'storekeeper']);
      if (!perm.ok) return perm;

      const target = state.warehouse.find((w) => w.id === itemId);
      if (!target) {
        return { ok: false, error: 'Позиция склада не найдена.' };
      }

      // Нельзя удалить продукт, если он задействован в техкартах блюд
      const { usedInDishes } = getDishesAffectedByWarehouseItem(itemId, state.dishes);
      if (usedInDishes.length > 0) {
        const names = usedInDishes.map((d) => `«${d.name}»`).join(', ');
        return {
          ok: false,
          error: `Нельзя удалить «${target.name}»: продукт используется в техкартах блюд (${names}). Сначала уберите его из состава блюд.`,
        };
      }

      setState((prev) => ({
        ...prev,
        warehouse: prev.warehouse.filter((w) => w.id !== itemId),
        systemLogs: [
          buildLogEntry(
            'Склад продуктов',
            `Удалена позиция со склада: ${target.name}`,
            `Списана номенклатура «${target.name}» (последний остаток: ${target.quantity} ${target.unit}).`,
            'warning'
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));

      return { ok: true };
    },
    [buildLogEntry, requireRole, state.dishes, state.warehouse]
  );

  const recordWarehouseOperation = useCallback(
    (payload: {
      itemId: string;
      type: WarehouseOperationType;
      quantity: number;
      reason: string;
    }): ActionResult => {
      const perm = requireRole(['admin', 'storekeeper']);
      if (!perm.ok) return perm;

      const todayIso = getIsoDateOffset(0);
      const res = applyWarehouseOperation(
        state.warehouse,
        payload.itemId,
        payload.type,
        payload.quantity,
        todayIso
      );

      if (!res.ok || !res.updatedItems || !res.updatedItem) {
        return { ok: false, error: res.error ?? 'Ошибка складской операции.' };
      }

      const updatedItem = res.updatedItem;
      const actor = currentUser?.fullName ?? 'Кладовщик';
      const opTypeLabel = payload.type === 'receipt' ? 'Приход' : 'Списание';

      setState((prev) => ({
        ...prev,
        warehouse: res.updatedItems!,
        warehouseOperations: [
          {
            id: createId('op'),
            date: formatNowTimestamp(),
            itemId: updatedItem.id,
            itemName: updatedItem.name,
            unit: updatedItem.unit,
            type: payload.type,
            quantity: payload.quantity,
            reason: payload.reason.trim(),
            performedBy: actor,
            amount: Math.round(payload.quantity * updatedItem.pricePerUnit),
          },
          ...prev.warehouseOperations,
        ].slice(0, 300),
        systemLogs: [
          buildLogEntry(
            'Склад продуктов',
            `${opTypeLabel}: ${updatedItem.name}`,
            `${payload.type === 'receipt' ? '+' : '-'}${payload.quantity} ${updatedItem.unit}. Новый остаток: ${updatedItem.quantity} ${updatedItem.unit}. Основание: ${payload.reason.trim()}.`,
            payload.type === 'receipt' ? 'success' : 'warning'
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));

      return { ok: true };
    },
    [buildLogEntry, currentUser, requireRole, state.warehouse]
  );

  // --- Модуль БД льготников (ФИО) ---
  const saveBenefitRecipient = useCallback(
    (payload: Omit<BenefitRecipient, 'id'> & { id?: string }): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      const todayIso = getIsoDateOffset(0);
      const existing = payload.id
        ? state.benefitRecipients.find((r) => r.id === payload.id)
        : undefined;
      const usedToday = existing
        ? checkBenefitDailyLimit(existing, state.orders, todayIso, 0).usedToday
        : 0;

      const errs = validateBenefitRecipientForm(
        {
          fullName: payload.fullName,
          documentNumber: payload.documentNumber,
          validUntil: payload.validUntil,
          dailyLimitStr: String(payload.dailyLimit),
        },
        {
          existingRecipients: state.benefitRecipients,
          editingId: payload.id ?? null,
          todayIso,
          usedToday,
          active: payload.active,
        }
      );
      const firstErr = Object.values(errs).find(Boolean);
      if (firstErr) {
        return { ok: false, error: firstErr };
      }

      setState((prev) => {
        const isEdit = Boolean(payload.id);
        const benefitRecipients = isEdit
          ? prev.benefitRecipients.map((r) =>
              r.id === payload.id ? { ...r, ...payload, id: r.id } : r
            )
          : [{ ...payload, id: createId('ben') }, ...prev.benefitRecipients];

        return {
          ...prev,
          benefitRecipients,
          systemLogs: [
            buildLogEntry(
              'БД льготников',
              isEdit ? 'Обновлена карточка льготника' : 'Добавлен льготник в БД',
              `${payload.fullName} — ${BENEFIT_CATEGORY_LABELS[payload.category]} (${payload.documentNumber}, лимит ${payload.dailyLimit} ₽/день).`,
              'success'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });

      return { ok: true };
    },
    [buildLogEntry, requireRole, state.benefitRecipients, state.orders]
  );

  const toggleBenefitRecipientActive = useCallback(
    (recipientId: string): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      setState((prev) => {
        const target = prev.benefitRecipients.find((r) => r.id === recipientId);
        if (!target) return prev;
        const nextActive = !target.active;
        return {
          ...prev,
          benefitRecipients: prev.benefitRecipients.map((r) =>
            r.id === recipientId ? { ...r, active: nextActive } : r
          ),
          systemLogs: [
            buildLogEntry(
              'БД льготников',
              nextActive ? 'Льгота активирована' : 'Льгота приостановлена',
              `${target.fullName} (${target.documentNumber}).`,
              nextActive ? 'success' : 'warning'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });
      return { ok: true };
    },
    [buildLogEntry, requireRole]
  );

  const deleteBenefitRecipient = useCallback(
    (recipientId: string): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      const target = state.benefitRecipients.find((r) => r.id === recipientId);
      if (!target) {
        return { ok: false, error: 'Запись льготника не найдена.' };
      }

      // Нельзя удалять льготника с историей чеков, чтобы нельзя было обнулить дневной лимит
      const linkedOrdersCount = state.orders.filter(
        (o) => o.paymentMethod === 'subsidy' && o.benefitRecipientId === recipientId
      ).length;
      if (linkedOrdersCount > 0) {
        return {
          ok: false,
          error: `Нельзя удалить «${target.fullName}»: в системе есть ${linkedOrdersCount} льготных чеков по этому ФИО. Чтобы отключить льготу, нажмите «Пауза».`,
        };
      }

      setState((prev) => ({
        ...prev,
        benefitRecipients: prev.benefitRecipients.filter((r) => r.id !== recipientId),
        systemLogs: [
          buildLogEntry(
            'БД льготников',
            'Удалена запись из БД льготников',
            `${target.fullName} (${target.documentNumber}).`,
            'warning'
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));
      return { ok: true };
    },
    [buildLogEntry, requireRole, state.benefitRecipients, state.orders]
  );

  // --- Модуль Аналитики (журналирование экспорта и печати отчетов) ---
  const logAnalyticsAction = useCallback(
    (action: string, details: string) => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return;
      setState((prev) => ({
        ...prev,
        systemLogs: [
          buildLogEntry('Аналитика', action, details, 'info'),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));
    },
    [buildLogEntry, requireRole]
  );

  // --- Модуль 6: Ввод блюд и CMS ---
  const saveDish = useCallback(
    (dishPayload: Omit<Dish, 'id'> & { id?: string }): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      const errs = validateDishForm(
        {
          code: dishPayload.code,
          name: dishPayload.name,
          mealType: dishPayload.mealType,
          category: dishPayload.category,
          priceStr: String(dishPayload.price),
          weightStr: String(dishPayload.weightGrams),
          caloriesStr: String(dishPayload.calories),
          description: dishPayload.description,
          imageUrl: dishPayload.imageUrl,
        },
        state.dishes,
        dishPayload.id ?? null
      );
      const firstErr = Object.values(errs).find(Boolean);
      if (firstErr) {
        return { ok: false, error: firstErr };
      }

      setState((prev) => {
        const isEdit = Boolean(dishPayload.id);
        const dishes = isEdit
          ? prev.dishes.map((d) =>
              d.id === dishPayload.id ? { ...d, ...dishPayload, id: d.id } : d
            )
          : [{ ...dishPayload, id: createId('dish') }, ...prev.dishes];

        return {
          ...prev,
          dishes,
          systemLogs: [
            buildLogEntry(
              'Ввод блюд и склада',
              isEdit ? 'Обновлено блюдо меню' : 'Добавлено новое блюдо',
              `[#${dishPayload.code}] «${dishPayload.name}» (${dishPayload.price} ₽, техкарта: ${dishPayload.recipe?.length ?? 0} ингр., ${dishPayload.published ? 'на сайте и кассе' : 'черновик'}).`,
              'success'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });
      return { ok: true };
    },
    [buildLogEntry, requireRole, state.dishes]
  );

  const toggleDishPublished = useCallback(
    (dishId: string): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      setState((prev) => {
        const target = prev.dishes.find((d) => d.id === dishId);
        if (!target) return prev;
        const nextPub = !target.published;
        return {
          ...prev,
          dishes: prev.dishes.map((d) =>
            d.id === dishId ? { ...d, published: nextPub } : d
          ),
          systemLogs: [
            buildLogEntry(
              'CMS и настройки',
              nextPub ? 'Блюдо опубликовано' : 'Блюдо снято с продажи',
              `Позиция «${target.name}» теперь ${nextPub ? 'доступна на сайте и кассе' : 'скрыта в черновиках'}.`,
              'info'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });
      return { ok: true };
    },
    [buildLogEntry, requireRole]
  );

  const deleteDish = useCallback(
    (dishId: string): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      setState((prev) => {
        const target = prev.dishes.find((d) => d.id === dishId);
        if (!target) return prev;
        return {
          ...prev,
          dishes: prev.dishes.filter((d) => d.id !== dishId),
          systemLogs: [
            buildLogEntry(
              'CMS и настройки',
              'Удалено блюдо из меню',
              `Удалена позиция «${target.name}».`,
              'warning'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });
      return { ok: true };
    },
    [buildLogEntry, requireRole]
  );

  const updateSettings = useCallback(
    (settings: CanteenSettings): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      const errs = validateSettingsForm(settings);
      const firstErr = Object.values(errs).find(Boolean);
      if (firstErr) {
        return { ok: false, error: firstErr };
      }

      setState((prev) => ({
        ...prev,
        settings,
        systemLogs: [
          buildLogEntry(
            'CMS и настройки',
            'Обновлены режим работы и тарифы',
            `График: ${settings.workingHoursWeekdays}, комплексный обед: ${settings.complexLunchPrice} ₽.`,
            'success'
          ),
          ...prev.systemLogs.slice(0, 99),
        ],
      }));
      return { ok: true };
    },
    [buildLogEntry, requireRole]
  );

  const saveAnnouncement = useCallback(
    (annPayload: Omit<Announcement, 'id'> & { id?: string }): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      setState((prev) => {
        const isEdit = Boolean(annPayload.id);
        const announcements = isEdit
          ? prev.announcements.map((a) =>
              a.id === annPayload.id ? { ...a, ...annPayload, id: a.id } : a
            )
          : [{ ...annPayload, id: createId('ann') }, ...prev.announcements];

        return {
          ...prev,
          announcements,
          systemLogs: [
            buildLogEntry(
              'CMS и настройки',
              isEdit ? 'Изменено объявление' : 'Опубликовано новое объявление',
              `«${annPayload.title}» (${annPayload.published ? 'видно на главной' : 'скрыто'}).`,
              'success'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });
      return { ok: true };
    },
    [buildLogEntry, requireRole]
  );

  const toggleAnnouncementPublished = useCallback(
    (annId: string): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      setState((prev) => {
        const target = prev.announcements.find((a) => a.id === annId);
        if (!target) return prev;
        const nextPub = !target.published;
        return {
          ...prev,
          announcements: prev.announcements.map((a) =>
            a.id === annId ? { ...a, published: nextPub } : a
          ),
          systemLogs: [
            buildLogEntry(
              'CMS и настройки',
              nextPub ? 'Объявление показано на сайте' : 'Объявление скрыто',
              `«${target.title}».`,
              'info'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });
      return { ok: true };
    },
    [buildLogEntry, requireRole]
  );

  const deleteAnnouncement = useCallback(
    (annId: string): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      setState((prev) => {
        const target = prev.announcements.find((a) => a.id === annId);
        if (!target) return prev;
        return {
          ...prev,
          announcements: prev.announcements.filter((a) => a.id !== annId),
          systemLogs: [
            buildLogEntry(
              'CMS и настройки',
              'Удалено объявление',
              `Удалена новость «${target.title}».`,
              'warning'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });
      return { ok: true };
    },
    [buildLogEntry, requireRole]
  );

  const toggleFeedbackStatus = useCallback(
    (feedbackId: string): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      setState((prev) => {
        const target = prev.feedbacks.find((f) => f.id === feedbackId);
        if (!target) return prev;
        const nextStatus = target.status === 'new' ? 'read' : 'new';
        return {
          ...prev,
          feedbacks: prev.feedbacks.map((f) =>
            f.id === feedbackId ? { ...f, status: nextStatus } : f
          ),
          systemLogs: [
            buildLogEntry(
              'CMS и настройки',
              'Изменен статус обращения',
              `Отзыв от ${target.authorName} («${target.topic}») помечен как «${nextStatus === 'read' ? 'Прочитано' : 'Новое'}».`,
              'info'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });
      return { ok: true };
    },
    [buildLogEntry, requireRole]
  );

  const deleteFeedback = useCallback(
    (feedbackId: string): ActionResult => {
      const perm = requireRole(['admin']);
      if (!perm.ok) return perm;

      setState((prev) => {
        const target = prev.feedbacks.find((f) => f.id === feedbackId);
        if (!target) return prev;
        return {
          ...prev,
          feedbacks: prev.feedbacks.filter((f) => f.id !== feedbackId),
          systemLogs: [
            buildLogEntry(
              'CMS и настройки',
              'Удалено обращение',
              `Удален отзыв от ${target.authorName} («${target.topic}»).`,
              'warning'
            ),
            ...prev.systemLogs.slice(0, 99),
          ],
        };
      });
      return { ok: true };
    },
    [buildLogEntry, requireRole]
  );

  const resetDemoData = useCallback((): ActionResult => {
    const perm = requireRole(['admin']);
    if (!perm.ok) return perm;

    const fresh = createSeedState();
    fresh.systemLogs.unshift({
      id: createId('log'),
      timestamp: formatNowTimestamp(),
      module: 'CMS и настройки',
      actor: currentUser?.fullName ?? 'Администратор',
      action: 'Сброс к исходным демо-данным',
      details: 'Все справочники, меню, кассовые чеки, остатки склада и журналы восстановлены.',
      level: 'warning',
    });
    setState(fresh);
    setPosDraft(INITIAL_POS_DRAFT);
    return { ok: true };
  }, [currentUser, requireRole]);

  return (
    <CanteenContext.Provider
      value={{
        state,
        currentUser,
        storageWarning,
        posDraft,
        setPosDraft,
        resetPosDraft,
        loginWithCredentials,
        logout,
        submitFeedback,
        createOrder,
        voidOrder,
        addWarehouseItem,
        updateWarehouseItem,
        deleteWarehouseItem,
        recordWarehouseOperation,
        saveBenefitRecipient,
        toggleBenefitRecipientActive,
        deleteBenefitRecipient,
        logAnalyticsAction,
        saveDish,
        toggleDishPublished,
        deleteDish,
        updateSettings,
        saveAnnouncement,
        toggleAnnouncementPublished,
        deleteAnnouncement,
        toggleFeedbackStatus,
        deleteFeedback,
        resetDemoData,
      }}
    >
      {children}
    </CanteenContext.Provider>
  );
};

export function useCanteen(): CanteenContextValue {
  const ctx = useContext(CanteenContext);
  if (!ctx) {
    throw new Error('useCanteen должен использоваться внутри CanteenProvider');
  }
  return ctx;
}
