import type {
  BenefitCategory,
  BenefitRecipient,
  CanteenOrder,
  CanteenSettings,
  CoPayMethod,
  Dish,
  DishCategory,
  MealType,
  OrderLineItem,
  PaymentMethod,
  SessionUser,
  StockStatus,
  WarehouseItem,
  WarehouseOperationType,
} from '../types/canteen';
import {
  BENEFIT_CATEGORY_LABELS,
  DEMO_USERS,
  DISH_CATEGORY_LABELS,
  getIsoDateOffset,
  PAYMENT_METHOD_LABELS,
} from '../data/seedData';

/**
 * Чистая бизнес-логика реальной столовой ГАПОУ СО «БТМСХ».
 * Содержит расчеты кассового чека, скидки комплексного обеда, комбинированной оплаты
 * (льгота + доплата), списания продуктов по техкартам, контроль целостности сессии,
 * валидацию форм и формирование Z-отчета / защищенного CSV (UTF-8 BOM).
 */

/** Стандартный состав комплексного обеда (Борщ + Котлета + Гречка + Компот) */
export const COMPLEX_LUNCH_DISH_IDS = ['dish-05', 'dish-07', 'dish-09', 'dish-11'] as const;

const SESSION_SIG_SALT = 'btmskh-canteen-session-integrity-v4';

