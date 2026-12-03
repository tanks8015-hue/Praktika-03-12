/**
 * Типы данных интегрированной информационной системы столовой ГАПОУ СО «БТМСХ».
 * Архитектура отражает реальную работу студенческой столовой:
 * Публичный портал, Авторизация, Касса и печать чеков/талонов (РМК продавца),
 * Ввод блюд (с техкартами) и новых продуктов на склад, Склад продуктов,
 * БД льготников (ФИО), Аналитика (только для администратора) и CMS.
 */

/** Роли сотрудников столовой */
export type UserRole = 'admin' | 'cashier' | 'storekeeper';

/** Учетная запись сотрудника (полная запись в справочнике) */
export interface AuthUser {
  id: string;
  login: string;
  password: string;
  fullName: string;
  position: string;
  role: UserRole;
}

/** Безопасная сессия сотрудника без пароля (хранится в состоянии и localStorage) */
export type SessionUser = Omit<AuthUser, 'password'>;

/** Прием пищи */
export type MealType = 'breakfast' | 'lunch';

/** Категория блюда в меню */
export type DishCategory = 'first' | 'second' | 'side' | 'drink' | 'bakery';

/** Строка технологической карты (расход продукта на 1 порцию блюда) */
export interface RecipeIngredient {
  warehouseItemId: string;
  amountPerPortion: number;
}

/** Блюдо меню столовой */
export interface Dish {
  id: string;
  /** Короткий кассовый код блюда (например, 101) */
  code: string;
  name: string;
  mealType: MealType;
  category: DishCategory;
  price: number;
  weightGrams: number;
  calories: number;
  description: string;
  published: boolean;
  imageUrl?: string;
  /** Нормы списания продуктов со склада на 1 порцию */
  recipe?: RecipeIngredient[];
}

/** Способ оплаты заказа на кассе */
export type PaymentMethod = 'cash' | 'card' | 'subsidy';

/** Способ доплаты разницы сверх дневного лимита льготника */
export type CoPayMethod = 'cash' | 'card';

/** Пометка на талон (способ выдачи заказа на раздаче) */
export type ServingMode = 'dine_in' | 'takeaway';

/** Категория льготного питания в БД льготников */
export type BenefitCategory =
  | 'orphan'
  | 'large_family'
  | 'budget'
  | 'svo_family'
  | 'disabled';

/** Запись в базе данных льготников (ФИО и основание льготы) */
export interface BenefitRecipient {
  id: string;
  fullName: string;
  category: BenefitCategory;
  documentNumber: string;
  validUntil: string;
  dailyLimit: number;
  active: boolean;
}

