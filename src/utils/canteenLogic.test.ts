import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedState, DEMO_USERS, getIsoDateOffset } from '../data/seedData';
import {
  applyWarehouseOperation,
  buildBenefitUsageReport,
  buildDishSalesReport,
  buildPaymentPieData,
  buildPeriodSalesChartData,
  buildSalesPeriodSummary,
  buildSevenDaySalesChartData,
  calculateCartTotals,
  calculateComplexLunchDiscount,
  calculateOrderRecipeDeductions,
  checkBenefitDailyLimit,
  COMPLEX_LUNCH_DISH_IDS,
  escapeCsvCell,
  evaluateOrderStockDeductions,
  filterPublishedDishes,
  formatIngredientAmount,
  formatTicketNumber,
  generateSalesReportCsv,
  getDishesAffectedByWarehouseItem,
  getDishStockAvailability,
  getPeriodDaysCount,
  getStockStatus,
  isValidDishImageUrl,
  MAX_ANALYTICS_CHART_DAYS,
  selectComplexLunchPresetDishes,
  signAuthSession,
  splitOrderFinancials,
  validateBenefitRecipientForm,
  validateDateRange,
  validateDishForm,
  validateFeedbackForm,
  validateNewWarehouseItemForm,
  validateSettingsForm,
  validateWarehouseForm,
  verifyAuthSession,
} from './canteenLogic';

test('seed data invariants: 12 dishes, 19 warehouse items (3 below threshold), daily tickets from 1, no over-limit recipients', () => {
  const refDate = new Date('2026-11-23T12:00:00');
  const todayIso = getIsoDateOffset(0, refDate);
  const seed = createSeedState(refDate);

  assert.equal(seed.dishes.length, 12);
  assert.ok(seed.dishes.every((d) => d.code.length >= 3 && (d.recipe?.length ?? 0) > 0));
  assert.ok(
    seed.dishes.every(
      (d) => typeof d.imageUrl === 'string' && d.imageUrl.length > 0 && isValidDishImageUrl(d.imageUrl)
    ),
    'Every seed dish must have a valid imageUrl'
  );
  assert.ok(seed.orders.length >= 30);
  assert.equal(seed.warehouse.length, 19);

  const belowThreshold = seed.warehouse.filter(
    (item) => getStockStatus(item.quantity, item.minThreshold) !== 'ok'
  );
  assert.equal(belowThreshold.length, 3);
  assert.equal(seed.announcements.length, 2);
  assert.equal(seed.feedbacks.length, 3);

  // Дневная нумерация талонов начинается с 001 каждый день
  assert.equal(seed.lastTicketDate, todayIso);
  assert.equal(seed.nextTicketNumber, 6);

  // Ни один льготник в стартовых данных не превышает свой дневной лимит
  for (const recipient of seed.benefitRecipients) {
    const check = checkBenefitDailyLimit(recipient, seed.orders, todayIso, 0);
    assert.ok(
      check.usedToday <= recipient.dailyLimit,
      `${recipient.fullName} exceeded daily limit in seed (${check.usedToday} > ${recipient.dailyLimit})`
    );
  }
});

test('signAuthSession & verifyAuthSession detect localStorage role tampering and accept valid sessions', () => {
  const cashierRaw = DEMO_USERS.find((u) => u.role === 'cashier')!;
  const sessionUser = {
    id: cashierRaw.id,
    login: cashierRaw.login,
    fullName: cashierRaw.fullName,
    position: cashierRaw.position,
    role: cashierRaw.role,
  };
  const sig = signAuthSession(sessionUser);

  const verified = verifyAuthSession({ user: sessionUser, sig });
  assert.deepEqual(verified, sessionUser);

  // Подмена роли с cashier на admin в localStorage отклоняется
  const tamperedRole = verifyAuthSession({
    user: { ...sessionUser, role: 'admin' },
    sig,
  });
  assert.equal(tamperedRole, null);

  // Подделка подписи или пустой объект отклоняется
  assert.equal(verifyAuthSession({ user: sessionUser, sig: '0000000000000000' }), null);
  assert.equal(verifyAuthSession(null), null);
});