/** Детерминированная подпись клиентской сессии (защита от подмены роли в localStorage) */
export function signAuthSession(user: SessionUser): string {
  const payload = `${SESSION_SIG_SALT}|${user.id}|${user.login}|${user.role}|${user.fullName}`;
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

/** Проверка подписи и соответствия учетной записи справочнику ролей */
export function verifyAuthSession(
  candidate: unknown
): SessionUser | null {
  if (!candidate || typeof candidate !== 'object') return null;
  const obj = candidate as { user?: Partial<SessionUser>; sig?: unknown };
  if (!obj.user || typeof obj.sig !== 'string') return null;

  const u = obj.user;
  if (!u.id || !u.login || !u.role || !u.fullName || !u.position) return null;

  const canonical = DEMO_USERS.find(
    (d) => d.id === u.id && d.login === u.login && d.role === u.role
  );
  if (!canonical) return null;

  const safeUser: SessionUser = {
    id: canonical.id,
    login: canonical.login,
    fullName: canonical.fullName,
    position: canonical.position,
    role: canonical.role,
  };

  if (signAuthSession(safeUser) !== obj.sig) {
    return null;
  }
  return safeUser;
}

/** Определение статуса складского остатка относительно минимального порога */
export function getStockStatus(quantity: number, minThreshold: number): StockStatus {
  if (quantity <= 0) return 'out';
  if (quantity <= minThreshold) return 'low';
  return 'ok';
}

/** Текстовая метка статуса остатка */
export function getStockStatusLabel(status: StockStatus): string {
  switch (status) {
    case 'out':
      return 'Нет в наличии';
    case 'low':
      return 'Заканчивается';
    default:
      return 'В норме';
  }
}

/** Обязательные категории блюд для комплексного обеда */
export const COMPLEX_LUNCH_REQUIRED_CATEGORIES: readonly DishCategory[] = [
  'first',
  'second',
  'side',
  'drink',
] as const;

/** Расчет автоматической скидки комплексного обеда (любой полный набор: первое + второе + гарнир + напиток) */
export function calculateComplexLunchDiscount(
  items: OrderLineItem[],
  complexLunchPrice: number
): { completeSets: number; discountAmount: number } {
  if (!Number.isFinite(complexLunchPrice) || complexLunchPrice <= 0) {
    return { completeSets: 0, discountAmount: 0 };
  }

  // Раскладываем цены по категориям (по одной цене на каждую порцию)
  const pricesByCat: Record<'first' | 'second' | 'side' | 'drink', number[]> = {
    first: [],
    second: [],
    side: [],
    drink: [],
  };

  for (const line of items) {
    if (line.quantity <= 0) continue;
    if (
      line.category === 'first' ||
      line.category === 'second' ||
      line.category === 'side' ||
      line.category === 'drink'
    ) {
      for (let i = 0; i < line.quantity; i++) {
        pricesByCat[line.category].push(line.unitPrice);
      }
    }
  }

  const completeSets = Math.min(
    pricesByCat.first.length,
    pricesByCat.second.length,
    pricesByCat.side.length,
    pricesByCat.drink.length
  );

  if (completeSets <= 0) {
    return { completeSets: 0, discountAmount: 0 };
  }

  // Сортируем от более дешевых к более дорогим, чтобы скидка применялась предсказуемо
  pricesByCat.first.sort((a, b) => a - b);
  pricesByCat.second.sort((a, b) => a - b);
  pricesByCat.side.sort((a, b) => a - b);
  pricesByCat.drink.sort((a, b) => a - b);

  let totalDiscount = 0;
  for (let i = 0; i < completeSets; i++) {
    const setRetail =
      pricesByCat.first[i] +
      pricesByCat.second[i] +
      pricesByCat.side[i] +
      pricesByCat.drink[i];
    if (setRetail > complexLunchPrice) {
      totalDiscount += setRetail - complexLunchPrice;
    }
  }

  return {
    completeSets,
    discountAmount: Math.round(totalDiscount),
  };
}

/**
 * Подбор 4 блюд для кнопки «+ Комплексный обед»:
 * сначала берет эталонный набор (dish-05/07/09/11), если блюдо опубликовано и в наличии,
 * иначе автоматически подбирает доступное опубликованное обеденное блюдо той же категории.
 */
export function selectComplexLunchPresetDishes(
  dishes: Dish[],
  warehouse: WarehouseItem[],
  reservedByWarehouseId?: Map<string, number>
): { ok: true; dishes: Dish[] } | { ok: false; missingCategories: DishCategory[] } {
  const preferredByCat: Record<'first' | 'second' | 'side' | 'drink', string> = {
    first: COMPLEX_LUNCH_DISH_IDS[0],
    second: COMPLEX_LUNCH_DISH_IDS[1],
    side: COMPLEX_LUNCH_DISH_IDS[2],
    drink: COMPLEX_LUNCH_DISH_IDS[3],
  };

  const chosen: Dish[] = [];
  const missingCategories: DishCategory[] = [];
  const runningReserved = new Map<string, number>(reservedByWarehouseId ?? []);

  for (const cat of ['first', 'second', 'side', 'drink'] as const) {
    const preferred = dishes.find((d) => d.id === preferredByCat[cat]);
    const candidates: Dish[] = [];
    if (preferred && preferred.published) {
      candidates.push(preferred);
    }
    for (const d of dishes) {
      if (d.published && d.category === cat && d.mealType === 'lunch' && d.id !== preferred?.id) {
        candidates.push(d);
      }
    }
    // Для напитков допускаем опубликованный напиток из любого раздела, если обеденного нет
    if (cat === 'drink') {
      for (const d of dishes) {
        if (d.published && d.category === 'drink' && !candidates.some((c) => c.id === d.id)) {
          candidates.push(d);
        }
      }
    }

    const picked = candidates.find(
      (d) => getDishStockAvailability(d, warehouse, runningReserved).canAddOne
    );

    if (!picked) {
      missingCategories.push(cat);
      continue;
    }

    chosen.push(picked);
    for (const ing of picked.recipe ?? []) {
      const prev = runningReserved.get(ing.warehouseItemId) ?? 0;
      runningReserved.set(
        ing.warehouseItemId,
        Math.round((prev + ing.amountPerPortion) * 1000) / 1000
      );
    }
  }

  if (missingCategories.length > 0) {
    return { ok: false, missingCategories };
  }
  return { ok: true, dishes: chosen };
}

/** Расчет итогов текущего заказа на кассе (РМК продавца) */
export interface CartTotals {
  totalItemsCount: number;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  subsidyCoveredAmount: number;
  customerPayAmount: number;
  cashChange: number | null;
  cashShortage: number;
  needsCashInput: boolean;
}

export interface CalculateCartTotalsOptions {
  discountAmount?: number;
  /** Доступный остаток льготы для комбинированной оплаты (бюджет + доплата посетителем) */
  subsidyCoverLimit?: number;
  coPayMethod?: CoPayMethod;
}

export function calculateCartTotals(
  items: OrderLineItem[],
  paymentMethod: PaymentMethod,
  cashReceived?: number,
  options?: CalculateCartTotalsOptions
): CartTotals {
  let totalItemsCount = 0;
  let subtotalAmount = 0;

  for (const item of items) {
    totalItemsCount += item.quantity;
    subtotalAmount += item.unitPrice * item.quantity;
  }

  const discountAmount = Math.min(
    subtotalAmount,
    Math.max(0, Math.round(options?.discountAmount ?? 0))
  );
  const totalAmount = Math.max(0, subtotalAmount - discountAmount);

  let subsidyCoveredAmount = 0;
  let customerPayAmount = totalAmount;

  if (paymentMethod === 'subsidy') {
    if (
      typeof options?.subsidyCoverLimit === 'number' &&
      Number.isFinite(options.subsidyCoverLimit)
    ) {
      subsidyCoveredAmount = Math.min(totalAmount, Math.max(0, options.subsidyCoverLimit));
      customerPayAmount = Math.max(
        0,
        Math.round((totalAmount - subsidyCoveredAmount) * 100) / 100
      );
    } else {
      subsidyCoveredAmount = totalAmount;
      customerPayAmount = 0;
    }
  }

  const paysCash =
    paymentMethod === 'cash' ||
    (paymentMethod === 'subsidy' && customerPayAmount > 0 && options?.coPayMethod === 'cash');

  if (!paysCash || customerPayAmount <= 0) {
    return {
      totalItemsCount,
      subtotalAmount,
      discountAmount,
      totalAmount,
      subsidyCoveredAmount,
      customerPayAmount,
      cashChange: null,
      cashShortage: 0,
      needsCashInput: false,
    };
  }

  const hasCashValue = typeof cashReceived === 'number' && Number.isFinite(cashReceived);
  if (!hasCashValue) {
    return {
      totalItemsCount,
      subtotalAmount,
      discountAmount,
      totalAmount,
      subsidyCoveredAmount,
      customerPayAmount,
      cashChange: null,
      cashShortage: customerPayAmount,
      needsCashInput: true,
    };
  }

  const diff = cashReceived - customerPayAmount;

  return {
    totalItemsCount,
    subtotalAmount,
    discountAmount,
    totalAmount,
    subsidyCoveredAmount,
    customerPayAmount,
    cashChange: diff >= 0 ? Math.round(diff * 100) / 100 : null,
    cashShortage: diff < 0 ? Math.round(Math.abs(diff) * 100) / 100 : 0,
    needsCashInput: false,
  };
}

/** Форматирование номера талона (например, 42 -> «042») */
export function formatTicketNumber(num: number): string {
  return String(num).padStart(3, '0');
}

/** Расчетный расход продуктов со склада по техкартам блюд в пробитом заказе */
export interface OrderDeductionPlan {
  warehouseItemId: string;
  amount: number;
}

export function calculateOrderRecipeDeductions(
  items: OrderLineItem[],
  dishes: Dish[]
): OrderDeductionPlan[] {
  const dishMap = new Map(dishes.map((d) => [d.id, d]));
  const totalsByWhId = new Map<string, number>();

  for (const line of items) {
    const dish = dishMap.get(line.dishId);
    if (!dish?.recipe?.length) continue;
    for (const ing of dish.recipe) {
      const prev = totalsByWhId.get(ing.warehouseItemId) ?? 0;
      totalsByWhId.set(ing.warehouseItemId, prev + ing.amountPerPortion * line.quantity);
    }
  }

  const result: OrderDeductionPlan[] = [];
  for (const [warehouseItemId, rawAmount] of totalsByWhId.entries()) {
    const rounded = Math.round(rawAmount * 1000) / 1000;
    if (rounded > 0) {
      result.push({ warehouseItemId, amount: rounded });
    }
  }

  return result;
}

/** Человекочитаемое форматирование нормы ингредиента на 1 порцию (например, 0.06 кг -> «60 г») */
export function formatIngredientAmount(amount: number, unit: WarehouseItem['unit']): string {
  const rounded = Math.round(amount * 1000) / 1000;
  if (unit === 'кг' && rounded < 1) {
    return `${Math.round(rounded * 1000)} г`;
  }
  if (unit === 'л' && rounded < 1) {
    return `${Math.round(rounded * 1000)} мл`;
  }
  return `${rounded} ${unit}`;
}

/** Определение блюд, зависящих от указанного продукта склада (для предупреждений о стоп-листе и защиты удаления) */
export function getDishesAffectedByWarehouseItem(
  warehouseItemId: string,
  dishes: Dish[],
  projectedQty?: number
): { usedInDishes: Dish[]; willStopListDishes: Dish[] } {
  const usedInDishes: Dish[] = [];
  const willStopListDishes: Dish[] = [];

  for (const dish of dishes) {
    const ing = dish.recipe?.find((r) => r.warehouseItemId === warehouseItemId);
    if (!ing) continue;
    usedInDishes.push(dish);
    if (
      typeof projectedQty === 'number' &&
      Number.isFinite(projectedQty) &&
      ing.amountPerPortion > projectedQty + 0.0001
    ) {
      willStopListDishes.push(dish);
    }
  }

  return { usedInDishes, willStopListDishes };
}

/** Строка детального плана списания продуктов со склада по составу заказа */
export interface OrderStockDeductionRow {
  warehouseItemId: string;
  itemName: string;
  unit: WarehouseItem['unit'];
  required: number;
  available: number;
  remainingAfter: number;
  isShortage: boolean;
}

export interface OrderStockEvaluation {
  ok: boolean;
  rows: OrderStockDeductionRow[];
  shortages: OrderStockDeductionRow[];
}

/** Проверка достаточности продуктов на складе и расчет остатков после списания заказа */
export function evaluateOrderStockDeductions(
  items: OrderLineItem[],
  dishes: Dish[],
  warehouse: WarehouseItem[]
): OrderStockEvaluation {
  const plans = calculateOrderRecipeDeductions(items, dishes);
  const whMap = new Map(warehouse.map((w) => [w.id, w]));
  const rows: OrderStockDeductionRow[] = [];
  const shortages: OrderStockDeductionRow[] = [];

  for (const plan of plans) {
    const wh = whMap.get(plan.warehouseItemId);
    const available = wh ? wh.quantity : 0;
    const isShortage = plan.amount > available + 0.0001;
    const remainingAfter = Math.max(0, Math.round((available - plan.amount) * 1000) / 1000);
    const row: OrderStockDeductionRow = {
      warehouseItemId: plan.warehouseItemId,
      itemName: wh?.name ?? plan.warehouseItemId,
      unit: wh?.unit ?? 'кг',
      required: plan.amount,
      available,
      remainingAfter,
      isShortage,
    };
    rows.push(row);
    if (isShortage) {
      shortages.push(row);
    }
  }

  return {
    ok: shortages.length === 0,
    rows,
    shortages,
  };
}

/** Расчет доступности конкретного блюда с учетом остатков склада и уже набранного чека */
export interface DishStockAvailability {
  hasRecipe: boolean;
  canAddOne: boolean;
  maxAdditionalPortions: number;
  missingIngredients: Array<{
    warehouseItemId: string;
    itemName: string;
    unit: WarehouseItem['unit'];
    required: number;
    available: number;
  }>;
}

export function getDishStockAvailability(
  dish: Dish,
  warehouse: WarehouseItem[],
  reservedByWarehouseId: Map<string, number> = new Map()
): DishStockAvailability {
  if (!dish.recipe || dish.recipe.length === 0) {
    return {
      hasRecipe: false,
      canAddOne: true,
      maxAdditionalPortions: 999,
      missingIngredients: [],
    };
  }

  const whMap = new Map(warehouse.map((w) => [w.id, w]));
  let minPortions = Infinity;
  const missingIngredients: DishStockAvailability['missingIngredients'] = [];

  for (const ing of dish.recipe) {
    if (ing.amountPerPortion <= 0) continue;
    const wh = whMap.get(ing.warehouseItemId);
    const reserved = reservedByWarehouseId.get(ing.warehouseItemId) ?? 0;
    const available = Math.max(0, Math.round(((wh?.quantity ?? 0) - reserved) * 1000) / 1000);
    const possible = Math.floor((available + 0.0001) / ing.amountPerPortion);
    if (possible < minPortions) {
      minPortions = possible;
    }
    if (ing.amountPerPortion > available + 0.0001) {
      missingIngredients.push({
        warehouseItemId: ing.warehouseItemId,
        itemName: wh?.name ?? ing.warehouseItemId,
        unit: wh?.unit ?? 'кг',
        required: ing.amountPerPortion,
        available,
      });
    }
  }

  const maxAdditionalPortions = Number.isFinite(minPortions) ? Math.max(0, minPortions) : 999;

  return {
    hasRecipe: true,
    canAddOne: missingIngredients.length === 0 && maxAdditionalPortions >= 1,
    maxAdditionalPortions,
    missingIngredients,
  };
}

/** Результат строгой проверки дневного лимита льготника */
export interface BenefitLimitCheckResult {
  dailyLimit: number;
  usedToday: number;
  remainingBefore: number;
  remainingAfter: number;
  exceededBy: number;
  isOverLimit: boolean;
  isExpired: boolean;
}

/** Проверка дневного лимита и срока действия справки льготника за текущую дату */
export function checkBenefitDailyLimit(
  recipient: BenefitRecipient,
  orders: CanteenOrder[],
  todayIso: string,
  orderTotalAmount: number
): BenefitLimitCheckResult {
  let usedToday = 0;
  for (const o of orders) {
    if (
      o.status === 'paid' &&
      o.paymentMethod === 'subsidy' &&
      o.date === todayIso &&
      o.benefitRecipientId === recipient.id
    ) {
      usedToday += o.subsidyCoveredAmount ?? o.totalAmount;
    }
  }

  const dailyLimit = Math.max(0, recipient.dailyLimit);
  const remainingBefore = Math.max(0, Math.round((dailyLimit - usedToday) * 100) / 100);
  const projectedUsed = usedToday + Math.max(0, orderTotalAmount);
  const exceededBy =
    projectedUsed > dailyLimit ? Math.round((projectedUsed - dailyLimit) * 100) / 100 : 0;
  const remainingAfter = Math.max(0, Math.round((dailyLimit - projectedUsed) * 100) / 100);
  const isExpired = Boolean(recipient.validUntil) && recipient.validUntil < todayIso;

  return {
    dailyLimit,
    usedToday,
    remainingBefore,
    remainingAfter,
    exceededBy,
    isOverLimit: exceededBy > 0,
    isExpired,
  };
}

/** Результат применения складской операции */
export interface WarehouseApplyResult {
  ok: boolean;
  error?: string;
  updatedItems?: WarehouseItem[];
  updatedItem?: WarehouseItem;
}

/** Применение прихода или списания продукта с проверкой остатка */
export function applyWarehouseOperation(
  items: WarehouseItem[],
  itemId: string,
  type: WarehouseOperationType,
  quantity: number,
  todayIso: string
): WarehouseApplyResult {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { ok: false, error: 'Количество должно быть положительным числом больше нуля.' };
  }

  const target = items.find((i) => i.id === itemId);
  if (!target) {
    return { ok: false, error: 'Выбранный продукт не найден на складе.' };
  }

  if (type === 'writeoff' && quantity > target.quantity + 0.0001) {
    return {
      ok: false,
      error: `Недостаточно остатка на складе: доступно ${target.quantity} ${target.unit}, запрошено ${quantity} ${target.unit}.`,
    };
  }

  const nextQuantity =
    type === 'receipt'
      ? Math.round((target.quantity + quantity) * 1000) / 1000
      : Math.max(0, Math.round((target.quantity - quantity) * 1000) / 1000);

  const updatedItem: WarehouseItem = {
    ...target,
    quantity: nextQuantity,
    updatedAt: todayIso,
  };

  const updatedItems = items.map((item) => (item.id === itemId ? updatedItem : item));
  return { ok: true, updatedItems, updatedItem };
}