/** Позиция внутри кассового чека / заказа */
export interface OrderLineItem {
  dishId: string;
  dishCode: string;
  dishName: string;
  category: DishCategory;
  weightGrams: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

/** Зафиксированное списание ингредиента со склада на момент пробития чека */
export interface DeductedStockRecord {
  warehouseItemId: string;
  itemName: string;
  unit: WarehouseUnit;
  amount: number;
}

/** Пробитый кассовый чек с отрывным талоном на раздачу */
export interface CanteenOrder {
  id: string;
  /** Порядковый номер талона за смену (например, 42 -> «ТАЛОН № 042») */
  ticketNumber: number;
  /** Номер фискального/кассового чека (например, Ч-20261123-042) */
  receiptNumber: string;
  /** Дата смены YYYY-MM-DD */
  date: string;
  /** Время пробития ЧЧ:ММ */
  time: string;
  createdAt: string;
  cashierName: string;
  items: OrderLineItem[];
  totalItemsCount: number;
  /** Стоимость блюд до скидки комплексного обеда */
  subtotalAmount?: number;
  /** Скидка по комплексному обеду (если применена) */
  discountAmount?: number;
  /** Признак применения тарифа комплексного обеда */
  isComplexLunchDiscount?: boolean;
  /** Итоговая учетная стоимость чека (с учетом скидки комплекса) */
  totalAmount: number;
  /** Сумма, покрытая бюджетом по льготному талону (при оплате «Льгота») */
  subsidyCoveredAmount?: number;
  /** Фактически оплачено посетителем (0 ₽ при полном покрытии льготой, либо сумма доплаты) */
  customerPayAmount: number;
  paymentMethod: PaymentMethod;
  /** Способ доплаты посетителем сверх дневного лимита льготника */
  coPayMethod?: CoPayMethod;
  /** Пометка на талон: сразу в зале или с собой */
  servingMode: ServingMode;
  /** Ссылка на льготника из БД при оплате льготным талоном */
  benefitRecipientId?: string;
  benefitRecipientName?: string;
  benefitCategory?: BenefitCategory;
  /** Внесенная сумма наличными (для расчета сдачи) */
  cashReceived?: number;
  /** Сдача наличными */
  cashChange?: number;
  /** Дополнительное примечание повару (например, «без подливы») */
  comment?: string;
  /** Снимок списанных продуктов склада для точного возврата при аннулировании */
  deductedStock?: DeductedStockRecord[];
  /** Статус чека: пробит или оформлен возврат */
  status: 'paid' | 'voided';
  /** Причина аннулирования / возврата чека */
  voidReason?: string;
  /** Дата и время возврата */
  voidedAt?: string;
}

/** Единицы измерения на складе */
export type WarehouseUnit = 'кг' | 'л' | 'шт' | 'уп';

/** Категория продуктов на складе */
export type WarehouseCategory =
  | 'Мясо и птица'
  | 'Овощи'
  | 'Крупы и бакалея'
  | 'Молочные продукты'
  | 'Хлеб и выпечка'
  | 'Напитки';

/** Статус остатка продукта */
export type StockStatus = 'ok' | 'low' | 'out';

/** Позиция склада продуктов */
export interface WarehouseItem {
  id: string;
  name: string;
  category: WarehouseCategory;
  quantity: number;
  unit: WarehouseUnit;
  minThreshold: number;
  pricePerUnit: number;
  updatedAt: string;
}

/** Тип складской операции */
export type WarehouseOperationType = 'receipt' | 'writeoff';

/** Запись в журнале складских операций */
export interface WarehouseOperation {
  id: string;
  date: string;
  itemId: string;
  itemName: string;
  unit: WarehouseUnit;
  type: WarehouseOperationType;
  quantity: number;
  reason: string;
  performedBy: string;
  amount: number;
}

/** Объявление / новость столовой на главной странице */
export interface Announcement {
  id: string;
  title: string;
  content: string;
  date: string;
  important: boolean;
  published: boolean;
}

/** Настройки публичной части и кассы (CMS) */
export interface CanteenSettings {
  organizationName: string;
  shortName: string;
  inn: string;
  workingHoursWeekdays: string;
  workingHoursSaturday: string;
  weekendNote: string;
  address: string;
  phone: string;
  breakfastPrice: number;
  complexLunchPrice: number;
}

/** Обращение / отзыв с публичного портала */
export interface FeedbackItem {
  id: string;
  authorName: string;
  visitorRole: string;
  topic: string;
  message: string;
  createdAt: string;
  status: 'new' | 'read';
}

/** Модуль-источник события для журнала отладки */
export type SystemModuleName =
  | 'Публичный портал'
  | 'Авторизация'
  | 'Касса и чеки'
  | 'Ввод блюд и склада'
  | 'Склад продуктов'
  | 'БД льготников'
  | 'Аналитика'
  | 'CMS и настройки';

/** Запись в журнале системных событий */
export interface SystemLogEntry {
  id: string;
  timestamp: string;
  module: SystemModuleName;
  actor: string;
  action: string;
  details: string;
  level: 'info' | 'success' | 'warning';
}

/** Активный раздел панели управления */
export type AdminModuleTab =
  | 'pos'
  | 'catalog'
  | 'warehouse'
  | 'benefits'
  | 'analytics'
  | 'cms';

/** Сохраняемый черновик текущего заказа на кассе (не теряется при переключении вкладок) */
export interface PosDraftState {
  cart: OrderLineItem[];
  paymentMethod: PaymentMethod;
  coPayMethod: CoPayMethod;
  allowCoPay: boolean;
  servingMode: ServingMode;
  selectedBenefitId: string;
  cashInputStr: string;
  orderComment: string;
}

/** Единое состояние приложения, сохраняемое в localStorage */
export interface CanteenState {
  settings: CanteenSettings;
  dishes: Dish[];
  /** База данных льготников (ФИО, категория, № справки, лимит) */
  benefitRecipients: BenefitRecipient[];
  /** Все пробитые кассовые чеки и талоны */
  orders: CanteenOrder[];
  /** Счетчик следующего номера талона за текущую дату смены */
  nextTicketNumber: number;
  /** Дата смены (YYYY-MM-DD), к которой относится счетчик талонов */
  lastTicketDate?: string;
  warehouse: WarehouseItem[];
  warehouseOperations: WarehouseOperation[];
  announcements: Announcement[];
  feedbacks: FeedbackItem[];
  systemLogs: SystemLogEntry[];
}