test('calculateComplexLunchDiscount computes automatic discount for complete 4-dish sets', () => {
  const seed = createSeedState(new Date('2026-11-23T12:00:00'));
  const complexItems = COMPLEX_LUNCH_DISH_IDS.map((id) => {
    const d = seed.dishes.find((dish) => dish.id === id)!;
    return {
      dishId: d.id,
      dishCode: d.code,
      dishName: d.name,
      category: d.category,
      weightGrams: d.weightGrams,
      unitPrice: d.price,
      quantity: 1,
      lineTotal: d.price,
    };
  });

  // Розница: 65 + 88 + 32 + 28 = 213 ₽, комплексный обед = 165 ₽ -> скидка 48 ₽
  const oneSet = calculateComplexLunchDiscount(complexItems, 165);
  assert.equal(oneSet.completeSets, 1);
  assert.equal(oneSet.discountAmount, 48);

  // 2 полных комплекта -> скидка 96 ₽
  const twoSets = calculateComplexLunchDiscount(
    complexItems.map((i) => ({ ...i, quantity: 2, lineTotal: i.unitPrice * 2 })),
    165
  );
  assert.equal(twoSets.completeSets, 2);
  assert.equal(twoSets.discountAmount, 96);

  // Без одного блюда скидка не применяется
  const partial = calculateComplexLunchDiscount(complexItems.slice(0, 3), 165);
  assert.equal(partial.completeSets, 0);
  assert.equal(partial.discountAmount, 0);
});

test('calculateCartTotals enforces cash input, complex discount, and combined subsidy + co-pay math', () => {
  const items = [
    {
      dishId: 'dish-05',
      dishCode: '201',
      dishName: 'Борщ',
      category: 'first' as const,
      weightGrams: 300,
      unitPrice: 65,
      quantity: 1,
      lineTotal: 65,
    },
    {
      dishId: 'dish-07',
      dishCode: '203',
      dishName: 'Котлета',
      category: 'second' as const,
      weightGrams: 120,
      unitPrice: 88,
      quantity: 2,
      lineTotal: 176,
    },
  ];

  // Наличные не введены -> needsCashInput = true, cashChange = null
  const cashEmpty = calculateCartTotals(items, 'cash', undefined);
  assert.equal(cashEmpty.needsCashInput, true);
  assert.equal(cashEmpty.cashChange, null);
  assert.equal(cashEmpty.cashShortage, 241);

  // Наличные: внесено 500 ₽ -> сдача 259 ₽
  const cashOk = calculateCartTotals(items, 'cash', 500);
  assert.equal(cashOk.totalItemsCount, 3);
  assert.equal(cashOk.totalAmount, 241);
  assert.equal(cashOk.customerPayAmount, 241);
  assert.equal(cashOk.cashChange, 259);
  assert.equal(cashOk.cashShortage, 0);
  assert.equal(cashOk.needsCashInput, false);

  // Наличные: внесено 200 ₽ -> не хватает 41 ₽
  const cashShort = calculateCartTotals(items, 'cash', 200);
  assert.equal(cashShort.cashChange, null);
  assert.equal(cashShort.cashShortage, 41);
  assert.equal(cashShort.needsCashInput, false);

  // Полный льготный талон: к оплате посетителем 0 ₽, бюджет 241 ₽
  const subsidy = calculateCartTotals(items, 'subsidy');
  assert.equal(subsidy.totalAmount, 241);
  assert.equal(subsidy.subsidyCoveredAmount, 241);
  assert.equal(subsidy.customerPayAmount, 0);
  assert.equal(subsidy.cashChange, null);
  assert.equal(subsidy.needsCashInput, false);

  // Комбинированная оплата: скидка 76 ₽ (итого 165 ₽), льгота покрывает 100 ₽, доплата наличными 65 ₽ (внесено 100 ₽ -> сдача 35 ₽)
  const combinedCash = calculateCartTotals(items, 'subsidy', 100, {
    discountAmount: 76,
    subsidyCoverLimit: 100,
    coPayMethod: 'cash',
  });
  assert.equal(combinedCash.totalAmount, 165);
  assert.equal(combinedCash.subsidyCoveredAmount, 100);
  assert.equal(combinedCash.customerPayAmount, 65);
  assert.equal(combinedCash.cashChange, 35);
  assert.equal(combinedCash.needsCashInput, false);

  // Комбинированная оплата наличными без ввода суммы -> needsCashInput = true
  const combinedCashEmpty = calculateCartTotals(items, 'subsidy', undefined, {
    discountAmount: 76,
    subsidyCoverLimit: 100,
    coPayMethod: 'cash',
  });
  assert.equal(combinedCashEmpty.needsCashInput, true);

  // Комбинированная оплата картой -> наличные не требуются
  const combinedCard = calculateCartTotals(items, 'subsidy', undefined, {
    discountAmount: 76,
    subsidyCoverLimit: 100,
    coPayMethod: 'card',
  });
  assert.equal(combinedCard.needsCashInput, false);
  assert.equal(combinedCard.customerPayAmount, 65);
});