/** Подсчет букв (кириллица/латиница) в строке для отсева мусорного ввода вроде «12345» */
function countLetters(str: string): number {
  const matches = str.match(/[а-яА-ЯёЁa-zA-Z]/g);
  return matches ? matches.length : 0;
}

/** Ошибки валидации формы обратной связи */
export interface FeedbackFormInput {
  authorName: string;
  visitorRole: string;
  topic: string;
  message: string;
}

export type FeedbackValidationErrors = Partial<Record<keyof FeedbackFormInput, string>>;

/** Строгая валидация формы обратной связи */
export function validateFeedbackForm(input: FeedbackFormInput): FeedbackValidationErrors {
  const errors: FeedbackValidationErrors = {};
  const name = input.authorName.trim();
  const role = input.visitorRole.trim();
  const topic = input.topic.trim();
  const message = input.message.trim();

  if (!name) {
    errors.authorName = 'Укажите ваше имя и фамилию.';
  } else if (name.length < 2) {
    errors.authorName = 'Имя должно содержать не менее 2 символов.';
  } else if (countLetters(name) < 2) {
    errors.authorName = 'Имя должно содержать буквы (не только цифры или символы).';
  } else if (name.length > 80) {
    errors.authorName = 'Имя не должно превышать 80 символов.';
  }

  if (!role) {
    errors.visitorRole = 'Укажите, кто вы (студент, преподаватель, сотрудник или родитель).';
  }

  if (!topic) {
    errors.topic = 'Укажите тему обращения.';
  } else if (topic.length < 3 || countLetters(topic) < 2) {
    errors.topic = 'Тема должна содержать осмысленный текст (от 3 символов).';
  } else if (topic.length > 100) {
    errors.topic = 'Тема не должна превышать 100 символов.';
  }

  if (!message) {
    errors.message = 'Введите текст отзыва или предложения.';
  } else if (message.length < 10) {
    errors.message = 'Текст сообщения слишком короткий (минимум 10 символов).';
  } else if (message.length > 1000) {
    errors.message = 'Текст сообщения не должен превышать 1000 символов.';
  }

  return errors;
}

