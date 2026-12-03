import type {
  AuthUser,
  BenefitCategory,
  BenefitRecipient,
  CanteenOrder,
  CanteenState,
  Dish,
  DishCategory,
  MealType,
  OrderLineItem,
  PaymentMethod,
  ServingMode,
  UserRole,
  WarehouseCategory,
  WarehouseUnit,
} from '../types/canteen';

/** Справочник названий категорий блюд */
export const DISH_CATEGORY_LABELS: Record<DishCategory, string> = {
  first: 'Первое',
  second: 'Второе',
  side: 'Гарнир',
  drink: 'Напиток',
  bakery: 'Выпечка',
};

/** Справочник приемов пищи */
export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: 'Завтрак',
  lunch: 'Обед',
};

/** Справочник способов оплаты на кассе */
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Наличные',
  card: 'Банковская карта',
  subsidy: 'Льготный талон',
};

/** Пометка на талон (способ выдачи заказа) */
export const SERVING_MODE_LABELS: Record<ServingMode, string> = {
  dine_in: 'Сразу (в зале)',
  takeaway: 'С собой',
};

/** Справочник категорий льготного питания в БД льготников */
export const BENEFIT_CATEGORY_LABELS: Record<BenefitCategory, string> = {
  orphan: 'Дети-сироты',
  large_family: 'Многодетная семья',
  budget: 'Льгота — бюджет',
  svo_family: 'Семья участника СВО',
  disabled: 'Инвалидность',
};

/** Категории продуктов на складе */
export const WAREHOUSE_CATEGORIES: WarehouseCategory[] = [
  'Мясо и птица',
  'Овощи',
  'Крупы и бакалея',
  'Молочные продукты',
  'Хлеб и выпечка',
  'Напитки',
];

/** Единицы измерения склада */
export const WAREHOUSE_UNITS: WarehouseUnit[] = ['кг', 'л', 'шт', 'уп'];

/** Названия ролей сотрудников для интерфейса */
export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Администратор / Заведующая',
  cashier: 'Продавец-кассир',
  storekeeper: 'Кладовщик',
};

/** Демонстрационные учетные записи для проверки ролевого доступа */
export const DEMO_USERS: AuthUser[] = [
  {
    id: 'usr-admin',
    login: 'admin',
    password: 'admin123',
    fullName: 'Смирнова Елена Викторовна',
    position: 'Заведующая столовой (Администратор)',
    role: 'admin',
  },
  {
    id: 'usr-cashier',
    login: 'kassa',
    password: 'kassa123',
    fullName: 'Кузнецова Ольга Петровна',
    position: 'Продавец-кассир линии раздачи',
    role: 'cashier',
  },
  {
    id: 'usr-storekeeper',
    login: 'sklad',
    password: 'sklad123',
    fullName: 'Морозова Татьяна Ивановна',
    position: 'Кладовщик продовольственного склада',
    role: 'storekeeper',
  },
];

/** Реальное расписание работы линии раздачи и буфета столовой */
export const SERVING_SCHEDULE = [
  {
    id: 'srv-1',
    period: 'Утренние завтраки и буфет',
    time: '08:00 – 11:30',
    description: 'Горячие молочные каши, творожные запеканки, свежая выпечка и горячий чай',
  },
  {
    id: 'srv-2',
    period: 'Основная выдача обедов (пик)',
    time: '11:30 – 14:30',
    description: 'Первые и вторые горячие блюда, гарниры, комплексные обеды, салаты и компот',
  },
  {
    id: 'srv-3',
    period: 'Полдник и буфетная продукция',
    time: '14:30 – 16:00',
    description: 'Выпечка собственной пекарни, напитки и оставшиеся горячие блюда линии раздачи',
  },
  {
    id: 'srv-4',
    period: 'Субботнее обслуживание',
    time: '08:30 – 14:00',
    description: 'Завтраки, горячие обеды и свежая выпечка в сокращенном режиме учебного дня',
  },
];