test('calculateOrderRecipeDeductions aggregates warehouse ingredients from dish recipes', () => {
  const seed = createSeedState(new Date('2026-11-23T12:00:00'));
  const deductions = calculateOrderRecipeDeductions(
    [
      {
        dishId: 'dish-05', // Борщ: beef 0.06
        dishCode: '201',
        dishName: 'Борщ',
        category: 'first',
        weightGrams: 300,
        unitPrice: 65,
        quantity: 2,
        lineTotal: 130,
      },
      {
        dishId: 'dish-07', // Котлета: beef 0.11
        dishCode: '203',
        dishName: 'Котлета',
        category: 'second',
        weightGrams: 120,
        unitPrice: 88,
        quantity: 1,
        lineTotal: 88,
      },
    ],
    seed.dishes
  );

  const beef = deductions.find((d) => d.warehouseItemId === 'wh-01');
  assert.equal(beef?.amount, 0.23);
  assert.equal(formatTicketNumber(7), '007');
});

test('applyWarehouseOperation prevents negative stock and getDishesAffectedByWarehouseItem flags stop-list dishes', () => {
  const seed = createSeedState(new Date('2026-11-23T12:00:00'));
  const failRes = applyWarehouseOperation(seed.warehouse, 'wh-12', 'writeoff', 2, '2026-11-23');
  assert.equal(failRes.ok, false);
  assert.ok(failRes.error);

  const okReceipt = applyWarehouseOperation(seed.warehouse, 'wh-12', 'receipt', 7.5, '2026-11-23');
  assert.equal(okReceipt.ok, true);
  assert.equal(okReceipt.updatedItem?.quantity, 7.5);
  assert.equal(getStockStatus(okReceipt.updatedItem!.quantity, okReceipt.updatedItem!.minThreshold), 'ok');

  // Списание говядины до 0.05 кг должно остановить и Борщ (0.06 кг), и Котлету (0.11 кг)
  const impact = getDishesAffectedByWarehouseItem('wh-01', seed.dishes, 0.05);
  assert.ok(impact.usedInDishes.length >= 2);
  assert.ok(impact.willStopListDishes.some((d) => d.id === 'dish-05'));
  assert.ok(impact.willStopListDishes.some((d) => d.id === 'dish-07'));
});