/** Валидация формы складской операции */
export interface WarehouseFormInput {
  itemId: string;
  type: WarehouseOperationType;
  quantityStr: string;
  reason: string;
}

export type WarehouseValidationErrors = Partial<Record<keyof WarehouseFormInput, string>>;

export function validateWarehouseForm(
  input: WarehouseFormInput,
  currentItem: WarehouseItem | undefined
): WarehouseValidationErrors {
  const errors: WarehouseValidationErrors = {};
  const parsedQty = Number(input.quantityStr.replace(',', '.'));

  if (!input.itemId || !currentItem) {
    errors.itemId = 'Выберите продукт из списка склада.';
  }

  if (!input.quantityStr.trim() || !Number.isFinite(parsedQty) || parsedQty <= 0) {
    errors.quantityStr = 'Введите корректное количество больше 0.';
  } else if (
    input.type === 'writeoff' &&
    currentItem &&
    parsedQty > currentItem.quantity + 0.0001
  ) {
    errors.quantityStr = `Нельзя списать больше текущего остатка (${currentItem.quantity} ${currentItem.unit}).`;
  }

  if (!input.reason.trim()) {
    errors.reason = 'Укажите основание операции (№ накладной или причину списания).';
  } else if (input.reason.trim().length < 4) {
    errors.reason = 'Основание должно содержать не менее 4 символов.';
  }

  return errors;
}

/** Валидация формы добавления/редактирования блюда */
export interface DishFormInput {
  code: string;
  name: string;
  mealType: MealType;
  category: DishCategory;
  priceStr: string;
  weightStr: string;
  caloriesStr: string;
  description: string;
  imageUrl?: string;
}

export type DishValidationErrors = Partial<Record<keyof DishFormInput, string>>;

