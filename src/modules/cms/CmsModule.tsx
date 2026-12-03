import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Megaphone,
  MessageSquare,
  Plus,
  RotateCcw,
  Terminal,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  DISH_CATEGORY_LABELS,
  getIsoDateOffset,
  MEAL_TYPE_LABELS,
} from '../../data/seedData';
import { useCanteen } from '../../store/CanteenContext';
import type { SystemModuleName } from '../../types/canteen';
import {
  formatRub,
  validateSettingsForm,
  type SettingsValidationErrors,
} from '../../utils/canteenLogic';

type CmsSubTab = 'menu' | 'announcements' | 'feedback' | 'logs';

interface CmsModuleProps {
  onNavigateToCatalog?: (dishId?: string) => void;
}

/**
 * Модуль 6: «CMS и настройки столовой».
 * Управление видимостью блюд (с переходом в единый редактор с техкартой),
 * валидируемыми настройками и реквизитами чека, объявлениями, обращениями
 * посетителей и сквозным журналом системных событий.
 */
export const CmsModule: React.FC<CmsModuleProps> = ({ onNavigateToCatalog }) => {
  const {
    state,
    toggleDishPublished,
    deleteDish,
    updateSettings,
    saveAnnouncement,
    toggleAnnouncementPublished,
    deleteAnnouncement,
    toggleFeedbackStatus,
    deleteFeedback,
    resetDemoData,
  } = useCanteen();

  const [subTab, setSubTab] = useState<CmsSubTab>('menu');
  const [confirmReset, setConfirmReset] = useState(false);
  const [cmsNotice, setCmsNotice] = useState<string | null>(null);
  const [cmsError, setCmsError] = useState<string | null>(null);

  // Двухшаговое подтверждение удаления для всех списков CMS
  const [confirmDeleteDishId, setConfirmDeleteDishId] = useState<string | null>(null);
  const [confirmDeleteAnnId, setConfirmDeleteAnnId] = useState<string | null>(null);
  const [confirmDeleteFbId, setConfirmDeleteFbId] = useState<string | null>(null);

  // --- Настройки режима работы и тарифов (автосинхронизируются при resetDemoData) ---
  const [settingsForm, setSettingsForm] = useState(state.settings);
  const [breakfastPriceStr, setBreakfastPriceStr] = useState(
    String(state.settings.breakfastPrice)
  );
  const [complexLunchPriceStr, setComplexLunchPriceStr] = useState(
    String(state.settings.complexLunchPrice)
  );
  const [settingsErrors, setSettingsErrors] = useState<SettingsValidationErrors>({});

  useEffect(() => {
    setSettingsForm(state.settings);
    setBreakfastPriceStr(String(state.settings.breakfastPrice));
    setComplexLunchPriceStr(String(state.settings.complexLunchPrice));
    setSettingsErrors({});
  }, [state.settings]);

  // --- Объявления ---
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annImportant, setAnnImportant] = useState(false);
  const [annError, setAnnError] = useState<string | null>(null);

  // --- Фильтр журнала событий ---
  const [logFilter, setLogFilter] = useState<SystemModuleName | 'all'>('all');

  const newFeedbackCount = useMemo(
    () => state.feedbacks.filter((f) => f.status === 'new').length,
    [state.feedbacks]
  );

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return state.systemLogs;
    return state.systemLogs.filter((l) => l.module === logFilter);
  }, [logFilter, state.systemLogs]);

  const handleSettingsSave = (e: React.FormEvent) => {
    e.preventDefault();
    setCmsError(null);
    const parsedBreakfast =
      breakfastPriceStr.trim() === ''
        ? Number.NaN
        : Number(breakfastPriceStr.replace(',', '.'));
    const parsedLunch =
      complexLunchPriceStr.trim() === ''
        ? Number.NaN
        : Number(complexLunchPriceStr.replace(',', '.'));
    const nextSettings = {
      ...settingsForm,
      breakfastPrice: parsedBreakfast,
      complexLunchPrice: parsedLunch,
    };

    const errs = validateSettingsForm(nextSettings);
    if (Object.keys(errs).length > 0) {
      setSettingsErrors(errs);
      setCmsNotice(null);
      return;
    }

    const res = updateSettings(nextSettings);
    if (!res.ok) {
      setCmsError(res.error ?? 'Не удалось сохранить настройки.');
      setCmsNotice(null);
      return;
    }
    setSettingsErrors({});
    setCmsNotice('Режим работы и реквизиты чека сохранены — изменения применены мгновенно.');
  };

  const handleAddAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    setCmsError(null);
    if (annTitle.trim().length < 4 || annContent.trim().length < 10) {
      setAnnError('Укажите заголовок (от 4 символов) и текст объявления (от 10 символов).');
      return;
    }
    const res = saveAnnouncement({
      title: annTitle.trim(),
      content: annContent.trim(),
      date: getIsoDateOffset(0),
      important: annImportant,
      published: true,
    });
    if (!res.ok) {
      setAnnError(res.error ?? 'Не удалось опубликовать объявление.');
      return;
    }
    setAnnTitle('');
    setAnnContent('');
    setAnnImportant(false);
    setAnnError(null);
    setCmsNotice('Объявление опубликовано на главной странице портала.');
  };

  const handleConfirmReset = () => {
    const res = resetDemoData();
    setConfirmReset(false);
    if (res.ok) {
      setCmsError(null);
      setCmsNotice('Демонстрационные данные полностью восстановлены.');
    } else {
      setCmsError(res.error ?? 'Не удалось сбросить данные.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Подвкладки CMS + сброс демо-данных */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Разделы CMS"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { id: 'menu', label: 'Управление меню', icon: UtensilsCrossed },
              { id: 'announcements', label: 'Объявления и режим', icon: Megaphone },
              {
                id: 'feedback',
                label: `Обращения (${newFeedbackCount})`,
                icon: MessageSquare,
              },
              { id: 'logs', label: 'Журнал событий', icon: Terminal },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSubTab(tab.id);
                  setCmsNotice(null);
                  setCmsError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#15803d] text-white'
                    : 'bg-[#F6F7F5] text-[#525C55] hover:text-[#18201B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="shrink-0">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#b91c1c] hover:bg-[#FEE2E2] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Сбросить демо-данные</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-1.5">
              <span className="text-xs font-medium text-[#b91c1c]">Сбросить все изменения?</span>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="px-2.5 py-1 rounded bg-[#dc2626] text-white text-xs font-semibold cursor-pointer"
              >
                Да, сбросить
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-1 rounded bg-white border border-[#D4D9D2] text-[#18201B] text-xs font-medium cursor-pointer"
              >
                Отмена
              </button>
            </div>
          )}
        </div>
      </div>

      {cmsNotice && (
        <div
          role="status"
          className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-sm text-[#166534]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{cmsNotice}</span>
        </div>
      )}

      {cmsError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#b91c1c]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{cmsError}</span>
        </div>
      )}

      {/* Вкладка 1: Управление публикацией меню (единый редактор с техкартами — в «Ввод блюд и склада») */}
      {subTab === 'menu' && (
        <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5E1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#18201B]">
                Каталог блюд столовой ({state.dishes.length})
              </h2>
              <p className="text-xs text-[#525C55] mt-0.5">
                В продаже (на сайте и кассе): {state.dishes.filter((d) => d.published).length}.
                Создание и редактирование блюд с техкартой выполняется в модуле «Ввод блюд и склада».
              </p>
            </div>
            {onNavigateToCatalog && (
              <button
                type="button"
                onClick={() => onNavigateToCatalog()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Добавить блюдо с техкартой</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] text-xs font-semibold text-[#525C55]">
                  <th className="py-2.5 px-4">Код</th>
                  <th className="py-2.5 px-4">Блюдо</th>
                  <th className="py-2.5 px-4">Раздел</th>
                  <th className="py-2.5 px-4 text-center">Техкарта</th>
                  <th className="py-2.5 px-4 text-right">Цена</th>
                  <th className="py-2.5 px-4">Статус</th>
                  <th className="py-2.5 px-4 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E1]">
                {state.dishes.map((dish) => (
                  <tr key={dish.id} className="hover:bg-[#FAFBF9]">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#15803d]">
                      #{dish.code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#18201B]">{dish.name}</div>
                      <div className="text-xs text-[#6B726D] font-mono tabular-nums">
                        {dish.weightGrams} г · {dish.calories} ккал
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#525C55] whitespace-nowrap">
                      {MEAL_TYPE_LABELS[dish.mealType]} · {DISH_CATEGORY_LABELS[dish.category]}
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-xs whitespace-nowrap">
                      {dish.recipe?.length ? (
                        <span className="text-[#15803d] font-medium">
                          {dish.recipe.length} ингр.
                        </span>
                      ) : (
                        <span className="text-[#d97706]">Нет техкарты</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      {formatRub(dish.price)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          const res = toggleDishPublished(dish.id);
                          if (!res.ok) {
                            setCmsError(res.error ?? 'Не удалось изменить статус публикации.');
                            setCmsNotice(null);
                          } else {
                            setCmsError(null);
                          }
                        }}
                        aria-label={`${
                          dish.published ? 'Снять с публикации' : 'Опубликовать на сайте'
                        }: ${dish.name}`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                          dish.published
                            ? 'bg-[#F0FDF4] text-[#15803d] border-[#BBF7D0]'
                            : 'bg-[#F6F7F5] text-[#525C55] border-[#D4D9D2]'
                        }`}
                      >
                        {dish.published ? (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{dish.published ? 'В продаже' : 'Черновик'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {confirmDeleteDishId === dish.id ? (
                        <div className="inline-flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-md px-1.5 py-0.5">
                          <span className="text-[11px] font-medium text-[#b91c1c]">Удалить?</span>
                          <button
                            type="button"
                            onClick={() => {
                              const res = deleteDish(dish.id);
                              setConfirmDeleteDishId(null);
                              if (!res.ok) {
                                setCmsError(res.error ?? 'Не удалось удалить блюдо.');
                                setCmsNotice(null);
                              } else {
                                setCmsError(null);
                                setCmsNotice(`Блюдо «${dish.name}» удалено.`);
                              }
                            }}
                            className="px-1.5 py-0.5 rounded bg-[#dc2626] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Да
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDishId(null)}
                            className="px-1.5 py-0.5 rounded bg-white border border-[#D4D9D2] text-[11px] text-[#18201B] cursor-pointer"
                          >
                            Нет
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          {onNavigateToCatalog && (
                            <button
                              type="button"
                              onClick={() => onNavigateToCatalog(dish.id)}
                              aria-label={`Редактировать блюдо и техкарту: ${dish.name}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#D4D9D2] text-xs font-medium text-[#525C55] hover:text-[#15803d] hover:bg-[#F0FDF4] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Техкарта</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDishId(dish.id)}
                            aria-label={`Удалить блюдо: ${dish.name}`}
                            className="p-1.5 rounded-md text-[#b91c1c] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Вкладка 2: Объявления, режим работы и реквизиты чека */}
      {subTab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-[#E2E5E1] rounded-xl p-5">
            <h2 className="text-base font-bold text-[#18201B]">Режим работы и реквизиты чека</h2>
            <p className="text-xs text-[#525C55] mt-0.5">
              Обновляются сразу на главной странице, при расчете комплексного обеда и в чеке
            </p>
            <form onSubmit={handleSettingsSave} noValidate className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="set-weekdays"
                  className="block text-xs font-semibold text-[#18201B] mb-1"
                >
                  Часы работы (Пн–Пт)
                </label>
                <input
                  id="set-weekdays"
                  type="text"
                  value={settingsForm.workingHoursWeekdays}
                  onChange={(e) => {
                    setSettingsForm({ ...settingsForm, workingHoursWeekdays: e.target.value });
                    setSettingsErrors((p) => ({ ...p, workingHoursWeekdays: undefined }));
                  }}
                  className={`w-full px-3 py-2 rounded-lg border text-sm ${
                    settingsErrors.workingHoursWeekdays ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                  }`}
                />
                {settingsErrors.workingHoursWeekdays && (
                  <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                    {settingsErrors.workingHoursWeekdays}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="set-sat"
                  className="block text-xs font-semibold text-[#18201B] mb-1"
                >
                  Часы работы (Суббота)
                </label>
                <input
                  id="set-sat"
                  type="text"
                  value={settingsForm.workingHoursSaturday}
                  onChange={(e) => {
                    setSettingsForm({ ...settingsForm, workingHoursSaturday: e.target.value });
                    setSettingsErrors((p) => ({ ...p, workingHoursSaturday: undefined }));
                  }}
                  className={`w-full px-3 py-2 rounded-lg border text-sm ${
                    settingsErrors.workingHoursSaturday ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                  }`}
                />
                {settingsErrors.workingHoursSaturday && (
                  <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                    {settingsErrors.workingHoursSaturday}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="set-b-price"
                    className="block text-xs font-semibold text-[#18201B] mb-1"
                  >
                    Средний завтрак (₽)
                  </label>
                  <input
                    id="set-b-price"
                    type="number"
                    min="1"
                    value={breakfastPriceStr}
                    onChange={(e) => {
                      setBreakfastPriceStr(e.target.value);
                      setSettingsErrors((p) => ({ ...p, breakfastPrice: undefined }));
                    }}
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                      settingsErrors.breakfastPrice ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {settingsErrors.breakfastPrice && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {settingsErrors.breakfastPrice}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="set-l-price"
                    className="block text-xs font-semibold text-[#18201B] mb-1"
                  >
                    Комплексный обед (₽)
                  </label>
                  <input
                    id="set-l-price"
                    type="number"
                    min="1"
                    value={complexLunchPriceStr}
                    onChange={(e) => {
                      setComplexLunchPriceStr(e.target.value);
                      setSettingsErrors((p) => ({ ...p, complexLunchPrice: undefined }));
                    }}
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                      settingsErrors.complexLunchPrice ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {settingsErrors.complexLunchPrice && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {settingsErrors.complexLunchPrice}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="set-inn"
                    className="block text-xs font-semibold text-[#18201B] mb-1"
                  >
                    ИНН для чека (10/12 цифр)
                  </label>
                  <input
                    id="set-inn"
                    type="text"
                    value={settingsForm.inn}
                    onChange={(e) => {
                      setSettingsForm({ ...settingsForm, inn: e.target.value });
                      setSettingsErrors((p) => ({ ...p, inn: undefined }));
                    }}
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                      settingsErrors.inn ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {settingsErrors.inn && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {settingsErrors.inn}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="set-phone"
                    className="block text-xs font-semibold text-[#18201B] mb-1"
                  >
                    Телефон столовой
                  </label>
                  <input
                    id="set-phone"
                    type="text"
                    value={settingsForm.phone}
                    onChange={(e) => {
                      setSettingsForm({ ...settingsForm, phone: e.target.value });
                      setSettingsErrors((p) => ({ ...p, phone: undefined }));
                    }}
                    className={`w-full px-3 py-2 rounded-lg border text-sm ${
                      settingsErrors.phone ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {settingsErrors.phone && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {settingsErrors.phone}
                    </p>
                  )}
                </div>
              </div>
              <div>
                <label
                  htmlFor="set-address"
                  className="block text-xs font-semibold text-[#18201B] mb-1"
                >
                  Адрес столовой
                </label>
                <input
                  id="set-address"
                  type="text"
                  value={settingsForm.address}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, address: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-sm font-medium cursor-pointer"
              >
                Сохранить настройки
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
              <h2 className="text-base font-bold text-[#18201B]">Добавить объявление на сайт</h2>
              <form onSubmit={handleAddAnnouncement} className="mt-4 space-y-3">
                {annError && (
                  <p role="alert" className="text-xs text-[#dc2626]">
                    {annError}
                  </p>
                )}
                <input
                  type="text"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  aria-label="Заголовок объявления"
                  placeholder="Заголовок новости или объявления..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm"
                />
                <textarea
                  rows={3}
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  aria-label="Текст объявления"
                  placeholder="Подробный текст для студентов, преподавателей и родителей..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm"
                />
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-[#18201B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={annImportant}
                      onChange={(e) => setAnnImportant(e.target.checked)}
                      className="w-4 h-4 accent-[#d97706]"
                    />
                    <span>Пометить как важное уведомление</span>
                  </label>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                  >
                    Опубликовать
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-white border border-[#E2E5E1] rounded-xl divide-y divide-[#E2E5E1]">
              {state.announcements.map((ann) => (
                <div key={ann.id} className="p-4 flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#525C55]">
                      <span className="font-mono tabular-nums">{ann.date}</span>
                      <span>·</span>
                      <span className={ann.published ? 'text-[#15803d]' : 'text-[#6B726D]'}>
                        {ann.published ? 'Опубликовано' : 'Скрыто'}
                      </span>
                    </div>
                    <h3 className="font-bold text-sm text-[#18201B] mt-1">{ann.title}</h3>
                    <p className="text-xs text-[#525C55] mt-1">{ann.content}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {confirmDeleteAnnId === ann.id ? (
                      <div className="inline-flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-md px-1.5 py-0.5">
                        <span className="text-[11px] font-medium text-[#b91c1c]">Удалить?</span>
                        <button
                          type="button"
                          onClick={() => {
                            deleteAnnouncement(ann.id);
                            setConfirmDeleteAnnId(null);
                          }}
                          className="px-1.5 py-0.5 rounded bg-[#dc2626] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Да
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAnnId(null)}
                          className="px-1.5 py-0.5 rounded bg-white border border-[#D4D9D2] text-[11px] text-[#18201B] cursor-pointer"
                        >
                          Нет
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleAnnouncementPublished(ann.id)}
                          aria-label={`Переключить видимость объявления: ${ann.title}`}
                          className="px-2.5 py-1 rounded-md border border-[#D4D9D2] text-xs font-medium text-[#18201B] hover:bg-[#F6F7F5] cursor-pointer"
                        >
                          {ann.published ? 'Скрыть' : 'Показать'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAnnId(ann.id)}
                          aria-label={`Удалить объявление: ${ann.title}`}
                          className="p-1.5 rounded-md text-[#b91c1c] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Вкладка 3: Обращения и отзывы с сайта */}
      {subTab === 'feedback' && (
        <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5E1] flex items-center justify-between">
            <h2 className="text-base font-bold text-[#18201B]">
              Обращения из формы обратной связи ({state.feedbacks.length})
            </h2>
            <span className="text-xs text-[#d97706] font-semibold">
              Новых: {newFeedbackCount}
            </span>
          </div>
          {state.feedbacks.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#525C55]">
              Обращений пока не поступало.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E5E1]">
              {state.feedbacks.map((fb) => (
                <div
                  key={fb.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-md font-semibold border ${
                          fb.status === 'new'
                            ? 'bg-[#FFFBEB] text-[#b45309] border-[#FDE68A]'
                            : 'bg-[#F0FDF4] text-[#15803d] border-[#BBF7D0]'
                        }`}
                      >
                        {fb.status === 'new' ? 'Новое' : 'Прочитано'}
                      </span>
                      <span className="font-semibold text-[#18201B]">{fb.authorName}</span>
                      <span className="text-[#525C55]">({fb.visitorRole})</span>
                      <span className="text-[#6B726D] font-mono tabular-nums">{fb.createdAt}</span>
                    </div>
                    <h3 className="text-sm font-bold text-[#18201B]">{fb.topic}</h3>
                    <p className="text-sm text-[#525C55] leading-relaxed">{fb.message}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {confirmDeleteFbId === fb.id ? (
                      <div className="inline-flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-md px-1.5 py-1">
                        <span className="text-[11px] font-medium text-[#b91c1c]">Удалить?</span>
                        <button
                          type="button"
                          onClick={() => {
                            deleteFeedback(fb.id);
                            setConfirmDeleteFbId(null);
                          }}
                          className="px-1.5 py-0.5 rounded bg-[#dc2626] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Да
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFbId(null)}
                          className="px-1.5 py-0.5 rounded bg-white border border-[#D4D9D2] text-[11px] text-[#18201B] cursor-pointer"
                        >
                          Нет
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleFeedbackStatus(fb.id)}
                          className="px-3 py-1.5 rounded-lg border border-[#D4D9D2] text-xs font-medium text-[#18201B] hover:bg-[#F6F7F5] whitespace-nowrap cursor-pointer"
                        >
                          {fb.status === 'new' ? 'Отметить прочитанным' : 'Вернуть в новые'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFbId(fb.id)}
                          aria-label={`Удалить обращение от ${fb.authorName}`}
                          className="p-1.5 rounded-lg text-[#b91c1c] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Вкладка 4: Журнал системных событий */}
      {subTab === 'logs' && (
        <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E2E5E1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#18201B]">Журнал системных событий</h2>
              <p className="text-xs text-[#525C55] mt-0.5">
                Сквозное логирование кассовых чеков, списаний склада, выгрузок аналитики и действий CMS
              </p>
            </div>
            <select
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value as SystemModuleName | 'all')}
              aria-label="Фильтр журнала по модулю"
              className="px-3 py-2 rounded-lg border border-[#D4D9D2] text-xs bg-white"
            >
              <option value="all">Все модули ({state.systemLogs.length})</option>
              <option value="Публичный портал">Публичный портал</option>
              <option value="Авторизация">Авторизация</option>
              <option value="Касса и чеки">Касса и чеки</option>
              <option value="Ввод блюд и склада">Ввод блюд и склада</option>
              <option value="Склад продуктов">Склад продуктов</option>
              <option value="БД льготников">БД льготников</option>
              <option value="Аналитика">Аналитика</option>
              <option value="CMS и настройки">CMS и настройки</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] font-semibold text-[#525C55]">
                  <th className="py-2.5 px-4">Время</th>
                  <th className="py-2.5 px-4">Модуль</th>
                  <th className="py-2.5 px-4">Инициатор</th>
                  <th className="py-2.5 px-4">Событие</th>
                  <th className="py-2.5 px-4">Подробности</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E1]">
                {filteredLogs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAFBF9]">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#525C55] whitespace-nowrap">
                      {entry.timestamp}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-[#18201B] whitespace-nowrap">
                      {entry.module}
                    </td>
                    <td className="py-2.5 px-4 text-[#525C55] whitespace-nowrap">{entry.actor}</td>
                    <td className="py-2.5 px-4 font-medium whitespace-nowrap">
                      <span
                        className={
                          entry.level === 'success'
                            ? 'text-[#15803d]'
                            : entry.level === 'warning'
                              ? 'text-[#b45309]'
                              : 'text-[#18201B]'
                        }
                      >
                        {entry.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-[#525C55]">{entry.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