test('validateFeedbackForm, validateWarehouseForm, validateDishForm, and validateSettingsForm enforce strict rules', () => {
  const fbInvalid = validateFeedbackForm({
    authorName: 'А',
    visitorRole: '',
    topic: 'Ок',
    message: 'Коротко',
  });
  assert.ok(fbInvalid.authorName);
  assert.ok(fbInvalid.visitorRole);
  assert.ok(fbInvalid.topic);
  assert.ok(fbInvalid.message);

  // Цифровое имя «12345» отклоняется
  const fbNumericName = validateFeedbackForm({
    authorName: '12345',
    visitorRole: 'Студент',
    topic: '12345',
    message: 'Добавьте, пожалуйста, компот из свежих ягод на обед.',
  });
  assert.ok(fbNumericName.authorName);
  assert.ok(fbNumericName.topic);

  const fbValid = validateFeedbackForm({
    authorName: 'Иванов Кирилл',
    visitorRole: 'Студент',
    topic: 'Предложение по меню',
    message: 'Добавьте, пожалуйста, компот из свежих ягод на обед.',
  });
  assert.deepEqual(fbValid, {});

  const seed = createSeedState(new Date('2026-11-23T12:00:00'));
  const milk = seed.warehouse.find((w) => w.id === 'wh-10');
  const whErr = validateWarehouseForm(
    { itemId: 'wh-10', type: 'writeoff', quantityStr: '999', reason: 'ок' },
    milk
  );
  assert.ok(whErr.quantityStr);
  assert.ok(whErr.reason);

  // Дубликат кассового кода #201 отклоняется
  const dishDupCode = validateDishForm(
    {
      code: '201',
      name: 'Солянка сборная',
      mealType: 'lunch',
      category: 'first',
      priceStr: '95',
      weightStr: '300',
      caloriesStr: '240',
      description: 'Наваристая мясная солянка.',
    },
    seed.dishes
  );
  assert.ok(dishDupCode.code);

  // Редактирование того же самого блюда с кодом #201 разрешено
  const dishSameEdit = validateDishForm(
    {
      code: '201',
      name: 'Борщ с говядиной и сметаной',
      mealType: 'lunch',
      category: 'first',
      priceStr: '65',
      weightStr: '300',
      caloriesStr: '215',
      description: 'Классический борщ со сметаной.',
    },
    seed.dishes,
    'dish-05'
  );
  assert.deepEqual(dishSameEdit, {});

  // Проверка настроек CMS: некорректный ИНН и нулевая цена отклоняются
  const badSettings = validateSettingsForm({
    ...seed.settings,
    inn: '12345',
    complexLunchPrice: 0,
    breakfastPrice: -10,
  });
  assert.ok(badSettings.inn);
  assert.ok(badSettings.complexLunchPrice);
  assert.ok(badSettings.breakfastPrice);
  assert.deepEqual(validateSettingsForm(seed.settings), {});
});

test('filterPublishedDishes hides unpublished drafts', () => {
  const seed = createSeedState(new Date('2026-11-23T12:00:00'));
  assert.equal(filterPublishedDishes(seed.dishes, 'lunch', 'bakery').length, 0);
  assert.equal(filterPublishedDishes(seed.dishes, 'lunch', 'first').length, 2);
});

test('analytics date validation, dynamic period chart, split financials, CSV formula sanitization & benefit rows', () => {
  const refDate = new Date('2026-11-23T12:00:00');
  const seed = createSeedState(refDate);
  const start = getIsoDateOffset(-6, refDate);
  const end = getIsoDateOffset(0, refDate);

  assert.equal(validateDateRange(end, start).ok, false);
  assert.equal(validateDateRange(start, end).ok, true);
  assert.equal(buildPeriodSalesChartData(seed.orders, end, start).length, 0);

  // Динамический график на 3 дня возвращает ровно 3 точки
  const threeDays = buildPeriodSalesChartData(seed.orders, getIsoDateOffset(-2, refDate), end);
  assert.equal(threeDays.length, 3);

  // Комбинированный чек (льгота 100 ₽ + доплата картой 65 ₽) корректно делится в сводке
  const combinedOrder = {
    id: 'ord-combo',
    ticketNumber: 99,
    receiptNumber: 'Ч-20261123-099',
    date: end,
    time: '13:15',
    createdAt: `${end} 13:15`,
    cashierName: 'Кузнецова О. П.',
    items: [],
    totalItemsCount: 2,
    totalAmount: 165,
    subsidyCoveredAmount: 100,
    customerPayAmount: 65,
    coPayMethod: 'card' as const,
    paymentMethod: 'subsidy' as const,
    servingMode: 'dine_in' as const,
    benefitRecipientId: 'ben-01',
    status: 'paid' as const,
  };
  assert.deepEqual(splitOrderFinancials(combinedOrder), { cash: 0, card: 65, subsidy: 100 });

  const ordersWithCombo = [...seed.orders, combinedOrder];
  const summary = buildSalesPeriodSummary(ordersWithCombo, start, end);
  assert.ok(summary.paidOrdersCount >= 31);
  assert.equal(summary.actualRegisterRevenue, summary.cashRevenue + summary.cardRevenue);
  assert.equal(summary.cashRevenue + summary.cardRevenue + summary.subsidyValue, summary.totalRevenue);
  assert.equal(summary.dineInOrdersCount + summary.takeawayOrdersCount, summary.paidOrdersCount);

  const chart = buildSevenDaySalesChartData(seed.orders, refDate);
  assert.equal(chart.length, 7);
  assert.ok(chart.every((p) => p.ordersCount > 0));

  const pie = buildPaymentPieData(seed.orders, start, end);
  assert.equal(pie.length, 3);

  // Защита от CSV Formula Injection
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+cmd'), "'+cmd");
  assert.equal(escapeCsvCell('-100'), "'-100");
  assert.equal(escapeCsvCell('@evil'), "'@evil");
  assert.equal(escapeCsvCell(165), '165');

  const rows = buildDishSalesReport(seed.orders, start, end);
  const benefitRows = buildBenefitUsageReport(seed.orders, seed.benefitRecipients, start, end);
  assert.ok(benefitRows.length > 0);
  const csv = generateSalesReportCsv(rows, summary, start, end, benefitRows);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.ok(csv.includes('ИТОГО'));
  assert.ok(csv.includes('Борщ'));
  assert.ok(csv.includes('РЕЕСТР ВЫДАЧ ПО ЛЬГОТНЫМ ТАЛОНАМ (ФИО)'));
});