/** Проверка безопасности URL изображения (только локальные пути /... или http(s)://) */
export function isValidDishImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (/\s/.test(trimmed)) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateDishForm(
  input: DishFormInput,
  existingDishes?: Dish[],
  editingDishId?: string | null
): DishValidationErrors {
  const errors: DishValidationErrors = {};
  const code = input.code.trim();
  const price = Number(input.priceStr);
  const weight = Number(input.weightStr);
  const calories = Number(input.caloriesStr);

  if (!code || code.length > 10) {
    errors.code = 'Укажите кассовый код блюда (например, 209).';
  } else if (
    existingDishes?.some(
      (d) => d.id !== editingDishId && d.code.trim().toLowerCase() === code.toLowerCase()
    )
  ) {
    errors.code = `Кассовый код #${code} уже занят другим блюдом.`;
  }

  if (!input.name.trim() || input.name.trim().length < 3) {
    errors.name = 'Название блюда должно содержать не менее 3 символов.';
  }
  if (!Number.isFinite(price) || price <= 0 || price > 2000) {
    errors.priceStr = 'Укажите корректную цену (от 1 до 2000 ₽).';
  }
  if (!Number.isFinite(weight) || weight < 10 || weight > 1500) {
    errors.weightStr = 'Укажите выход блюда в граммах (10–1500 г).';
  }
  if (!Number.isFinite(calories) || calories < 0 || calories > 3000) {
    errors.caloriesStr = 'Укажите калорийность (0–3000 ккал).';
  }
  if (!input.description.trim() || input.description.trim().length < 5) {
    errors.description = 'Добавьте краткое описание блюда (от 5 символов).';
  }
  if (input.imageUrl && !isValidDishImageUrl(input.imageUrl)) {
    errors.imageUrl = 'Укажите корректный URL (https://..., http://... или путь /src/assets/...).';
  }

  return errors;
}

/** Валидация формы записи в БД льготников (ФИО, справка, срок действия, лимит, уникальность) */
export interface BenefitRecipientFormInput {
  fullName: string;
  documentNumber: string;
  validUntil: string;
  dailyLimitStr: string;
}

export interface BenefitRecipientValidationErrors {
  fullName?: string;
  documentNumber?: string;
  validUntil?: string;
  dailyLimitStr?: string;
}

export interface BenefitRecipientValidationOptions {
  existingRecipients?: BenefitRecipient[];
  editingId?: string | null;
  todayIso?: string;
  usedToday?: number;
  active?: boolean;
}

export function validateBenefitRecipientForm(
  input: BenefitRecipientFormInput,
  options?: BenefitRecipientValidationOptions
): BenefitRecipientValidationErrors {
  const errors: BenefitRecipientValidationErrors = {};
  const fullName = input.fullName.trim().replace(/\s+/g, ' ');
  const doc = input.documentNumber.trim();
  const limit = Number(input.dailyLimitStr.replace(',', '.'));
  const existing = options?.existingRecipients ?? [];
  const editingId = options?.editingId ?? null;

  if (!fullName) {
    errors.fullName = 'Укажите ФИО льготника.';
  } else if (fullName.split(/\s+/).length < 2 || fullName.length < 5 || countLetters(fullName) < 4) {
    errors.fullName = 'Введите минимум фамилию и имя буквами (от 5 символов).';
  } else if (
    existing.some(
      (r) =>
        r.id !== editingId &&
        r.fullName.trim().replace(/\s+/g, ' ').toLowerCase() === fullName.toLowerCase()
    )
  ) {
    errors.fullName = 'Льготник с таким ФИО уже есть в базе данных.';
  }

  if (!doc) {
    errors.documentNumber = 'Укажите номер справки или удостоверения.';
  } else if (doc.length < 3) {
    errors.documentNumber = 'Номер документа слишком короткий.';
  } else if (
    existing.some(
      (r) => r.id !== editingId && r.documentNumber.trim().toLowerCase() === doc.toLowerCase()
    )
  ) {
    errors.documentNumber = 'Справка с таким номером уже зарегистрирована в БД.';
  }

  if (!input.validUntil || !/^\d{4}-\d{2}-\d{2}$/.test(input.validUntil)) {
    errors.validUntil = 'Выберите корректную дату окончания действия льготы.';
  } else if (
    !editingId &&
    options?.active !== false &&
    options?.todayIso &&
    input.validUntil < options.todayIso
  ) {
    errors.validUntil = 'Нельзя создать активного льготника с уже истекшей справкой.';
  }

  if (!input.dailyLimitStr.trim() || !Number.isFinite(limit) || limit < 50 || limit > 2000) {
    errors.dailyLimitStr = 'Дневной лимит должен быть от 50 до 2000 ₽.';
  } else if (
    editingId &&
    typeof options?.usedToday === 'number' &&
    options.usedToday > 0 &&
    limit < options.usedToday
  ) {
    errors.dailyLimitStr = `Нельзя установить лимит ниже уже использованных сегодня ${options.usedToday} ₽.`;
  }

  return errors;
}

/** Валидация формы добавления нового продукта на склад */
export interface NewWarehouseItemFormInput {
  name: string;
  quantityStr: string;
  minThresholdStr: string;
  pricePerUnitStr: string;
}

export interface NewWarehouseItemValidationErrors {
  name?: string;
  quantityStr?: string;
  minThresholdStr?: string;
  pricePerUnitStr?: string;
}

export function validateNewWarehouseItemForm(
  input: NewWarehouseItemFormInput,
  existingItems: WarehouseItem[],
  editingId?: string | null
): NewWarehouseItemValidationErrors {
  const errors: NewWarehouseItemValidationErrors = {};
  const name = input.name.trim();
  const qty = Number(input.quantityStr.replace(',', '.'));
  const threshold = Number(input.minThresholdStr.replace(',', '.'));
  const price = Number(input.pricePerUnitStr.replace(',', '.'));

  if (!name) {
    errors.name = 'Введите наименование продукта.';
  } else if (name.length < 2) {
    errors.name = 'Название должно содержать не менее 2 символов.';
  } else if (
    existingItems.some(
      (w) => w.id !== editingId && w.name.trim().toLowerCase() === name.toLowerCase()
    )
  ) {
    errors.name = 'Продукт с таким названием уже есть на складе.';
  }

  if (!editingId && (!input.quantityStr.trim() || !Number.isFinite(qty) || qty < 0)) {
    errors.quantityStr = 'Укажите корректный начальный остаток (≥ 0).';
  }

  if (!input.minThresholdStr.trim() || !Number.isFinite(threshold) || threshold < 0) {
    errors.minThresholdStr = 'Укажите минимальный порог (≥ 0).';
  }

  if (!input.pricePerUnitStr.trim() || !Number.isFinite(price) || price <= 0) {
    errors.pricePerUnitStr = 'Цена за единицу должна быть больше 0 ₽.';
  }

  return errors;
}