/** Порядок обслуживания на кассе и категории льгот */
export const SERVICE_MEMO_ITEMS = [
  {
    title: 'Порядок заказа и получения по талону',
    summary: 'Оплата на кассе → получение кассового чека и отрывного талона → выдача блюд на раздаче',
    details:
      'Посетитель называет выбранные блюда продавцу-кассиру. После оплаты печатается кассовый чек с отрывным талоном с номером заказа, по которому повар на линии раздачи выдает горячие порции.',
  },
  {
    title: 'Способы оплаты на кассе',
    summary: 'Наличный расчет, банковская карта (МИР / СБП) и льготные талоны',
    details:
      'Касса принимает наличные со сдачей, безналичную оплату банковской картой, а также проводит выдачу по утвержденным льготным талонам техникума.',
  },
  {
    title: 'Льготное питание студентов БТМСХ',
    summary: 'Дети-сироты, студенты из многодетных семей и льготные бюджетные категории',
    details:
      'Оформление права на льготный талон производится через социальный отдел техникума (каб. №14). На кассе пробивается нулевой чек с пометкой «Льготный талон» для строгого складского и бюджетного учета.',
  },
  {
    title: 'Свежесть и стандарты ГОСТ',
    summary: 'Ежедневная закладка продуктов по технологическим картам и бракеражный контроль',
    details:
      'Каждая порция имеет утвержденный выход в граммах и автоматически учитывается при списании продуктов со склада столовой.',
  },
];