test('validateBenefitRecipientForm and validateNewWarehouseItemForm block duplicates, expired docs, and limit lowering', () => {
  const refDate = new Date('2026-11-23T12:00:00');
  const todayIso = getIsoDateOffset(0, refDate);
  const seed = createSeedState(refDate);
  assert.ok(seed.benefitRecipients.length >= 8);

  const badBen = validateBenefitRecipientForm({
    fullName: 'Иван',
    documentNumber: '1',
    validUntil: '',
    dailyLimitStr: '10',
  });
  assert.ok(badBen.fullName);
  assert.ok(badBen.documentNumber);
  assert.ok(badBen.validUntil);
  assert.ok(badBen.dailyLimitStr);

  // Дубликат ФИО и № справки существующего льготника отклоняется
  const existing = seed.benefitRecipients[0];
  const dupBen = validateBenefitRecipientForm(
    {
      fullName: existing.fullName,
      documentNumber: existing.documentNumber,
      validUntil: '2026-01-01', // уже истекшая справка для новой активной записи
      dailyLimitStr: '200',
    },
    { existingRecipients: seed.benefitRecipients, todayIso, active: true }
  );
  assert.ok(dupBen.fullName);
  assert.ok(dupBen.documentNumber);
  assert.ok(dupBen.validUntil);

  // Понижение лимита ниже уже потраченного сегодня отклоняется
  const lowerLimitErr = validateBenefitRecipientForm(
    {
      fullName: existing.fullName,
      documentNumber: existing.documentNumber,
      validUntil: existing.validUntil,
      dailyLimitStr: '100',
    },
    {
      existingRecipients: seed.benefitRecipients,
      editingId: existing.id,
      todayIso,
      usedToday: 150,
    }
  );
  assert.ok(lowerLimitErr.dailyLimitStr);

  const okBen = validateBenefitRecipientForm(
    {
      fullName: 'Петров Иван Сергеевич',
      documentNumber: 'СПР-2026-501',
      validUntil: '2027-06-30',
      dailyLimitStr: '250',
    },
    { existingRecipients: seed.benefitRecipients, todayIso, active: true }
  );
  assert.deepEqual(okBen, {});

  // Дубликат существующего товара на складе отклоняется
  const dupWh = validateNewWarehouseItemForm(
    {
      name: 'Говядина охлажденная',
      quantityStr: '5',
      minThresholdStr: '2',
      pricePerUnitStr: '540',
    },
    seed.warehouse
  );
  assert.ok(dupWh.name);

  // Новый уникальный продукт склада проходит валидацию
  const okWh = validateNewWarehouseItemForm(
    {
      name: 'Масло подсолнечное рафинированное',
      quantityStr: '12',
      minThresholdStr: '4',
      pricePerUnitStr: '135',
    },
    seed.warehouse
  );
  assert.deepEqual(okWh, {});
});