/** Валидация настроек столовой и реквизитов чека (CMS) */
export type SettingsValidationErrors = Partial<Record<keyof CanteenSettings, string>>;

export function validateSettingsForm(settings: CanteenSettings): SettingsValidationErrors {
  const errors: SettingsValidationErrors = {};
  if (!settings.workingHoursWeekdays.trim() || settings.workingHoursWeekdays.trim().length < 5) {
    errors.workingHoursWeekdays = 'Укажите корректный график работы (Пн–Пт).';
  }
  if (!settings.workingHoursSaturday.trim() || settings.workingHoursSaturday.trim().length < 5) {
    errors.workingHoursSaturday = 'Укажите график работы в субботу.';
  }
  if (!Number.isFinite(settings.breakfastPrice) || settings.breakfastPrice <= 0 || settings.breakfastPrice > 2000) {
    errors.breakfastPrice = 'Укажите цену завтрака от 1 до 2000 ₽.';
  }
  if (
    !Number.isFinite(settings.complexLunchPrice) ||
    settings.complexLunchPrice <= 0 ||
    settings.complexLunchPrice > 2000
  ) {
    errors.complexLunchPrice = 'Укажите цену комплексного обеда от 1 до 2000 ₽.';
  }
  if (!/^\d{10}(\d{2})?$/.test(settings.inn.trim())) {
    errors.inn = 'ИНН должен содержать 10 или 12 цифр.';
  }
  if (!settings.phone.trim() || settings.phone.trim().length < 6) {
    errors.phone = 'Укажите контактный телефон столовой.';
  }
  return errors;
}

/** Валидация выбранного диапазона дат в модуле Аналитики */
export function validateDateRange(
  startDate: string,
  endDate: string
): { ok: boolean; error?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return { ok: false, error: 'Укажите корректные даты начала и окончания периода.' };
  }
  if (startDate > endDate) {
    return {
      ok: false,
      error: 'Дата начала периода не может быть позже даты окончания. Проверьте выбранный интервал.',
    };
  }
  return { ok: true };
}

/** Фильтрация опубликованных блюд для публичного портала */
export function filterPublishedDishes(
  dishes: Dish[],
  mealType: MealType,
  category: DishCategory | 'all'
): Dish[] {
  return dishes.filter((dish) => {
    if (!dish.published) return false;
    if (dish.mealType !== mealType) return false;
    if (category !== 'all' && dish.category !== category) return false;
    return true;
  });
}

/** Вспомогательный разбор сумм чека по каналам оплаты (наличные / карта / бюджетная льгота) */
export function splitOrderFinancials(order: CanteenOrder): {
  cash: number;
  card: number;
  subsidy: number;
} {
  if (order.paymentMethod === 'cash') {
    return { cash: order.totalAmount, card: 0, subsidy: 0 };
  }
  if (order.paymentMethod === 'card') {
    return { cash: 0, card: order.totalAmount, subsidy: 0 };
  }
  const subsidy = order.subsidyCoveredAmount ?? order.totalAmount;
  const coPay = Math.max(0, order.customerPayAmount);
  if (coPay > 0) {
    return order.coPayMethod === 'card'
      ? { cash: 0, card: coPay, subsidy }
      : { cash: coPay, card: 0, subsidy };
  }
  return { cash: 0, card: 0, subsidy };
}

/** Сводные KPI продаж и Z-отчета за период */
export interface SalesPeriodSummary {
  paidOrdersCount: number;
  voidedOrdersCount: number;
  totalPortionsSold: number;
  /** Валовая стоимость проданных блюд до скидок комплексного обеда */
  grossDishRevenue: number;
  /** Суммарная скидка по комплексным обедам за период */
  totalDiscountAmount: number;
  /** Общий чистый учетный оборот (Нал + Карта + Бюджетные льготы) */
  totalRevenue: number;
  /** Фактическая денежная выручка кассы (Нал + Карта, включая доплаты) */
  actualRegisterRevenue: number;
  cashRevenue: number;
  cardRevenue: number;
  subsidyValue: number;
  subsidyOrdersCount: number;
  dineInOrdersCount: number;
  takeawayOrdersCount: number;
  averageCheck: number;
}

export function buildSalesPeriodSummary(
  orders: CanteenOrder[],
  startDate: string,
  endDate: string
): SalesPeriodSummary {
  const inPeriod = orders.filter((o) => o.date >= startDate && o.date <= endDate);
  let paidOrdersCount = 0;
  let voidedOrdersCount = 0;
  let totalPortionsSold = 0;
  let grossDishRevenue = 0;
  let totalDiscountAmount = 0;
  let totalRevenue = 0;
  let cashRevenue = 0;
  let cardRevenue = 0;
  let subsidyValue = 0;
  let subsidyOrdersCount = 0;
  let dineInOrdersCount = 0;
  let takeawayOrdersCount = 0;

  for (const order of inPeriod) {
    if (order.status === 'voided') {
      voidedOrdersCount += 1;
      continue;
    }
    paidOrdersCount += 1;
    totalPortionsSold += order.totalItemsCount;
    totalRevenue += order.totalAmount;

    const itemsGross =
      order.items.length > 0
        ? order.items.reduce((sum, item) => sum + item.lineTotal, 0)
        : order.totalAmount;
    const orderDiscount =
      typeof order.discountAmount === 'number'
        ? Math.max(0, order.discountAmount)
        : Math.max(0, itemsGross - order.totalAmount);
    grossDishRevenue += itemsGross;
    totalDiscountAmount += orderDiscount;

    if (order.servingMode === 'takeaway') {
      takeawayOrdersCount += 1;
    } else {
      dineInOrdersCount += 1;
    }

    const fin = splitOrderFinancials(order);
    cashRevenue += fin.cash;
    cardRevenue += fin.card;
    subsidyValue += fin.subsidy;
    if (order.paymentMethod === 'subsidy') {
      subsidyOrdersCount += 1;
    }
  }

  const actualRegisterRevenue = cashRevenue + cardRevenue;
  const averageCheck =
    paidOrdersCount > 0 ? Math.round(totalRevenue / paidOrdersCount) : 0;

  return {
    paidOrdersCount,
    voidedOrdersCount,
    totalPortionsSold,
    grossDishRevenue,
    totalDiscountAmount,
    totalRevenue,
    actualRegisterRevenue,
    cashRevenue,
    cardRevenue,
    subsidyValue,
    subsidyOrdersCount,
    dineInOrdersCount,
    takeawayOrdersCount,
    averageCheck,
  };
}