/** Вспомогательная функция формирования даты YYYY-MM-DD со смещением от сегодня */
export function getIsoDateOffset(daysOffset: number, baseDate: Date = new Date()): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Базовый каталог блюд с кодами кассы и технологическими картами списания */
function createInitialDishes(): Dish[] {
  return [
    {
      id: 'dish-01',
      code: '101',
      name: 'Каша овсяная молочная со сливочным маслом',
      mealType: 'breakfast',
      category: 'second',
      price: 55,
      weightGrams: 250,
      calories: 245,
      description: 'Сварена на цельном молоке с добавлением кусочка сливочного масла ГОСТ.',
      published: true,
      imageUrl: '/src/assets/images/dish_breakfast_porridge_1795423894145.jpg',
      recipe: [
        { warehouseItemId: 'wh-07', amountPerPortion: 0.07 },
        { warehouseItemId: 'wh-10', amountPerPortion: 0.18 },
        { warehouseItemId: 'wh-11', amountPerPortion: 0.015 },
        { warehouseItemId: 'wh-09', amountPerPortion: 0.015 },
      ],
    },
    {
      id: 'dish-02',
      code: '102',
      name: 'Запеканка творожная со сгущенным молоком',
      mealType: 'breakfast',
      category: 'second',
      price: 70,
      weightGrams: 180,
      calories: 310,
      description: 'Нежная запеканка из свежего творога 5% жирности, подается теплой.',
      published: true,
      imageUrl: '/src/assets/images/dish_cottage_casserole_1796288602046.jpg',
      recipe: [
        { warehouseItemId: 'wh-12', amountPerPortion: 0.14 },
        { warehouseItemId: 'wh-08', amountPerPortion: 0.02 },
        { warehouseItemId: 'wh-09', amountPerPortion: 0.02 },
        { warehouseItemId: 'wh-19', amountPerPortion: 0.03 },
      ],
    },
    {
      id: 'dish-03',
      code: '103',
      name: 'Ватрушка с творогом домашняя',
      mealType: 'breakfast',
      category: 'bakery',
      price: 38,
      weightGrams: 100,
      calories: 285,
      description: 'Сдобная выпечка собственной пекарни техникума, утренняя партия.',
      published: true,
      imageUrl: '/src/assets/images/dish_vatrushka_bakery.svg',
      recipe: [
        { warehouseItemId: 'wh-08', amountPerPortion: 0.06 },
        { warehouseItemId: 'wh-12', amountPerPortion: 0.04 },
        { warehouseItemId: 'wh-09', amountPerPortion: 0.015 },
      ],
    },
    {
      id: 'dish-04',
      code: '104',
      name: 'Чай черный с лимоном и сахаром',
      mealType: 'breakfast',
      category: 'drink',
      price: 20,
      weightGrams: 200,
      calories: 48,
      description: 'Свежезаваренный листовой чай со свежей долькой лимона.',
      published: true,
      imageUrl: '/src/assets/images/dish_black_tea_lemon.svg',
      recipe: [
        { warehouseItemId: 'wh-14', amountPerPortion: 0.02 },
        { warehouseItemId: 'wh-18', amountPerPortion: 0.015 },
        { warehouseItemId: 'wh-09', amountPerPortion: 0.015 },
      ],
    },
    {
      id: 'dish-05',
      code: '201',
      name: 'Борщ классический со сметаной и зеленью',
      mealType: 'lunch',
      category: 'first',
      price: 65,
      weightGrams: 300,
      calories: 195,
      description: 'Наваристый борщ на говяжьем бульоне со свежей капустой, свеклой и сметаной.',
      published: true,
      imageUrl: '/src/assets/images/dish_borscht_lunch_1795423894790.jpg',
      recipe: [
        { warehouseItemId: 'wh-01', amountPerPortion: 0.06 },
        { warehouseItemId: 'wh-05', amountPerPortion: 0.07 },
        { warehouseItemId: 'wh-04', amountPerPortion: 0.08 },
        { warehouseItemId: 'wh-03', amountPerPortion: 0.08 },
        { warehouseItemId: 'wh-16', amountPerPortion: 0.025 },
      ],
    },
    {
      id: 'dish-06',
      code: '202',
      name: 'Суп-лапша домашняя с курицей',
      mealType: 'lunch',
      category: 'first',
      price: 60,
      weightGrams: 300,
      calories: 170,
      description: 'Прозрачный куриный бульон с нежным филе, морковью и яичной лапшой.',
      published: true,
      imageUrl: '/src/assets/images/dish_noodle_soup_1796288597065.jpg',
      recipe: [
        { warehouseItemId: 'wh-02', amountPerPortion: 0.07 },
        { warehouseItemId: 'wh-03', amountPerPortion: 0.06 },
        { warehouseItemId: 'wh-08', amountPerPortion: 0.04 },
      ],
    },
    {
      id: 'dish-07',
      code: '203',
      name: 'Котлета домашняя из говядины с подливой',
      mealType: 'lunch',
      category: 'second',
      price: 88,
      weightGrams: 120,
      calories: 290,
      description: 'Сочная мясная котлета из охлажденной говядины с классическим томатным соусом.',
      published: true,
      imageUrl: '/src/assets/images/dish_cutlet_buckwheat_1795423894208.jpg',
      recipe: [
        { warehouseItemId: 'wh-01', amountPerPortion: 0.11 },
        { warehouseItemId: 'wh-08', amountPerPortion: 0.02 },
      ],
    },
    {
      id: 'dish-08',
      code: '204',
      name: 'Филе куриное запеченное под сырной корочкой',
      mealType: 'lunch',
      category: 'second',
      price: 92,
      weightGrams: 130,
      calories: 265,
      description: 'Диетическое филе птицы, запеченное в пароконвектомате со сливочным сыром.',
      published: true,
      imageUrl: '/src/assets/images/dish_chicken_cheese_1796288597765.jpg',
      recipe: [
        { warehouseItemId: 'wh-02', amountPerPortion: 0.13 },
        { warehouseItemId: 'wh-17', amountPerPortion: 0.025 },
        { warehouseItemId: 'wh-11', amountPerPortion: 0.01 },
      ],
    },
    {
      id: 'dish-09',
      code: '205',
      name: 'Гречка рассыпчатая со сливочным маслом',
      mealType: 'lunch',
      category: 'side',
      price: 35,
      weightGrams: 180,
      calories: 215,
      description: 'Ядрица высшего сорта, приготовленная на пару с ароматным маслом.',
      published: true,
      imageUrl: '/src/assets/images/dish_buckwheat_side_1796288598442.jpg',
      recipe: [
        { warehouseItemId: 'wh-06', amountPerPortion: 0.08 },
        { warehouseItemId: 'wh-11', amountPerPortion: 0.01 },
      ],
    },
    {
      id: 'dish-10',
      code: '206',
      name: 'Картофельное пюре на молоке',
      mealType: 'lunch',
      category: 'side',
      price: 40,
      weightGrams: 180,
      calories: 190,
      description: 'Воздушное пюре из свежего картофеля урожая Саратовской области.',
      published: true,
      imageUrl: '/src/assets/images/dish_mashed_potato_1796288598779.jpg',
      recipe: [
        { warehouseItemId: 'wh-03', amountPerPortion: 0.2 },
        { warehouseItemId: 'wh-10', amountPerPortion: 0.05 },
        { warehouseItemId: 'wh-11', amountPerPortion: 0.01 },
      ],
    },
    {
      id: 'dish-11',
      code: '207',
      name: 'Компот из сухофруктов витаминный',
      mealType: 'lunch',
      category: 'drink',
      price: 25,
      weightGrams: 200,
      calories: 92,
      description: 'Натуральный компот из яблок, кураги и изюма без консервантов.',
      published: true,
      imageUrl: '/src/assets/images/dish_compote_drink_1796288600474.jpg',
      recipe: [
        { warehouseItemId: 'wh-15', amountPerPortion: 0.04 },
        { warehouseItemId: 'wh-09', amountPerPortion: 0.025 },
      ],
    },
    {
      id: 'dish-12',
      code: '208',
      name: 'Пирожок печеный с капустой и яйцом',
      mealType: 'lunch',
      category: 'bakery',
      price: 32,
      weightGrams: 95,
      calories: 240,
      description: 'Черновик сезонного блюда (скрыт с сайта и кассы до публикации в CMS).',
      published: false,
      imageUrl: '/src/assets/images/dish_cabbage_pie.svg',
      recipe: [
        { warehouseItemId: 'wh-08', amountPerPortion: 0.06 },
        { warehouseItemId: 'wh-04', amountPerPortion: 0.05 },
      ],
    },
  ];
}