test('checkBenefitDailyLimit tracks subsidyCoveredAmount (ignoring customer co-pay), voided orders, and expiry', () => {
  const refDate = new Date('2026-11-23T12:00:00');
  const todayIso = getIsoDateOffset(0, refDate);
  const recipient = {
    id: 'ben-test',
    fullName: 'Тестов Иван Петрович',
    category: 'budget' as const,
    documentNumber: 'ПР-2026-999',
    validUntil: '2027-06-30',
    dailyLimit: 200,
    active: true,
  };

  // Заказ 150 ₽ при лимите 200 ₽ — проходит, остаток 50 ₽
  const firstCheck = checkBenefitDailyLimit(recipient, [], todayIso, 150);
  assert.equal(firstCheck.isOverLimit, false);
  assert.equal(firstCheck.remainingBefore, 200);
  assert.equal(firstCheck.remainingAfter, 50);
  assert.equal(firstCheck.exceededBy, 0);

  // Заказ 220 ₽ при лимите 200 ₽ — блокируется с превышением 20 ₽
  const overCheck = checkBenefitDailyLimit(recipient, [], todayIso, 220);
  assert.equal(overCheck.isOverLimit, true);
  assert.equal(overCheck.exceededBy, 20);

  // Комбинированный чек (итого 190 ₽, из бюджета 150 ₽, доплата 40 ₽) списывает из лимита только 150 ₽
  const orders = [
    {
      id: 'ord-1',
      ticketNumber: 1,
      receiptNumber: 'Ч-20261123-001',
      date: todayIso,
      time: '12:00',
      createdAt: `${todayIso} 12:00`,
      cashierName: 'Кузнецова О. П.',
      items: [],
      totalItemsCount: 2,
      totalAmount: 190,
      subsidyCoveredAmount: 150,
      customerPayAmount: 40,
      coPayMethod: 'cash' as const,
      paymentMethod: 'subsidy' as const,
      servingMode: 'dine_in' as const,
      benefitRecipientId: 'ben-test',
      status: 'paid' as const,
    },
    // Аннулированный чек не съедает лимит
    {
      id: 'ord-2',
      ticketNumber: 2,
      receiptNumber: 'Ч-20261123-002',
      date: todayIso,
      time: '12:05',
      createdAt: `${todayIso} 12:05`,
      cashierName: 'Кузнецова О. П.',
      items: [],
      totalItemsCount: 1,
      totalAmount: 100,
      subsidyCoveredAmount: 100,
      customerPayAmount: 0,
      paymentMethod: 'subsidy' as const,
      servingMode: 'dine_in' as const,
      benefitRecipientId: 'ben-test',
      status: 'voided' as const,
    },
  ];

  const secondCheck = checkBenefitDailyLimit(recipient, orders, todayIso, 80);
  assert.equal(secondCheck.usedToday, 150);
  assert.equal(secondCheck.remainingBefore, 50);
  assert.equal(secondCheck.isOverLimit, true);
  assert.equal(secondCheck.exceededBy, 30);

  // Просроченная справка помечается isExpired
  const expiredRecipient = { ...recipient, validUntil: '2026-06-30' };
  const expiredCheck = checkBenefitDailyLimit(expiredRecipient, [], todayIso, 50);
  assert.equal(expiredCheck.isExpired, true);
});