/** Строка аналитики использования льгот по ФИО за период */
export interface BenefitUsageRow {
  recipientId: string;
  fullName: string;
  categoryLabel: string;
  ordersCount: number;
  totalBudgetValue: number;
}

export function buildBenefitUsageReport(
  orders: CanteenOrder[],
  recipients: BenefitRecipient[],
  startDate: string,
  endDate: string
): BenefitUsageRow[] {
  const byId = new Map<string, BenefitUsageRow>();
  const recipientMap = new Map(recipients.map((r) => [r.id, r]));

  for (const o of orders) {
    if (o.status !== 'paid' || o.paymentMethod !== 'subsidy') continue;
    if (o.date < startDate || o.date > endDate) continue;

    const key = o.benefitRecipientId ?? `anon-${o.benefitRecipientName ?? 'unknown'}`;
    const rec = o.benefitRecipientId ? recipientMap.get(o.benefitRecipientId) : undefined;
    const catKey: BenefitCategory = o.benefitCategory ?? rec?.category ?? 'budget';
    const budgetPart = o.subsidyCoveredAmount ?? o.totalAmount;
    const existing = byId.get(key);

    if (existing) {
      existing.ordersCount += 1;
      existing.totalBudgetValue += budgetPart;
    } else {
      byId.set(key, {
        recipientId: key,
        fullName: o.benefitRecipientName ?? rec?.fullName ?? 'Льготный талон (без ФИО)',
        categoryLabel: BENEFIT_CATEGORY_LABELS[catKey],
        ordersCount: 1,
        totalBudgetValue: budgetPart,
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.totalBudgetValue - a.totalBudgetValue);
}

/** Строка товарного отчета по проданным блюдам за период */
export interface DishSalesReportRow {
  dishId: string;
  dishCode: string;
  dishName: string;
  category: DishCategory;
  unitPrice: number;
  portionsSold: number;
  revenue: number;
  sharePercent: number;
}

export function buildDishSalesReport(
  orders: CanteenOrder[],
  startDate: string,
  endDate: string
): DishSalesReportRow[] {
  const activeOrders = orders.filter(
    (o) => o.status === 'paid' && o.date >= startDate && o.date <= endDate
  );

  const byDish = new Map<
    string,
    {
      dishId: string;
      dishCode: string;
      dishName: string;
      category: DishCategory;
      unitPrice: number;
      portionsSold: number;
      revenue: number;
    }
  >();

  let grandRevenue = 0;

  for (const order of activeOrders) {
    for (const item of order.items) {
      grandRevenue += item.lineTotal;
      const existing = byDish.get(item.dishId);
      if (existing) {
        existing.portionsSold += item.quantity;
        existing.revenue += item.lineTotal;
      } else {
        byDish.set(item.dishId, {
          dishId: item.dishId,
          dishCode: item.dishCode,
          dishName: item.dishName,
          category: item.category,
          unitPrice: item.unitPrice,
          portionsSold: item.quantity,
          revenue: item.lineTotal,
        });
      }
    }
  }

  return Array.from(byDish.values())
    .sort((a, b) => b.revenue - a.revenue)
    .map((row) => ({
      ...row,
      sharePercent:
        grandRevenue > 0 ? Math.round((row.revenue / grandRevenue) * 1000) / 10 : 0,
    }));
}

/** Данные для столбчатого графика выручки по дням (Наличные / Карта / Льготные талоны) */
export interface SevenDaySalesPoint {
  date: string;
  label: string;
  cash: number;
  card: number;
  subsidy: number;
  ordersCount: number;
}

/** Максимальное число дней, отображаемых на столбчатом графике аналитики */
export const MAX_ANALYTICS_CHART_DAYS = 60;

/** Подсчет количества календарных дней в диапазоне [startDate, endDate] включительно */
export function getPeriodDaysCount(startDate: string, endDate: string): number {
  if (!validateDateRange(startDate, endDate).ok) return 0;
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startObj = new Date(sy, sm - 1, sd);
  const endObj = new Date(ey, em - 1, ed);
  return Math.round((endObj.getTime() - startObj.getTime()) / (24 * 60 * 60 * 1000)) + 1;
}

/** Динамический график выручки строго по выбранному периоду [startDate, endDate] */
export function buildPeriodSalesChartData(
  orders: CanteenOrder[],
  startDate: string,
  endDate: string
): SevenDaySalesPoint[] {
  if (!validateDateRange(startDate, endDate).ok) return [];

  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startObj = new Date(sy, sm - 1, sd);
  const endObj = new Date(ey, em - 1, ed);

  const dayDiff = Math.round((endObj.getTime() - startObj.getTime()) / (24 * 60 * 60 * 1000));
  const cappedDays = Math.min(dayDiff, MAX_ANALYTICS_CHART_DAYS - 1);
  const effectiveStart = new Date(endObj.getFullYear(), endObj.getMonth(), endObj.getDate());
  effectiveStart.setDate(effectiveStart.getDate() - cappedDays);

  const byDate = new Map<string, { cash: number; card: number; subsidy: number; ordersCount: number }>();
  for (const o of orders) {
    if (o.status !== 'paid' || o.date < startDate || o.date > endDate) continue;
    const prev = byDate.get(o.date) ?? { cash: 0, card: 0, subsidy: 0, ordersCount: 0 };
    const fin = splitOrderFinancials(o);
    prev.cash += fin.cash;
    prev.card += fin.card;
    prev.subsidy += fin.subsidy;
    prev.ordersCount += 1;
    byDate.set(o.date, prev);
  }

  const points: SevenDaySalesPoint[] = [];
  for (let i = 0; i <= cappedDays; i++) {
    const iso = getIsoDateOffset(i, effectiveStart);
    const agg = byDate.get(iso) ?? { cash: 0, card: 0, subsidy: 0, ordersCount: 0 };
    const [, month, day] = iso.split('-');
    points.push({
      date: iso,
      label: `${day}.${month}`,
      cash: agg.cash,
      card: agg.card,
      subsidy: agg.subsidy,
      ordersCount: agg.ordersCount,
    });
  }

  return points;
}

export function buildSevenDaySalesChartData(
  orders: CanteenOrder[],
  referenceDate: Date = new Date()
): SevenDaySalesPoint[] {
  const start = getIsoDateOffset(-6, referenceDate);
  const end = getIsoDateOffset(0, referenceDate);
  return buildPeriodSalesChartData(orders, start, end);
}

/** Данные для круговой диаграммы по способам оплаты */
export interface PaymentPiePoint {
  method: PaymentMethod;
  name: string;
  value: number;
}

export function buildPaymentPieData(
  orders: CanteenOrder[],
  startDate: string,
  endDate: string
): PaymentPiePoint[] {
  const summary = buildSalesPeriodSummary(orders, startDate, endDate);
  return [
    { method: 'cash', name: PAYMENT_METHOD_LABELS.cash, value: summary.cashRevenue },
    { method: 'card', name: PAYMENT_METHOD_LABELS.card, value: summary.cardRevenue },
    { method: 'subsidy', name: PAYMENT_METHOD_LABELS.subsidy, value: summary.subsidyValue },
  ];
}

/** Экранирование значения ячейки CSV + защита от CSV Formula Injection (=, +, -, @, TAB, CR) */
export function escapeCsvCell(value: string | number): string {
  let str = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Генерация товарного Z-отчета и реестра льготников в CSV с UTF-8 BOM (\uFEFF) и разделителем ";"
 * для безопасного и корректного открытия кириллицы в Microsoft Excel.
 */
export function generateSalesReportCsv(
  rows: DishSalesReportRow[],
  summary: SalesPeriodSummary,
  startDate: string,
  endDate: string,
  benefitRows?: BenefitUsageRow[]
): string {
  const lines: string[] = [
    escapeCsvCell(
      `Товарный отчет и сводка продаж столовой ГАПОУ СО «БТМСХ» за период с ${startDate} по ${endDate}`
    ),
    escapeCsvCell(
      `Пробито чеков: ${summary.paidOrdersCount} (В зале: ${summary.dineInOrdersCount}, С собой: ${summary.takeawayOrdersCount}) | Фактическая касса (Нал+Карта): ${summary.actualRegisterRevenue} руб. (Наличные: ${summary.cashRevenue} руб., Карта: ${summary.cardRevenue} руб.) | Бюджет (Льготы): ${summary.subsidyValue} руб. | Общий оборот: ${summary.totalRevenue} руб. | Возвраты: ${summary.voidedOrdersCount}`
    ),
    ['Код', 'Наименование блюда', 'Категория', 'Цена (руб.)', 'Продано порций', 'Выручка (руб.)', 'Доля (%)']
      .map(escapeCsvCell)
      .join(';'),
  ];

  for (const r of rows) {
    lines.push(
      [
        r.dishCode,
        r.dishName,
        DISH_CATEGORY_LABELS[r.category],
        r.unitPrice,
        r.portionsSold,
        r.revenue,
        r.sharePercent,
      ]
        .map(escapeCsvCell)
        .join(';')
    );
  }

  if (summary.totalDiscountAmount > 0) {
    lines.push(
      ['ИТОГО ПО БЛЮДАМ (ДО СКИДОК)', '', '', '', summary.totalPortionsSold, summary.grossDishRevenue, '100']
        .map(escapeCsvCell)
        .join(';')
    );
    lines.push(
      ['СКИДКИ ПО КОМПЛЕКСНЫМ ОБЕДАМ', '', '', '', '', -summary.totalDiscountAmount, '']
        .map(escapeCsvCell)
        .join(';')
    );
    lines.push(
      ['ИТОГО ЧИСТЫЙ ОБОРОТ', '', '', '', summary.totalPortionsSold, summary.totalRevenue, '100']
        .map(escapeCsvCell)
        .join(';')
    );
  } else {
    lines.push(
      ['ИТОГО ПО БЛЮДАМ', '', '', '', summary.totalPortionsSold, summary.totalRevenue, '100']
        .map(escapeCsvCell)
        .join(';')
    );
  }

  if (benefitRows && benefitRows.length > 0) {
    lines.push('');
    lines.push(escapeCsvCell('РЕЕСТР ВЫДАЧ ПО ЛЬГОТНЫМ ТАЛОНАМ (ФИО)'));
    lines.push(['ФИО льготника', 'Категория льготы', 'Количество талонов', 'Сумма по бюджету (руб.)'].map(escapeCsvCell).join(';'));
    for (const b of benefitRows) {
      lines.push(
        [b.fullName, b.categoryLabel, b.ordersCount, b.totalBudgetValue]
          .map(escapeCsvCell)
          .join(';')
      );
    }
  }

  return '\uFEFF' + lines.join('\r\n');
}

/** Форматирование суммы в рублях */
export function formatRub(amount: number): string {
  return `${Math.round(amount).toLocaleString('ru-RU')} ₽`;
}

/** Текущие дата и время для журналов событий */
export function formatNowTimestamp(date: Date = new Date()): string {
  const isoDate = getIsoDateOffset(0, date);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${isoDate} ${hh}:${mm}`;
}

/** Текущее время ЧЧ:ММ */
export function formatNowTime(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