/** Начальная база данных льготников столовой БТМСХ (ФИО, категория, документ, лимит) */
function createInitialBenefitRecipients(): BenefitRecipient[] {
  return [
    {
      id: 'ben-01',
      fullName: 'Волков Артем Сергеевич',
      category: 'orphan',
      documentNumber: 'УД-2026-014',
      validUntil: '2027-06-30',
      dailyLimit: 250,
      active: true,
    },
    {
      id: 'ben-02',
      fullName: 'Громова Дарья Алексеевна',
      category: 'large_family',
      documentNumber: 'СПР-2026-082',
      validUntil: '2027-06-30',
      dailyLimit: 220,
      active: true,
    },
    {
      id: 'ben-03',
      fullName: 'Егоров Максим Владимирович',
      category: 'svo_family',
      documentNumber: 'СПР-2026-109',
      validUntil: '2027-08-31',
      dailyLimit: 250,
      active: true,
    },
    {
      id: 'ben-04',
      fullName: 'Зайцева Алина Дмитриевна',
      category: 'budget',
      documentNumber: 'ПР-2026-041',
      validUntil: '2027-06-30',
      dailyLimit: 200,
      active: true,
    },
    {
      id: 'ben-05',
      fullName: 'Колесников Илья Николаевич',
      category: 'large_family',
      documentNumber: 'СПР-2026-095',
      validUntil: '2027-06-30',
      dailyLimit: 220,
      active: true,
    },
    {
      id: 'ben-06',
      fullName: 'Мельникова Ксения Андреевна',
      category: 'disabled',
      documentNumber: 'МСЭ-2026-019',
      validUntil: '2027-12-31',
      dailyLimit: 250,
      active: true,
    },
    {
      id: 'ben-07',
      fullName: 'Романов Никита Олегович',
      category: 'orphan',
      documentNumber: 'УД-2026-027',
      validUntil: '2027-06-30',
      dailyLimit: 250,
      active: true,
    },
    {
      id: 'ben-08',
      fullName: 'Тихонова Вероника Павловна',
      category: 'budget',
      documentNumber: 'ПР-2025-118',
      validUntil: '2026-06-30',
      dailyLimit: 200,
      active: false,
    },
  ];
}