test('evaluateOrderStockDeductions, getDishStockAvailability, and formatIngredientAmount enforce warehouse inventory', () => {
  const seed = createSeedState(new Date('2026-11-23T12:00:00'));

  assert.equal(formatIngredientAmount(0.06, 'кг'), '60 г');
  assert.equal(formatIngredientAmount(0.18, 'л'), '180 мл');
  assert.equal(formatIngredientAmount(1.5, 'кг'), '1.5 кг');

  // Запеканка творожная (dish-02) требует Творог 5% (wh-12), которого 0 кг на складе
  const casserole = seed.dishes.find((d) => d.id === 'dish-02')!;
  const casseroleStock = getDishStockAvailability(casserole, seed.warehouse);
  assert.equal(casseroleStock.canAddOne, false);
  assert.equal(casseroleStock.maxAdditionalPortions, 0);
  assert.equal(casseroleStock.missingIngredients[0]?.warehouseItemId, 'wh-12');

  const shortageEval = evaluateOrderStockDeductions(
    [
      {
        dishId: 'dish-02',
        dishCode: '102',
        dishName: casserole.name,
        category: casserole.category,
        weightGrams: casserole.weightGrams,
        unitPrice: casserole.price,
        quantity: 1,
        lineTotal: casserole.price,
      },
    ],
    seed.dishes,
    seed.warehouse
  );
  assert.equal(shortageEval.ok, false);
  assert.equal(shortageEval.shortages.length, 1);
  assert.equal(shortageEval.shortages[0].warehouseItemId, 'wh-12');

  // Борщ + Котлета — продуктов достаточно, говядина уменьшается с 28.5 до 28.33 кг
  const okEval = evaluateOrderStockDeductions(
    [
      {
        dishId: 'dish-05',
        dishCode: '201',
        dishName: 'Борщ',
        category: 'first',
        weightGrams: 300,
        unitPrice: 65,
        quantity: 1,
        lineTotal: 65,
      },
      {
        dishId: 'dish-07',
        dishCode: '203',
        dishName: 'Котлета',
        category: 'second',
        weightGrams: 120,
        unitPrice: 88,
        quantity: 1,
        lineTotal: 88,
      },
    ],
    seed.dishes,
    seed.warehouse
  );
  assert.equal(okEval.ok, true);
  const beefRow = okEval.rows.find((r) => r.warehouseItemId === 'wh-01');
  assert.equal(beefRow?.required, 0.17);
  assert.equal(beefRow?.remainingAfter, 28.33);
});

test('category-based complex lunch discount & dynamic preset fallback work even when canonical dishes are hidden', () => {
  const seed = createSeedState(new Date('2026-11-23T12:00:00'));

  // Альтернативный комплект по категориям: Суп-лапша (60) + Филе куриное (95) + Пюре (35) + Компот (28) = 218 ₽
  const altIds = ['dish-06', 'dish-08', 'dish-10', 'dish-11'];
  const altItems = altIds.map((id) => {
    const d = seed.dishes.find((dish) => dish.id === id)!;
    return {
      dishId: d.id,
      dishCode: d.code,
      dishName: d.name,
      category: d.category,
      weightGrams: d.weightGrams,
      unitPrice: d.price,
      quantity: 1,
      lineTotal: d.price,
    };
  });
  const altDiscount = calculateComplexLunchDiscount(altItems, 165);
  const altRetailSum = altItems.reduce((s, i) => s + i.lineTotal, 0);
  assert.equal(altDiscount.completeSets, 1);
  assert.equal(altDiscount.discountAmount, Math.max(0, altRetailSum - 165));
  assert.equal(altDiscount.discountAmount, 52);

  // Скрываем канонический Борщ (dish-05) -> пресет автоматически выбирает альтернативное первое блюдо (dish-06)
  const dishesWithoutBorscht = seed.dishes.map((d) =>
    d.id === 'dish-05' ? { ...d, published: false } : d
  );
  const preset = selectComplexLunchPresetDishes(dishesWithoutBorscht, seed.warehouse);
  assert.equal(preset.ok, true);
  if (preset.ok) {
    assert.equal(preset.dishes.length, 4);
    assert.equal(preset.dishes[0].id, 'dish-06');
  }

  // Скрываем все первые блюда обеда -> возвращается missingCategories: ['first']
  const dishesWithoutAnyFirst = seed.dishes.map((d) =>
    d.mealType === 'lunch' && d.category === 'first' ? { ...d, published: false } : d
  );
  const brokenPreset = selectComplexLunchPresetDishes(dishesWithoutAnyFirst, seed.warehouse);
  assert.equal(brokenPreset.ok, false);
  if (!brokenPreset.ok) {
    assert.deepEqual(brokenPreset.missingCategories, ['first']);
  }
});

