import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, Download, Lock, Printer } from 'lucide-react';
import { DISH_CATEGORY_LABELS, getIsoDateOffset } from '../../data/seedData';
import { useCanteen } from '../../store/CanteenContext';
import {
  buildBenefitUsageReport,
  buildDishSalesReport,
  buildPaymentPieData,
  buildPeriodSalesChartData,
  buildSalesPeriodSummary,
  formatRub,
  generateSalesReportCsv,
  getPeriodDaysCount,
  MAX_ANALYTICS_CHART_DAYS,
  validateDateRange,
} from '../../utils/canteenLogic';

const PIE_COLORS = ['#15803d', '#0f766e', '#d97706'];

/**
 * Отдельный модуль «Аналитика» (ДОСТУПЕН ТОЛЬКО АДМИНИСТРАТОРУ).
 * Включает: разделение фактической кассовой выручки и бюджетных льгот,
 * динамический график строго по выбранному периоду, валидацию диапазона дат,
 * ТОП-6 популярных блюд, печатный отчет по льготникам (ФИО), защищенный CSV (UTF-8 BOM)
 * и логирование экспорта/печати в журнал событий.
 */
export const AnalyticsModule: React.FC = () => {
  const { state, currentUser, logAnalyticsAction } = useCanteen();

  const [startDate, setStartDate] = useState<string>(() => getIsoDateOffset(-6));
  const [endDate, setEndDate] = useState<string>(() => getIsoDateOffset(0));
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const dateValidation = useMemo(
    () => validateDateRange(startDate, endDate),
    [endDate, startDate]
  );

  const summary = useMemo(
    () =>
      dateValidation.ok
        ? buildSalesPeriodSummary(state.orders, startDate, endDate)
        : buildSalesPeriodSummary([], startDate, endDate),
    [dateValidation.ok, endDate, startDate, state.orders]
  );

  const periodChartData = useMemo(
    () => (dateValidation.ok ? buildPeriodSalesChartData(state.orders, startDate, endDate) : []),
    [dateValidation.ok, endDate, startDate, state.orders]
  );

  const periodDaysCount = useMemo(
    () => (dateValidation.ok ? getPeriodDaysCount(startDate, endDate) : 0),
    [dateValidation.ok, endDate, startDate]
  );
  const isChartTruncated = periodDaysCount > MAX_ANALYTICS_CHART_DAYS;

  const paymentPieData = useMemo(
    () => (dateValidation.ok ? buildPaymentPieData(state.orders, startDate, endDate) : []),
    [dateValidation.ok, endDate, startDate, state.orders]
  );

  const dishRows = useMemo(
    () => (dateValidation.ok ? buildDishSalesReport(state.orders, startDate, endDate) : []),
    [dateValidation.ok, endDate, startDate, state.orders]
  );

  const topDishesChartData = useMemo(
    () =>
      [...dishRows]
        .sort((a, b) => b.portionsSold - a.portionsSold)
        .slice(0, 6)
        .map((r) => ({
          name: r.dishName.length > 24 ? `${r.dishName.slice(0, 22)}…` : r.dishName,
          portions: r.portionsSold,
          revenue: r.revenue,
        })),
    [dishRows]
  );

  const benefitUsageRows = useMemo(
    () =>
      dateValidation.ok
        ? buildBenefitUsageReport(state.orders, state.benefitRecipients, startDate, endDate)
        : [],
    [dateValidation.ok, endDate, startDate, state.benefitRecipients, state.orders]
  );

  // Дополнительная проверка прав доступа на уровне самого модуля
  if (currentUser?.role !== 'admin') {
    return (
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-10 text-center max-w-lg mx-auto">
        <Lock className="w-8 h-8 text-[#d97706] mx-auto mb-3" aria-hidden="true" />
        <h2 className="text-lg font-bold text-[#18201B]">Доступ ограничен</h2>
        <p className="text-sm text-[#525C55] mt-1.5">
          Модуль «Аналитика» доступен только для роли Администратор / Заведующая столовой.
        </p>
      </div>
    );
  }

  const handleExportCsv = () => {
    if (!dateValidation.ok) return;
    const csvContent = generateSalesReportCsv(
      dishRows,
      summary,
      startDate,
      endDate,
      benefitUsageRows
    );
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `analitika_z_otchet_btmskh_${startDate}_${endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    logAnalyticsAction(
      'Экспорт аналитики (CSV)',
      `Выгружен Z-отчет и реестр льготников за период ${startDate} — ${endDate} (касса: ${summary.actualRegisterRevenue} ₽, бюджет: ${summary.subsidyValue} ₽).`
    );
    setExportNotice(
      `Файл analitika_z_otchet_btmskh_${startDate}_${endDate}.csv (UTF-8 BOM) сформирован для Excel (включая реестр льготников).`
    );
  };

  const handlePrint = () => {
    if (!dateValidation.ok) return;
    logAnalyticsAction(
      'Печать Z-отчета',
      `Запущена печать аналитического Z-отчета за период ${startDate} — ${endDate}.`
    );
    window.print();
  };

  const dineInPercent =
    summary.paidOrdersCount > 0
      ? Math.round((summary.dineInOrdersCount / summary.paidOrdersCount) * 100)
      : 0;
  const takeawayPercent = summary.paidOrdersCount > 0 ? 100 - dineInPercent : 0;

  return (
    <div className="space-y-6 print-container">
      {/* Печатная шапка Z-отчета */}
      <div className="hidden print-only border-b border-black pb-4 mb-6">
        <p className="text-xs uppercase tracking-wider">
          Министерство образования Саратовской области
        </p>
        <h1 className="text-lg font-bold mt-1">{state.settings.organizationName}</h1>
        <p className="text-sm font-semibold mt-2">
          АНАЛИТИЧЕСКИЙ ОТЧЕТ И КАССОВЫЙ Z-ОТЧЕТ СТОЛОВОЙ
        </p>
        <p className="text-xs mt-1">
          Период: с {startDate} по {endDate} · ИНН {state.settings.inn} · Сформировал:{' '}
          {currentUser.fullName}
        </p>
      </div>

      {/* Выбор периода, быстрые пресеты и экспорт */}
      <div className="no-print bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="rep-start"
              className="block text-xs font-semibold text-[#525C55] mb-1.5"
            >
              Период с
            </label>
            <input
              id="rep-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setExportNotice(null);
              }}
              className={`px-3 py-2 rounded-lg border text-sm font-mono tabular-nums focus:outline-none ${
                dateValidation.ok
                  ? 'border-[#D4D9D2] focus:border-[#15803d]'
                  : 'border-[#dc2626] focus:border-[#dc2626]'
              }`}
            />
          </div>
          <div>
            <label
              htmlFor="rep-end"
              className="block text-xs font-semibold text-[#525C55] mb-1.5"
            >
              Период по
            </label>
            <input
              id="rep-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setExportNotice(null);
              }}
              className={`px-3 py-2 rounded-lg border text-sm font-mono tabular-nums focus:outline-none ${
                dateValidation.ok
                  ? 'border-[#D4D9D2] focus:border-[#15803d]'
                  : 'border-[#dc2626] focus:border-[#dc2626]'
              }`}
            />
          </div>
          <div className="flex items-center gap-1.5 pb-0.5">
            <button
              type="button"
              onClick={() => {
                const today = getIsoDateOffset(0);
                setStartDate(today);
                setEndDate(today);
                setExportNotice(null);
              }}
              className="px-3 py-2 rounded-lg border border-[#D4D9D2] bg-[#FAFBF9] hover:bg-[#F1F3F0] text-xs font-medium text-[#18201B] cursor-pointer"
            >
              Сегодня
            </button>
            <button
              type="button"
              onClick={() => {
                setStartDate(getIsoDateOffset(-6));
                setEndDate(getIsoDateOffset(0));
                setExportNotice(null);
              }}
              className="px-3 py-2 rounded-lg border border-[#D4D9D2] bg-[#FAFBF9] hover:bg-[#F1F3F0] text-xs font-medium text-[#18201B] cursor-pointer"
            >
              7 дней
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!dateValidation.ok}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] disabled:bg-[#9CA3AF] text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Экспорт в CSV (Excel)</span>
          </button>
          <button
            type="button"
            disabled={!dateValidation.ok}
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D4D9D2] bg-white hover:bg-[#F6F7F5] disabled:opacity-50 text-[#18201B] text-sm font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <Printer className="w-4 h-4 text-[#525C55]" aria-hidden="true" />
            <span>Печать Z-отчета</span>
          </button>
        </div>
      </div>

      {!dateValidation.ok && (
        <div
          role="alert"
          data-testid="analytics-date-error"
          className="no-print flex items-center gap-2.5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#b91c1c]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{dateValidation.error}</span>
        </div>
      )}

      {exportNotice && (
        <div
          role="status"
          className="no-print flex items-center gap-2.5 p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-sm text-[#166534]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* KPI карточки аналитики: четкое разделение фактической кассы и бюджетных льгот */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Фактическая касса (Нал + Карта)</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#15803d]">
            {formatRub(summary.actualRegisterRevenue)}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5 tabular-nums">
            Нал: {formatRub(summary.cashRevenue)} · Карта: {formatRub(summary.cardRevenue)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Бюджет (Льготные талоны)</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#d97706]">
            {formatRub(summary.subsidyValue)}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5 tabular-nums">
            Льготных талонов: {summary.subsidyOrdersCount}
          </p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Пробито чеков / Общий оборот</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#18201B]">
            {summary.paidOrdersCount}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5 tabular-nums">
            Оборот: {formatRub(summary.totalRevenue)} · Возвратов: {summary.voidedOrdersCount}
          </p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-4">
          <p className="text-xs font-medium text-[#525C55]">Средний чек / Подача</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#18201B]">
            {formatRub(summary.averageCheck)}
          </p>
          <p className="text-xs text-[#6B726D] mt-0.5 tabular-nums">
            В зале: {summary.dineInOrdersCount} ({dineInPercent}%) · С собой:{' '}
            {summary.takeawayOrdersCount} ({takeawayPercent}%)
          </p>
        </div>
      </div>

      {/* Графики Recharts (ряд 1: Динамика за выбранный период + Структура оплат) */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E2E5E1] rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[#18201B]">
              Выручка кассы за период {startDate} — {endDate} (₽)
            </h2>
            <p className="text-xs text-[#525C55] mt-0.5">
              Разбивка по дням: наличные, банковские карты и бюджетное покрытие льгот
            </p>
            {isChartTruncated && (
              <p
                data-testid="analytics-chart-truncated-notice"
                className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[11px] font-medium text-[#92400E]"
              >
                <AlertCircle className="w-3.5 h-3.5 text-[#d97706] shrink-0" aria-hidden="true" />
                <span>
                  На графике показаны последние {MAX_ANALYTICS_CHART_DAYS} дн. (KPI и Z-отчет
                  рассчитаны за весь выбранный период — {periodDaysCount} дн.)
                </span>
              </p>
            )}
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={periodChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#525C55' }}
                  axisLine={{ stroke: '#E2E5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#525C55' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => formatRub(Number(value ?? 0))}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #E2E5E1',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="cash"
                  name="Наличные"
                  stackId="rev"
                  fill="#15803d"
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="card"
                  name="Карта"
                  stackId="rev"
                  fill="#0f766e"
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="subsidy"
                  name="Льготный талон (бюджет)"
                  stackId="rev"
                  fill="#d97706"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2E5E1] rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[#18201B]">Структура оплат за период</h2>
            <p className="text-xs text-[#525C55] mt-0.5">
              Соотношение наличных, безналичных расчетов и бюджетных льгот
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={paymentPieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={52}
                  outerRadius={86}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {paymentPieData.map((entry, idx) => (
                    <Cell key={entry.method} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => formatRub(Number(value ?? 0))}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #E2E5E1',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Ряд 2: ТОП-6 популярных блюд (no-print) + Печатный отчет по льготникам (ФИО) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="no-print lg:col-span-6 bg-white border border-[#E2E5E1] rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[#18201B]">
              ТОП-6 блюд по числу проданных порций
            </h2>
            <p className="text-xs text-[#525C55] mt-0.5">
              Рейтинг спроса на линии раздачи за выбранный период
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topDishesChartData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#525C55' }}
                  axisLine={{ stroke: '#E2E5E1' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fontSize: 11, fill: '#18201B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => `${value} порц.`}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #E2E5E1',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="portions"
                  name="Порций"
                  fill="#15803d"
                  radius={[0, 4, 4, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 print:col-span-12 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E2E5E1]">
            <h2 className="text-base font-bold text-[#18201B]">
              Отчет по льготникам из БД (ФИО)
            </h2>
            <p className="text-xs text-[#525C55] mt-0.5">
              Фактические выдачи по льготным талонам за период {startDate} — {endDate}
            </p>
          </div>
          <div className="overflow-x-auto flex-1">
            {benefitUsageRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#525C55]">
                За выбранный период льготные талоны не пробивались.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] font-semibold text-[#525C55]">
                    <th className="py-2.5 px-4">ФИО льготника</th>
                    <th className="py-2.5 px-4">Категория</th>
                    <th className="py-2.5 px-4 text-right">Талонов</th>
                    <th className="py-2.5 px-4 text-right">Сумма (бюджет)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E5E1]">
                  {benefitUsageRows.map((row) => (
                    <tr key={row.recipientId} className="hover:bg-[#FAFBF9]">
                      <td className="py-2.5 px-4 font-semibold text-[#18201B]">{row.fullName}</td>
                      <td className="py-2.5 px-4 text-[#525C55]">{row.categoryLabel}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {row.ordersCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#d97706] tabular-nums whitespace-nowrap">
                        {formatRub(row.totalBudgetValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Товарный Z-отчет по проданным блюдам */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E5E1] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#18201B]">
              Товарный отчет по проданным блюдам (Z-отчет)
            </h3>
            <p className="text-xs text-[#525C55] mt-0.5 tabular-nums">
              Период: {startDate} — {endDate}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] text-xs font-semibold text-[#525C55]">
                <th className="py-3 px-4">Код</th>
                <th className="py-3 px-4">Блюдо</th>
                <th className="py-3 px-4">Категория</th>
                <th className="py-3 px-4 text-right">Цена</th>
                <th className="py-3 px-4 text-right">Продано порций</th>
                <th className="py-3 px-4 text-right">Оборот</th>
                <th className="py-3 px-4 text-right">Доля</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5E1]">
              {dishRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-sm text-[#525C55]">
                    За выбранный период продаж не зарегистрировано.
                  </td>
                </tr>
              ) : (
                dishRows.map((row) => (
                  <tr key={row.dishId} className="hover:bg-[#FAFBF9]">
                    <td className="py-3 px-4 font-mono text-xs text-[#15803d] font-semibold">
                      #{row.dishCode}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#18201B]">{row.dishName}</td>
                    <td className="py-3 px-4 text-xs text-[#525C55]">
                      {DISH_CATEGORY_LABELS[row.category]}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatRub(row.unitPrice)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                      {row.portionsSold}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                      {formatRub(row.revenue)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#525C55] tabular-nums">
                      {row.sharePercent}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {dishRows.length > 0 && (
              <tfoot>
                {summary.totalDiscountAmount > 0 && (
                  <>
                    <tr className="border-t border-[#E2E5E1] bg-white text-xs font-semibold text-[#525C55]">
                      <td colSpan={4} className="py-2.5 px-4">
                        Оборот по блюдам (до скидок)
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {summary.totalPortionsSold}
                      </td>
                      <td
                        data-testid="zreport-gross-total"
                        className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap"
                      >
                        {formatRub(summary.grossDishRevenue)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">100%</td>
                    </tr>
                    <tr className="border-t border-[#E2E5E1] bg-[#F0FDF4]/60 text-xs font-semibold text-[#15803d]">
                      <td colSpan={4} className="py-2.5 px-4">
                        Скидки по комплексным обедам
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">—</td>
                      <td
                        data-testid="zreport-discount-total"
                        className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap"
                      >
                        −{formatRub(summary.totalDiscountAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">—</td>
                    </tr>
                  </>
                )}
                <tr className="border-t-2 border-[#E2E5E1] bg-[#FAFBF9] font-bold text-[#18201B]">
                  <td colSpan={4} className="py-3 px-4">
                    ИТОГО ЧИСТЫЙ ОБОРОТ ЗА ПЕРИОД (Касса: {formatRub(summary.actualRegisterRevenue)} · Льготы: {formatRub(summary.subsidyValue)})
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {summary.totalPortionsSold}
                  </td>
                  <td
                    data-testid="zreport-net-total"
                    className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap"
                  >
                    {formatRub(summary.totalRevenue)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">100%</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};