/** Начальный справочник продуктов склада */
function createInitialWarehouse(today: string, yesterday: string, twoDaysAgo: string) {
  return [
    {
      id: 'wh-01',
      name: 'Говядина охлажденная',
      category: 'Мясо и птица' as WarehouseCategory,
      quantity: 28.5,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 12,
      pricePerUnit: 540,
      updatedAt: today,
    },
    {
      id: 'wh-02',
      name: 'Куриное филе охлажденное',
      category: 'Мясо и птица' as WarehouseCategory,
      quantity: 22,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 10,
      pricePerUnit: 345,
      updatedAt: today,
    },
    {
      id: 'wh-03',
      name: 'Картофель продовольственный',
      category: 'Овощи' as WarehouseCategory,
      quantity: 84,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 30,
      pricePerUnit: 38,
      updatedAt: today,
    },
    {
      id: 'wh-04',
      name: 'Капуста белокочанная',
      category: 'Овощи' as WarehouseCategory,
      quantity: 32,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 15,
      pricePerUnit: 32,
      updatedAt: today,
    },
    {
      id: 'wh-05',
      name: 'Свекла столовая',
      category: 'Овощи' as WarehouseCategory,
      quantity: 6.5,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 10,
      pricePerUnit: 42,
      updatedAt: yesterday,
    },
    {
      id: 'wh-06',
      name: 'Крупа гречневая (ядрица)',
      category: 'Крупы и бакалея' as WarehouseCategory,
      quantity: 26,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 10,
      pricePerUnit: 88,
      updatedAt: today,
    },
    {
      id: 'wh-07',
      name: 'Хлопья овсяные «Геркулес»',
      category: 'Крупы и бакалея' as WarehouseCategory,
      quantity: 14,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 6,
      pricePerUnit: 74,
      updatedAt: today,
    },
    {
      id: 'wh-08',
      name: 'Мука пшеничная высший сорт',
      category: 'Крупы и бакалея' as WarehouseCategory,
      quantity: 35,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 15,
      pricePerUnit: 52,
      updatedAt: yesterday,
    },
    {
      id: 'wh-09',
      name: 'Сахар-песок белый',
      category: 'Крупы и бакалея' as WarehouseCategory,
      quantity: 19,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 8,
      pricePerUnit: 68,
      updatedAt: yesterday,
    },
    {
      id: 'wh-10',
      name: 'Молоко питьевое 3,2%',
      category: 'Молочные продукты' as WarehouseCategory,
      quantity: 11,
      unit: 'л' as WarehouseUnit,
      minThreshold: 15,
      pricePerUnit: 78,
      updatedAt: today,
    },
    {
      id: 'wh-11',
      name: 'Масло сливочное 82,5%',
      category: 'Молочные продукты' as WarehouseCategory,
      quantity: 7.4,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 4,
      pricePerUnit: 790,
      updatedAt: today,
    },
    {
      id: 'wh-12',
      name: 'Творог рассыпчатый 5%',
      category: 'Молочные продукты' as WarehouseCategory,
      quantity: 0,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 5,
      pricePerUnit: 320,
      updatedAt: yesterday,
    },
    {
      id: 'wh-13',
      name: 'Хлеб ржано-пшеничный',
      category: 'Хлеб и выпечка' as WarehouseCategory,
      quantity: 38,
      unit: 'шт' as WarehouseUnit,
      minThreshold: 15,
      pricePerUnit: 44,
      updatedAt: today,
    },
    {
      id: 'wh-14',
      name: 'Чай черный байховый листовой',
      category: 'Напитки' as WarehouseCategory,
      quantity: 9,
      unit: 'уп' as WarehouseUnit,
      minThreshold: 4,
      pricePerUnit: 165,
      updatedAt: twoDaysAgo,
    },
    {
      id: 'wh-15',
      name: 'Сухофрукты (смесь для компота)',
      category: 'Напитки' as WarehouseCategory,
      quantity: 12,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 4,
      pricePerUnit: 240,
      updatedAt: today,
    },
    {
      id: 'wh-16',
      name: 'Сметана 15%',
      category: 'Молочные продукты' as WarehouseCategory,
      quantity: 8,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 3,
      pricePerUnit: 210,
      updatedAt: today,
    },
    {
      id: 'wh-17',
      name: 'Сыр полутвердый «Российский»',
      category: 'Молочные продукты' as WarehouseCategory,
      quantity: 6,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 2,
      pricePerUnit: 620,
      updatedAt: today,
    },
    {
      id: 'wh-18',
      name: 'Лимон свежий',
      category: 'Овощи' as WarehouseCategory,
      quantity: 4,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 1.5,
      pricePerUnit: 190,
      updatedAt: today,
    },
    {
      id: 'wh-19',
      name: 'Молоко сгущенное ГОСТ',
      category: 'Молочные продукты' as WarehouseCategory,
      quantity: 5,
      unit: 'кг' as WarehouseUnit,
      minThreshold: 2,
      pricePerUnit: 260,
      updatedAt: yesterday,
    },
  ];
}