test('isValidDishImageUrl and validateDishForm block dangerous URI schemes and accept local/http URLs', () => {
  const seed = createSeedState(new Date('2026-11-23T12:00:00'));

  assert.equal(isValidDishImageUrl(''), true);
  assert.equal(isValidDishImageUrl('/src/assets/images/dish_borscht_1795423960458.jpg'), true);
  assert.equal(isValidDishImageUrl('https://example.com/borscht.jpg'), true);
  assert.equal(isValidDishImageUrl('http://localhost:3000/img.png'), true);

  assert.equal(isValidDishImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidDishImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidDishImageUrl('//evil.example/img.png'), false);
  assert.equal(isValidDishImageUrl('https://example.com/a b.jpg'), false);
  assert.equal(isValidDishImageUrl('not-a-url'), false);

  const errRes = validateDishForm(
    {
      code: '999',
      name: 'Тестовое блюдо',
      mealType: 'lunch',
      category: 'second',
      priceStr: '100',
      weightStr: '200',
      caloriesStr: '300',
      description: 'Подробное описание тестового блюда.',
      imageUrl: 'javascript:alert(1)',
    },
    seed.dishes
  );
  assert.ok(errRes.imageUrl);
});

test('Z-report summary & CSV reconcile gross dish revenue minus complex lunch discounts with net total, and 90-day chart caps at 60 days', () => {
  const refDate = new Date('2026-11-23T12:00:00');
  const todayIso = getIsoDateOffset(0, refDate);
  const seed = createSeedState(refDate);

  // Чек с комплексным обедом: сумма по строкам 213 ₽, скидка 48 ₽, к оплате 165 ₽
  const discountedOrder = {
    id: 'ord-disc-1',
    ticketNumber: 88,
    receiptNumber: 'Ч-20261123-088',
    date: todayIso,
    time: '13:10',
    createdAt: `${todayIso} 13:10`,
    cashierName: 'Кузнецова О. П.',
    items: [
      {
        dishId: 'dish-05',
        dishCode: '201',
        dishName: 'Борщ с говядиной и сметаной',
        category: 'first' as const,
        weightGrams: 300,
        unitPrice: 65,
        quantity: 1,
        lineTotal: 65,
      },
      {
        dishId: 'dish-07',
        dishCode: '203',
        dishName: 'Котлета домашняя с подливой',
        category: 'second' as const,
        weightGrams: 120,
        unitPrice: 88,
        quantity: 1,
        lineTotal: 88,
      },
      {
        dishId: 'dish-09',
        dishCode: '205',
        dishName: 'Гречка рассыпчатая',
        category: 'side' as const,
        weightGrams: 180,
        unitPrice: 32,
        quantity: 1,
        lineTotal: 32,
      },
      {
        dishId: 'dish-11',
        dishCode: '207',
        dishName: 'Компот из сухофруктов',
        category: 'drink' as const,
        weightGrams: 200,
        unitPrice: 28,
        quantity: 1,
        lineTotal: 28,
      },
    ],
    totalItemsCount: 4,
    subtotalAmount: 213,
    discountAmount: 48,
    totalAmount: 165,
    customerPayAmount: 165,
    paymentMethod: 'card' as const,
    servingMode: 'dine_in' as const,
    status: 'paid' as const,
  };

  const summary = buildSalesPeriodSummary([discountedOrder], todayIso, todayIso);
  assert.equal(summary.grossDishRevenue, 213);
  assert.equal(summary.totalDiscountAmount, 48);
  assert.equal(summary.totalRevenue, 165);
  assert.equal(summary.grossDishRevenue - summary.totalDiscountAmount, summary.totalRevenue);

  const dishRows = buildDishSalesReport([discountedOrder], todayIso, todayIso);
  const dishRowsSum = dishRows.reduce((s, r) => s + r.revenue, 0);
  assert.equal(dishRowsSum, summary.grossDishRevenue);

  const csv = generateSalesReportCsv(dishRows, summary, todayIso, todayIso);
  assert.ok(csv.includes('ИТОГО ПО БЛЮДАМ (ДО СКИДОК)'));
  assert.ok(csv.includes('СКИДКИ ПО КОМПЛЕКСНЫМ ОБЕДАМ'));
  assert.ok(csv.includes('ИТОГО ЧИСТЫЙ ОБОРОТ'));

  // 90-дневный период: getPeriodDaysCount === 90, график ограничивается MAX_ANALYTICS_CHART_DAYS (60)
  const start90 = getIsoDateOffset(-89, refDate);
  assert.equal(getPeriodDaysCount(start90, todayIso), 90);
  const chart90 = buildPeriodSalesChartData(seed.orders, start90, todayIso);
  assert.equal(chart90.length, MAX_ANALYTICS_CHART_DAYS);
});