/** Генерация реалистичной истории кассовых чеков за последние 7 дней со строгим соблюдением лимитов и суточной нумерацией талонов */
function buildInitialOrders(
  dishes: Dish[],
  recipients: BenefitRecipient[],
  warehouse: ReturnType<typeof createInitialWarehouse>,
  baseDate: Date
): { orders: CanteenOrder[]; todayNextTicket: number } {
  const dishById = new Map(dishes.map((d) => [d.id, d]));
  const whById = new Map(warehouse.map((w) => [w.id, w]));
  const activeRecipients = recipients.filter((r) => r.active);

  const templates: Array<{
    dishIds: Array<{ id: string; qty: number }>;
    method: PaymentMethod;
    servingMode: ServingMode;
    time: string;
    comment?: string;
  }> = [
    {
      dishIds: [
        { id: 'dish-01', qty: 1 },
        { id: 'dish-03', qty: 1 },
        { id: 'dish-04', qty: 1 },
      ],
      method: 'cash',
      servingMode: 'dine_in',
      time: '09:42',
    },
    {
      dishIds: [
        { id: 'dish-05', qty: 1 },
        { id: 'dish-07', qty: 1 },
        { id: 'dish-09', qty: 1 },
        { id: 'dish-11', qty: 1 },
      ],
      method: 'card',
      servingMode: 'dine_in',
      time: '12:08',
    },
    {
      dishIds: [
        { id: 'dish-06', qty: 1 },
        { id: 'dish-08', qty: 1 },
        { id: 'dish-10', qty: 1 },
        { id: 'dish-11', qty: 1 },
      ],
      method: 'subsidy',
      servingMode: 'dine_in',
      time: '12:15',
    },
    {
      dishIds: [
        { id: 'dish-07', qty: 1 },
        { id: 'dish-10', qty: 1 },
        { id: 'dish-03', qty: 2 },
        { id: 'dish-04', qty: 1 },
      ],
      method: 'card',
      servingMode: 'takeaway',
      time: '12:44',
      comment: 'Без подливы',
    },
    {
      dishIds: [
        { id: 'dish-05', qty: 1 },
        { id: 'dish-08', qty: 1 },
        { id: 'dish-09', qty: 1 },
        { id: 'dish-11', qty: 1 },
      ],
      method: 'cash',
      servingMode: 'dine_in',
      time: '13:18',
    },
    {
      dishIds: [
        { id: 'dish-02', qty: 1 },
        { id: 'dish-04', qty: 1 },
      ],
      method: 'subsidy',
      servingMode: 'takeaway',
      time: '10:05',
    },
    {
      dishIds: [
        { id: 'dish-06', qty: 1 },
        { id: 'dish-07', qty: 1 },
        { id: 'dish-09', qty: 1 },
      ],
      method: 'card',
      servingMode: 'dine_in',
      time: '13:45',
    },
  ];

  const orders: CanteenOrder[] = [];
  let subsidyIdx = 0;
  let todayNextTicket = 1;

  for (let offset = -6; offset <= 0; offset++) {
    const isoDate = getIsoDateOffset(offset, baseDate);
    const compactDate = isoDate.replace(/-/g, '');
    const countForDay = offset === 0 ? 5 : 5 + ((offset + 10) % 3);
    const usedTodayByRecipient = new Map<string, number>();
    let dayTicketSeq = 1;

    for (let i = 0; i < countForDay; i++) {
      const tpl = templates[(i + offset + 14) % templates.length];
      const items: OrderLineItem[] = [];
      let totalAmount = 0;
      let totalItemsCount = 0;
      const deductedMap = new Map<string, number>();

      for (const entry of tpl.dishIds) {
        const d = dishById.get(entry.id);
        if (!d) continue;
        const lineTotal = d.price * entry.qty;
        items.push({
          dishId: d.id,
          dishCode: d.code,
          dishName: d.name,
          category: d.category,
          weightGrams: d.weightGrams,
          unitPrice: d.price,
          quantity: entry.qty,
          lineTotal,
        });
        totalAmount += lineTotal;
        totalItemsCount += entry.qty;

        if (d.recipe) {
          for (const ing of d.recipe) {
            deductedMap.set(
              ing.warehouseItemId,
              (deductedMap.get(ing.warehouseItemId) ?? 0) + ing.amountPerPortion * entry.qty
            );
          }
        }
      }

      const deductedStock = Array.from(deductedMap.entries()).map(([whId, amt]) => {
        const wh = whById.get(whId);
        return {
          warehouseItemId: whId,
          itemName: wh?.name ?? whId,
          unit: wh?.unit ?? ('кг' as WarehouseUnit),
          amount: Math.round(amt * 1000) / 1000,
        };
      });

      const ticketNumber = dayTicketSeq;
      const paddedTicket = String(ticketNumber).padStart(3, '0');

      // Подбираем льготника, у которого дневной лимит гарантированно вмещает сумму заказа
      let recipient: BenefitRecipient | undefined;
      if (tpl.method === 'subsidy' && activeRecipients.length > 0) {
        for (let attempt = 0; attempt < activeRecipients.length; attempt++) {
          const candidate = activeRecipients[(subsidyIdx + attempt) % activeRecipients.length];
          const used = usedTodayByRecipient.get(candidate.id) ?? 0;
          if (used + totalAmount <= candidate.dailyLimit) {
            recipient = candidate;
            subsidyIdx = (subsidyIdx + attempt + 1) % activeRecipients.length;
            usedTodayByRecipient.set(candidate.id, used + totalAmount);
            break;
          }
        }
      }

      const effectiveMethod: PaymentMethod =
        tpl.method === 'subsidy' && !recipient ? 'card' : tpl.method;
      const customerPayAmount = effectiveMethod === 'subsidy' ? 0 : totalAmount;
      const subsidyCoveredAmount = effectiveMethod === 'subsidy' ? totalAmount : undefined;
      const cashReceived =
        effectiveMethod === 'cash' ? Math.ceil(totalAmount / 100) * 100 : undefined;
      const cashChange =
        effectiveMethod === 'cash' && cashReceived !== undefined
          ? cashReceived - totalAmount
          : undefined;

      orders.push({
        id: `ord-${compactDate}-${paddedTicket}`,
        ticketNumber,
        receiptNumber: `Ч-${compactDate}-${paddedTicket}`,
        date: isoDate,
        time: tpl.time,
        createdAt: `${isoDate} ${tpl.time}`,
        cashierName: 'Кузнецова О. П.',
        items,
        totalItemsCount,
        subtotalAmount: totalAmount,
        discountAmount: 0,
        totalAmount,
        subsidyCoveredAmount,
        customerPayAmount,
        paymentMethod: effectiveMethod,
        servingMode: tpl.servingMode,
        benefitRecipientId: recipient?.id,
        benefitRecipientName: recipient?.fullName,
        benefitCategory: recipient?.category,
        cashReceived,
        cashChange,
        comment: tpl.comment,
        deductedStock,
        status: 'paid',
      });

      dayTicketSeq += 1;
    }

    if (offset === 0) {
      todayNextTicket = dayTicketSeq;
    }
  }

  return { orders: orders.reverse(), todayNextTicket };
}

/** Формирование полного начального состояния приложения (демо-данные столовой БТМСХ) */
export function createSeedState(baseDate: Date = new Date()): CanteenState {
  const today = getIsoDateOffset(0, baseDate);
  const yesterday = getIsoDateOffset(-1, baseDate);
  const twoDaysAgo = getIsoDateOffset(-2, baseDate);

  const dishes = createInitialDishes();
  const benefitRecipients = createInitialBenefitRecipients();
  const warehouse = createInitialWarehouse(today, yesterday, twoDaysAgo);
  const { orders, todayNextTicket } = buildInitialOrders(
    dishes,
    benefitRecipients,
    warehouse,
    baseDate
  );

  return {
    settings: {
      organizationName: 'ГАПОУ СО «Балашовский техникум механизации сельского хозяйства»',
      shortName: 'Столовая БТМСХ',
      inn: '6440004815',
      workingHoursWeekdays: 'Пн–Пт: 08:00 – 16:00',
      workingHoursSaturday: 'Сб: 08:30 – 14:00',
      weekendNote: 'Воскресенье — выходной день',
      address: 'улица Луначарского, 100, Балашов, Саратовская область, 412309',
      phone: '+7 (84545) 4-18-26',
      breakfastPrice: 85,
      complexLunchPrice: 165,
    },
    dishes,
    benefitRecipients,
    orders,
    nextTicketNumber: todayNextTicket,
    lastTicketDate: today,
    warehouse,
    warehouseOperations: [
      {
        id: 'op-01',
        date: `${today} 07:40`,
        itemId: 'wh-01',
        itemName: 'Говядина охлажденная',
        unit: 'кг',
        type: 'receipt',
        quantity: 20,
        reason: 'Поставка по накладной №412 (ООО «БалашовАгроПрод»)',
        performedBy: 'Морозова Т. И.',
        amount: 10800,
      },
      {
        id: 'op-02',
        date: `${today} 08:05`,
        itemId: 'wh-13',
        itemName: 'Хлеб ржано-пшеничный',
        unit: 'шт',
        type: 'receipt',
        quantity: 30,
        reason: 'Ежедневная доставка хлебозавода №1',
        performedBy: 'Морозова Т. И.',
        amount: 1320,
      },
      {
        id: 'op-03',
        date: `${yesterday} 14:25`,
        itemId: 'wh-10',
        itemName: 'Молоко питьевое 3,2%',
        unit: 'л',
        type: 'writeoff',
        quantity: 8.5,
        reason: 'Списание по техкартам проданных блюд за смену',
        performedBy: 'Кузнецова О. П.',
        amount: 663,
      },
      {
        id: 'op-04',
        date: `${yesterday} 15:10`,
        itemId: 'wh-12',
        itemName: 'Творог рассыпчатый 5%',
        unit: 'кг',
        type: 'writeoff',
        quantity: 5,
        reason: 'Выпечка творожных запеканок и ватрушек (полный расход партии)',
        performedBy: 'Морозова Т. И.',
        amount: 1600,
      },
    ],
    announcements: [
      {
        id: 'ann-01',
        title: 'Быстрая выдача по отрывным талонам на линии раздачи',
        content:
          'Для ускорения обслуживания на больших переменах в столовой внедрена система кассовых чеков с отрывным талоном: оплатите выбранные блюда на кассе и передайте талон с номером заказа на раздачу.',
        date: today,
        important: true,
        published: true,
      },
      {
        id: 'ann-02',
        title: 'Осенне-зимнее меню и витаминный компот из сухофруктов',
        content:
          'На линии раздачи ежедневно доступны наваристый борщ, домашние мясные котлеты, запеченное куриное филе и свежая сдобная выпечка собственной пекарни БТМСХ.',
        date: twoDaysAgo,
        important: false,
        published: true,
      },
    ],
    feedbacks: [
      {
        id: 'fb-01',
        authorName: 'Абрамов Дмитрий',
        visitorRole: 'Студент',
        topic: 'Благодарность за выпечку и быструю кассу',
        message:
          'Очень вкусные свежие ватрушки с творогом, а с талонами на раздаче очередь стала проходить в два раза быстрее!',
        createdAt: `${today} 10:15`,
        status: 'new',
      },
      {
        id: 'fb-02',
        authorName: 'Борисова Екатерина',
        visitorRole: 'Студент',
        topic: 'Предложение по меню обедов',
        message:
          'Борщ и гречка с котлетой отличные, но было бы здорово добавить в обеденное меню салат из свежих огурцов и помидоров.',
        createdAt: `${yesterday} 13:45`,
        status: 'new',
      },
      {
        id: 'fb-03',
        authorName: 'Сергеев Виктор Павлович',
        visitorRole: 'Преподаватель',
        topic: 'Качество горячих блюд',
        message:
          'Спасибо коллективу столовой за стабильно вкусные обеды и аккуратную подачу. Удобно, что на кассе работает оплата банковской картой.',
        createdAt: `${twoDaysAgo} 14:30`,
        status: 'read',
      },
    ],
    systemLogs: [
      {
        id: 'log-01',
        timestamp: `${today} 08:00`,
        module: 'CMS и настройки',
        actor: 'Смирнова Е. В.',
        action: 'Открытие смены и публикация меню',
        details: 'На кассе и портале доступно 11 блюд; 1 позиция находится в черновиках.',
        level: 'info',
      },
      {
        id: 'log-02',
        timestamp: `${today} 08:05`,
        module: 'Склад продуктов',
        actor: 'Морозова Т. И.',
        action: 'Оформлен приход продуктов',
        details: 'Оприходовано: Говядина охлажденная (+20 кг), Хлеб ржано-пшеничный (+30 шт).',
        level: 'success',
      },
      {
        id: 'log-03',
        timestamp: `${today} 08:12`,
        module: 'Склад продуктов',
        actor: 'Система контроля остатков',
        action: 'Обнаружены критические остатки',
        details: 'Ниже минимального порога 3 позиции: Творог 5% (0 кг), Свекла столовая (6.5 кг), Молоко 3,2% (11 л).',
        level: 'warning',
      },
      {
        id: 'log-04',
        timestamp: `${today} 12:15`,
        module: 'Касса и чеки',
        actor: 'Кузнецова О. П.',
        action: 'Пробита серия чеков с талонами',
        details: 'Выдано 5 талонов на раздачу за текущую смену (наличные, карта, льгота).',
        level: 'success',
      },
    ],
  };
}
