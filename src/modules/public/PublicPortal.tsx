import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  Clock,
  LogIn,
  MapPin,
  Menu,
  MessageSquare,
  Phone,
  Search,
  ShieldCheck,
  Utensils,
  Wheat,
  X,
} from 'lucide-react';
import {
  DISH_CATEGORY_LABELS,
  getIsoDateOffset,
  ROLE_LABELS,
  SERVICE_MEMO_ITEMS,
  SERVING_SCHEDULE,
} from '../../data/seedData';
import { useCanteen } from '../../store/CanteenContext';
import type { DishCategory, MealType } from '../../types/canteen';
import {
  filterPublishedDishes,
  formatIngredientAmount,
  formatRub,
  getDishStockAvailability,
  validateFeedbackForm,
  type FeedbackValidationErrors,
} from '../../utils/canteenLogic';

interface PublicPortalProps {
  onOpenAuth: () => void;
  onEnterAdmin: () => void;
}

const HERO_IMAGE_PATH = '/assets/aistudio/image_035668ce.png';

const CATEGORY_OPTIONS: Array<{ value: DishCategory | 'all'; label: string }> = [
  { value: 'all', label: 'Все категории' },
  { value: 'first', label: 'Первое' },
  { value: 'second', label: 'Второе' },
  { value: 'side', label: 'Гарнир' },
  { value: 'drink', label: 'Напиток' },
  { value: 'bakery', label: 'Выпечка' },
];

export const PublicPortal: React.FC<PublicPortalProps> = ({ onOpenAuth, onEnterAdmin }) => {
  const { state, currentUser, submitFeedback } = useCanteen();
  const { settings, dishes, announcements, orders } = state;

  // Навигация на мобильных экранах
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Состояние фильтра меню, поиска и раскрытых списков «Состав» у блюд
  const [activeMealType, setActiveMealType] = useState<MealType>('lunch');
  const [activeCategory, setActiveCategory] = useState<DishCategory | 'all'>('all');
  const [menuSearch, setMenuSearch] = useState('');
  const [hideOutOfStock, setHideOutOfStock] = useState(false);
  const [expandedDishIds, setExpandedDishIds] = useState<Record<string, boolean>>({});

  const warehouseMap = useMemo(
    () => new Map(state.warehouse.map((w) => [w.id, w])),
    [state.warehouse]
  );

  const toggleDishComposition = (dishId: string) => {
    setExpandedDishIds((prev) => ({ ...prev, [dishId]: !prev[dishId] }));
  };

  // Защита от битых изображений
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Состояние формы обратной связи
  const [authorName, setAuthorName] = useState('');
  const [visitorRole, setVisitorRole] = useState('');
  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  const [formErrors, setFormErrors] = useState<FeedbackValidationErrors>({});
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [feedbackSubmitError, setFeedbackSubmitError] = useState<string | null>(null);

  const publishedDishes = useMemo(() => dishes.filter((d) => d.published), [dishes]);

  // Реальная доступность каждого блюда по остаткам склада
  const dishAvailabilityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getDishStockAvailability>>();
    for (const d of publishedDishes) {
      map.set(d.id, getDishStockAvailability(d, state.warehouse));
    }
    return map;
  }, [publishedDishes, state.warehouse]);

  const inStockPublishedCount = useMemo(
    () => publishedDishes.filter((d) => dishAvailabilityMap.get(d.id)?.canAddOne !== false).length,
    [dishAvailabilityMap, publishedDishes]
  );

  const publishedAnnouncements = useMemo(
    () => announcements.filter((a) => a.published),
    [announcements]
  );

  const todayOrdersCount = useMemo(() => {
    const today = getIsoDateOffset(0);
    return orders.filter((o) => o.date === today && o.status === 'paid').length;
  }, [orders]);

  const visibleMenuDishes = useMemo(() => {
    const base = filterPublishedDishes(dishes, activeMealType, activeCategory);
    const q = menuSearch.trim().toLowerCase();
    return base.filter((dish) => {
      if (hideOutOfStock && dishAvailabilityMap.get(dish.id)?.canAddOne === false) {
        return false;
      }
      if (!q) return true;
      const inNameOrCode =
        dish.name.toLowerCase().includes(q) || dish.code.toLowerCase().includes(q);
      if (inNameOrCode) return true;
      return Boolean(
        dish.recipe?.some((ing) =>
          (warehouseMap.get(ing.warehouseItemId)?.name ?? '').toLowerCase().includes(q)
        )
      );
    });
  }, [
    activeCategory,
    activeMealType,
    dishAvailabilityMap,
    dishes,
    hideOutOfStock,
    menuSearch,
    warehouseMap,
  ]);

  const handleImageError = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackSubmitError(null);
    const errors = validateFeedbackForm({
      authorName,
      visitorRole,
      topic,
      message,
    });

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      setSubmittedSuccess(false);
      return;
    }

    const res = submitFeedback({
      authorName: authorName.trim(),
      visitorRole: visitorRole.trim(),
      topic: topic.trim(),
      message: message.trim(),
    });

    if (!res.ok) {
      setSubmittedSuccess(false);
      setFeedbackSubmitError(res.error ?? 'Не удалось отправить обращение.');
      return;
    }

    setAuthorName('');
    setVisitorRole('');
    setTopic('');
    setMessage('');
    setFormErrors({});
    setFeedbackSubmitError(null);
    setSubmittedSuccess(true);
  };

  const handlePrimaryHeaderAction = () => {
    if (currentUser) {
      onEnterAdmin();
    } else {
      onOpenAuth();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F5] text-[#18201B]">
      {/* Шапка сайта — строгий 3-зонный контракт без лишних бейджей */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E5E1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 md:gap-8">
          {/* Зона 1: Однострочный логотип */}
          <a
            href="#top"
            className="flex items-center gap-2 text-base sm:text-lg font-bold tracking-tight text-[#18201B] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#15803d] rounded-sm"
            aria-label="Столовая ГАПОУ СО БТМСХ — на главную"
          >
            <span className="w-8 h-8 rounded-lg bg-[#15803d] text-white flex items-center justify-center shrink-0">
              <Wheat className="w-4 h-4" aria-hidden="true" />
            </span>
            <span>{settings.shortName}</span>
          </a>

          {/* Зона 2: Чистые однострочные текстовые ссылки навигации */}
          <nav
            aria-label="Основная навигация портала"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525C55]"
          >
            <a
              href="#top"
              className="hover:text-[#15803d] transition-colors whitespace-nowrap shrink-0"
            >
              Главная
            </a>
            <a
              href="#menu"
              className="hover:text-[#15803d] transition-colors whitespace-nowrap shrink-0"
            >
              Меню дня
            </a>
            <a
              href="#schedule"
              className="hover:text-[#15803d] transition-colors whitespace-nowrap shrink-0"
            >
              Раздача и оплата
            </a>
            <a
              href="#feedback"
              className="hover:text-[#15803d] transition-colors whitespace-nowrap shrink-0"
            >
              Обратная связь
            </a>
          </nav>

          {/* Зона 3: Одно основное действие входа / перехода в CMS */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803d]"
              aria-label={
                currentUser
                  ? `Перейти в панель управления (${ROLE_LABELS[currentUser.role]})`
                  : 'Открыть окно входа в панель управления'
              }
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {currentUser ? 'В панель CMS' : 'Панель управления'}
              </span>
              <span className="sm:hidden">{currentUser ? 'CMS' : 'Войти'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E2E5E1] text-[#18201B] hover:bg-[#F6F7F5] cursor-pointer shrink-0"
              aria-label={mobileNavOpen ? 'Закрыть меню навигации' : 'Открыть меню навигации'}
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Мобильное раскрывающееся меню */}
        {mobileNavOpen && (
          <nav
            aria-label="Мобильная навигация"
            className="md:hidden border-t border-[#E2E5E1] bg-white px-4 py-3 flex flex-col gap-1"
          >
            {[
              { href: '#top', label: 'Главная' },
              { href: '#menu', label: 'Меню дня' },
              { href: '#schedule', label: 'Раздача и оплата' },
              { href: '#feedback', label: 'Обратная связь' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#18201B] hover:bg-[#F6F7F5]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* Главный экран (Hero) */}
        <section
          aria-labelledby="hero-heading"
          className="bg-white border-b border-[#E2E5E1]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              {/* Левая колонка: официальный заголовок, режим работы и главный CTA */}
              <div className="lg:col-span-6 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-medium text-[#15803d] mb-3">
                    {settings.organizationName}
                  </p>
                  <h1
                    id="hero-heading"
                    className="text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold tracking-tight text-[#18201B] leading-[1.14] [text-wrap:balance]"
                  >
                    Студенческая столовая и горячее питание каждый учебный день
                  </h1>
                  <p className="mt-4 text-base text-[#525C55] leading-relaxed max-w-xl">
                    Сбалансированные завтраки и комплексные обеды из свежих продуктов
                    Саратовской области. Актуальное меню обновляется заведующей столовой
                    напрямую через интегрированную систему управления.
                  </p>
                </div>

                {/* Блок режима работы без вложенных карточек — чистые разделители */}
                <div className="mt-8 pt-6 border-t border-[#E2E5E1] grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3">
                    <Clock
                      className="w-5 h-5 text-[#15803d] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="text-sm">
                      <p className="font-semibold text-[#18201B]">Режим работы</p>
                      <p className="text-[#525C55] mt-0.5 tabular-nums">
                        {settings.workingHoursWeekdays}
                      </p>
                      <p className="text-[#525C55] tabular-nums">
                        {settings.workingHoursSaturday}
                      </p>
                      <p className="text-xs text-[#6B726D] mt-0.5">{settings.weekendNote}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin
                      className="w-5 h-5 text-[#d97706] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="text-sm">
                      <p className="font-semibold text-[#18201B]">Расположение и связь</p>
                      <p className="text-[#525C55] mt-0.5">{settings.address}</p>
                      <p className="text-[#525C55] mt-0.5 tabular-nums">{settings.phone}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <a
                    href="#menu"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    <Utensils className="w-4 h-4" aria-hidden="true" />
                    <span>Смотреть меню на сегодня</span>
                  </a>
                  <a
                    href="#schedule"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-[#D4D9D2] bg-white hover:bg-[#F6F7F5] text-[#18201B] text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    <CalendarClock className="w-4 h-4 text-[#525C55]" aria-hidden="true" />
                    <span>Режим раздачи и оплата</span>
                  </a>
                </div>
              </div>

              {/* Правая колонка: фотография зала столовой на полную высоту */}
              <div className="lg:col-span-6">
                <div className="relative w-full h-72 sm:h-80 lg:h-full min-h-[320px] rounded-xl overflow-hidden border border-[#E2E5E1] bg-[#E9EFE9]">
                  {!failedImages['hero'] ? (
                    <img
                      src={HERO_IMAGE_PATH}
                      alt="Линия раздачи студенческой столовой ГАПОУ СО БТМСХ"
                      referrerPolicy="no-referrer"
                      onError={() => handleImageError('hero')}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#F0FDF4] to-[#FEF3C7]">
                      <ChefHat className="w-12 h-12 text-[#15803d] mb-3" aria-hidden="true" />
                      <p className="font-semibold text-[#18201B]">{settings.shortName}</p>
                      <p className="text-sm text-[#525C55] mt-1">{settings.workingHoursWeekdays}</p>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-5 text-white">
                    <p className="text-xs font-medium text-white/85">
                      Линия раздачи столовой БТМСХ · ул. Луначарского, 100
                    </p>
                    <p className="text-base font-semibold mt-0.5">
                      Комплексный обед сегодня — {formatRub(settings.complexLunchPrice)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Полноширинная строка быстрых показателей дня (4 колонки) */}
            <div
              aria-label="Быстрые показатели дня"
              className="mt-10 pt-8 border-t border-[#E2E5E1] grid grid-cols-2 lg:grid-cols-4 gap-6"
            >
              <div>
                <p className="text-xs font-medium text-[#525C55]">Комплексный обед</p>
                <p className="mt-1 text-2xl sm:text-3xl font-bold text-[#15803d] font-mono tabular-nums">
                  {formatRub(settings.complexLunchPrice)}
                </p>
                <p className="mt-1 text-xs text-[#6B726D]">Первое, второе, гарнир, напиток</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#525C55]">Горячий завтрак</p>
                <p className="mt-1 text-2xl sm:text-3xl font-bold text-[#d97706] font-mono tabular-nums">
                  {formatRub(settings.breakfastPrice)}
                </p>
                <p className="mt-1 text-xs text-[#6B726D]">Каша или запеканка, чай, выпечка</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#525C55]">Доступно блюд сегодня</p>
                <p
                  data-testid="public-published-dish-count"
                  className="mt-1 text-2xl sm:text-3xl font-bold text-[#18201B] font-mono tabular-nums"
                >
                  {inStockPublishedCount}
                </p>
                <p className="mt-1 text-xs text-[#6B726D]">
                  {inStockPublishedCount < publishedDishes.length
                    ? `В наличии ${inStockPublishedCount} из ${publishedDishes.length} блюд меню`
                    : 'Опубликовано и в наличии на раздаче'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#525C55]">Выдано заказов сегодня</p>
                <p
                  data-testid="public-today-orders-count"
                  className="mt-1 text-2xl sm:text-3xl font-bold text-[#18201B] font-mono tabular-nums"
                >
                  {todayOrdersCount}
                </p>
                <p className="mt-1 text-xs text-[#6B726D]">
                  По кассовому чеку и талону · Нал / Карта / Льгота
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Блок объявлений и новостей столовой */}
        <section
          aria-labelledby="announcements-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <div>
              <h2
                id="announcements-heading"
                className="text-2xl font-bold tracking-tight text-[#18201B]"
              >
                Объявления и новости столовой
              </h2>
              <p className="text-sm text-[#525C55] mt-1">
                Оперативные уведомления администрации для студентов, преподавателей и гостей
              </p>
            </div>
          </div>

          {publishedAnnouncements.length === 0 ? (
            <div className="bg-white border border-[#E2E5E1] rounded-xl p-8 text-center text-sm text-[#525C55]">
              Актуальных объявлений на данный момент нет.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {publishedAnnouncements.map((item) => (
                <article
                  key={item.id}
                  className="bg-white border border-[#E2E5E1] rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#525C55]">
                      <time dateTime={item.date} className="font-mono tabular-nums">
                        {item.date}
                      </time>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          item.important
                            ? 'font-semibold text-[#d97706]'
                            : 'text-[#15803d] font-medium'
                        }
                      >
                        {item.important ? 'Важное уведомление' : 'Информация'}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-lg font-bold text-[#18201B] leading-snug">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm text-[#525C55] leading-relaxed">{item.content}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Интерактивное меню на сегодня */}
        <section
          id="menu"
          aria-labelledby="menu-heading"
          className="bg-white border-y border-[#E2E5E1] py-14"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E2E5E1]">
              <div>
                <h2
                  id="menu-heading"
                  className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18201B]"
                >
                  Меню на сегодня
                </h2>
                <p className="text-sm text-[#525C55] mt-1.5 max-w-2xl">
                  Отображаются только блюда, подтвержденные и опубликованные заведующей столовой.
                  Указаны точный выход порции (г) и энергетическая ценность (ккал).
                </p>
              </div>

              {/* Вкладки Завтрак / Обед */}
              <div
                role="tablist"
                aria-label="Выбор приема пищи"
                className="inline-flex items-center p-1 rounded-lg bg-[#F1F3F0] border border-[#E2E5E1] self-start"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMealType === 'breakfast'}
                  onClick={() => {
                    setActiveMealType('breakfast');
                    setActiveCategory('all');
                  }}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    activeMealType === 'breakfast'
                      ? 'bg-[#15803d] text-white shadow-xs'
                      : 'text-[#525C55] hover:text-[#18201B]'
                  }`}
                >
                  Завтрак
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMealType === 'lunch'}
                  onClick={() => {
                    setActiveMealType('lunch');
                    setActiveCategory('all');
                  }}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    activeMealType === 'lunch'
                      ? 'bg-[#15803d] text-white shadow-xs'
                      : 'text-[#525C55] hover:text-[#18201B]'
                  }`}
                >
                  Обед
                </button>
              </div>
            </div>

            {/* Фильтр по категориям блюд, поиск и скрытие позиций в стоп-листе */}
            <div className="mt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Фильтр блюд по категориям"
                className="flex flex-wrap items-center gap-2"
              >
                {CATEGORY_OPTIONS.map((cat) => {
                  const isActive = activeCategory === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setActiveCategory(cat.value)}
                      aria-pressed={isActive}
                      className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer border ${
                        isActive
                          ? 'bg-[#18201B] text-white border-[#18201B]'
                          : 'bg-white text-[#525C55] border-[#E2E5E1] hover:border-[#15803d] hover:text-[#15803d]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 sm:w-64">
                  <Search
                    className="w-4 h-4 text-[#6B726D] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    aria-label="Поиск блюда по названию, коду или составу"
                    placeholder="Поиск блюда или ингредиента..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#D4D9D2] bg-white text-sm text-[#18201B] focus:outline-none focus:border-[#15803d]"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#525C55] cursor-pointer select-none whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={hideOutOfStock}
                    onChange={(e) => setHideOutOfStock(e.target.checked)}
                    className="w-4 h-4 accent-[#15803d]"
                  />
                  <span>Только в наличии</span>
                </label>
              </div>
            </div>

            {/* Сетка карточек блюд */}
            {visibleMenuDishes.length === 0 ? (
              <div className="mt-8 rounded-xl border border-[#E2E5E1] bg-[#F6F7F5] p-10 text-center">
                <p className="text-base font-semibold text-[#18201B]">
                  По заданным условиям блюд не найдено
                </p>
                <p className="text-sm text-[#525C55] mt-1">
                  Попробуйте сбросить поиск, выбрать другую категорию или переключиться между завтраком и обедом.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('all');
                    setMenuSearch('');
                    setHideOutOfStock(false);
                  }}
                  className="mt-4 px-4 py-2 rounded-lg bg-white border border-[#D4D9D2] text-sm font-medium text-[#18201B] hover:bg-[#F1F3F0] cursor-pointer"
                >
                  Сбросить фильтры меню
                </button>
              </div>
            ) : (
              <div data-testid="public-menu-grid" className="mt-8 space-y-6">
                {(() => {
                  const photoDishes = visibleMenuDishes.filter(
                    (d) => Boolean(d.imageUrl) && !failedImages[d.id]
                  );
                  const standardDishes = visibleMenuDishes.filter(
                    (d) => !d.imageUrl || Boolean(failedImages[d.id])
                  );

                  return (
                    <>
                      {photoDishes.length > 0 && (
                        <div
                          className={`grid grid-cols-1 gap-6 ${
                            photoDishes.length >= 2 ? 'md:grid-cols-2' : 'md:grid-cols-1 max-w-2xl'
                          }`}
                        >
                          {photoDishes.map((dish) => {
                            const isExpanded = Boolean(expandedDishIds[dish.id]);
                            const recipeCount = dish.recipe?.length ?? 0;
                            const isOutOfStock =
                              dishAvailabilityMap.get(dish.id)?.canAddOne === false;
                            return (
                              <article
                                key={dish.id}
                                className={`rounded-xl border overflow-hidden grid grid-cols-1 sm:grid-cols-12 transition-colors ${
                                  isOutOfStock
                                    ? 'border-[#FECACA] bg-[#FAFBF9] opacity-85'
                                    : 'border-[#E2E5E1] bg-white hover:border-[#15803d]/50'
                                }`}
                              >
                                <div className="sm:col-span-5 aspect-[4/3] sm:aspect-auto sm:h-full sm:min-h-[210px] overflow-hidden bg-[#F1F3F0] border-b sm:border-b-0 sm:border-r border-[#E2E5E1]">
                                  <img
                                    src={dish.imageUrl}
                                    alt={dish.name}
                                    referrerPolicy="no-referrer"
                                    onError={() => handleImageError(dish.id)}
                                    className={`w-full h-full object-cover ${isOutOfStock ? 'grayscale-[45%]' : ''}`}
                                  />
                                </div>
                                <div className="sm:col-span-7 flex flex-col justify-between">
                                  <div className="p-5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525C55]">
                                      <div className="flex items-center gap-2">
                                        <span className="font-medium text-[#15803d]">
                                          {DISH_CATEGORY_LABELS[dish.category]}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">
                                          {dish.weightGrams} г
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">
                                          {dish.calories} ккал
                                        </span>
                                      </div>
                                      {isOutOfStock && (
                                        <span className="px-2 py-0.5 rounded bg-[#FEE2E2] text-[#b91c1c] text-[11px] font-semibold">
                                          Нет на раздаче
                                        </span>
                                      )}
                                    </div>
                                    <h3 className="mt-2 text-base font-bold text-[#18201B] leading-snug">
                                      {dish.name}
                                    </h3>
                                    <p className="mt-2 text-sm text-[#525C55] leading-relaxed">
                                      {dish.description}
                                    </p>

                                    {/* Кнопка «Состав» с доступным раскрывающимся списком ингредиентов */}
                                    <div className="mt-3 pt-2.5 border-t border-[#E2E5E1]/70">
                                      <button
                                        type="button"
                                        onClick={() => toggleDishComposition(dish.id)}
                                        aria-expanded={isExpanded}
                                        aria-controls={`pub-dish-comp-${dish.id}`}
                                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803d] hover:text-[#166534] cursor-pointer"
                                      >
                                        <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>
                                          Состав{recipeCount > 0 ? ` (${recipeCount})` : ''}
                                        </span>
                                        <ChevronDown
                                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                            isExpanded ? 'rotate-180' : ''
                                          }`}
                                          aria-hidden="true"
                                        />
                                      </button>
                                      {isExpanded && (
                                        <div id={`pub-dish-comp-${dish.id}`} className="mt-2">
                                          {dish.recipe && dish.recipe.length > 0 ? (
                                            <ul className="p-2.5 rounded-lg bg-[#FAFBF9] border border-[#E2E5E1] space-y-1 text-xs">
                                              {dish.recipe.map((ing) => {
                                                const wh = warehouseMap.get(ing.warehouseItemId);
                                                return (
                                                  <li
                                                    key={ing.warehouseItemId}
                                                    className="flex items-center justify-between gap-2"
                                                  >
                                                    <span className="text-[#18201B]">
                                                      {wh?.name ?? ing.warehouseItemId}
                                                    </span>
                                                    <span className="font-mono text-[#525C55] tabular-nums shrink-0">
                                                      {formatIngredientAmount(
                                                        ing.amountPerPortion,
                                                        wh?.unit ?? 'кг'
                                                      )}
                                                    </span>
                                                  </li>
                                                );
                                              })}
                                            </ul>
                                          ) : (
                                            <p className="text-xs text-[#6B726D]">
                                              Состав уточняется на линии раздачи.
                                            </p>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <div className="px-5 py-3.5 border-t border-[#E2E5E1] bg-[#FAFBF9] flex items-center justify-between">
                                    <span className="text-xs text-[#6B726D] font-mono tabular-nums">
                                      Код кассы №{dish.code}
                                    </span>
                                    <span className="text-lg font-bold text-[#18201B] font-mono tabular-nums">
                                      {formatRub(dish.price)}
                                    </span>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}

                      {standardDishes.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
                          {standardDishes.map((dish) => {
                            const isExpanded = Boolean(expandedDishIds[dish.id]);
                            const recipeCount = dish.recipe?.length ?? 0;
                            const isOutOfStock =
                              dishAvailabilityMap.get(dish.id)?.canAddOne === false;
                            return (
                              <article
                                key={dish.id}
                                className={`rounded-xl border overflow-hidden flex flex-col justify-between transition-colors ${
                                  isOutOfStock
                                    ? 'border-[#FECACA] bg-[#FAFBF9] opacity-85'
                                    : 'border-[#E2E5E1] bg-white hover:border-[#15803d]/50'
                                }`}
                              >
                                <div className="p-5">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525C55]">
                                    <div className="flex items-center gap-2">
                                      <span className="font-medium text-[#15803d]">
                                        {DISH_CATEGORY_LABELS[dish.category]}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">
                                        {dish.weightGrams} г
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">
                                        {dish.calories} ккал
                                      </span>
                                    </div>
                                    {isOutOfStock && (
                                      <span className="px-2 py-0.5 rounded bg-[#FEE2E2] text-[#b91c1c] text-[11px] font-semibold">
                                        Нет на раздаче
                                      </span>
                                    )}
                                  </div>
                                  <h3 className="mt-2 text-base font-bold text-[#18201B] leading-snug">
                                    {dish.name}
                                  </h3>
                                  <p className="mt-2 text-sm text-[#525C55] leading-relaxed">
                                    {dish.description}
                                  </p>

                                  {/* Кнопка «Состав» с доступным раскрывающимся списком ингредиентов */}
                                  <div className="mt-3 pt-2.5 border-t border-[#E2E5E1]/70">
                                    <button
                                      type="button"
                                      onClick={() => toggleDishComposition(dish.id)}
                                      aria-expanded={isExpanded}
                                      aria-controls={`pub-dish-comp-${dish.id}`}
                                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803d] hover:text-[#166534] cursor-pointer"
                                    >
                                      <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>
                                        Состав{recipeCount > 0 ? ` (${recipeCount})` : ''}
                                      </span>
                                      <ChevronDown
                                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                          isExpanded ? 'rotate-180' : ''
                                        }`}
                                        aria-hidden="true"
                                      />
                                    </button>
                                    {isExpanded && (
                                      <div id={`pub-dish-comp-${dish.id}`} className="mt-2">
                                        {dish.recipe && dish.recipe.length > 0 ? (
                                          <ul className="p-2.5 rounded-lg bg-[#FAFBF9] border border-[#E2E5E1] space-y-1 text-xs">
                                            {dish.recipe.map((ing) => {
                                              const wh = warehouseMap.get(ing.warehouseItemId);
                                              return (
                                                <li
                                                  key={ing.warehouseItemId}
                                                  className="flex items-center justify-between gap-2"
                                                >
                                                  <span className="text-[#18201B]">
                                                    {wh?.name ?? ing.warehouseItemId}
                                                  </span>
                                                  <span className="font-mono text-[#525C55] tabular-nums shrink-0">
                                                    {formatIngredientAmount(
                                                      ing.amountPerPortion,
                                                      wh?.unit ?? 'кг'
                                                    )}
                                                  </span>
                                                </li>
                                              );
                                            })}
                                          </ul>
                                        ) : (
                                          <p className="text-xs text-[#6B726D]">
                                            Состав уточняется на линии раздачи.
                                          </p>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div className="px-5 py-3.5 border-t border-[#E2E5E1] bg-[#FAFBF9] flex items-center justify-between">
                                  <span className="text-xs text-[#6B726D] font-mono tabular-nums">
                                    Код кассы №{dish.code}
                                  </span>
                                  <span className="text-lg font-bold text-[#18201B] font-mono tabular-nums">
                                    {formatRub(dish.price)}
                                  </span>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </section>

        {/* Режим работы линии раздачи и порядок обслуживания по талонам */}
        <section
          id="schedule"
          aria-labelledby="schedule-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Левая часть: расписание линии раздачи */}
            <div className="lg:col-span-7">
              <h2
                id="schedule-heading"
                className="text-2xl font-bold tracking-tight text-[#18201B]"
              >
                Режим работы линии раздачи
              </h2>
              <p className="text-sm text-[#525C55] mt-1.5">
                Обслуживание студентов, преподавателей и гостей ведется в порядке живой очереди
                через кассу с выдачей чека и отрывного талона.
              </p>

              <div className="mt-6 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] text-xs font-semibold text-[#525C55]">
                        <th className="py-3 px-4">Период</th>
                        <th className="py-3 px-4">Время</th>
                        <th className="py-3 px-4">Ассортимент и подача</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E5E1] text-sm">
                      {SERVING_SCHEDULE.map((row) => (
                        <tr key={row.id} className="hover:bg-[#FAFBF9]">
                          <td className="py-3.5 px-4 font-semibold text-[#18201B]">
                            {row.period}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-[#15803d] font-medium whitespace-nowrap">
                            {row.time}
                          </td>
                          <td className="py-3.5 px-4 text-[#525C55]">{row.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Правая часть: порядок обслуживания на кассе и льготы */}
            <div className="lg:col-span-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#15803d]" aria-hidden="true" />
                <h2 className="text-2xl font-bold tracking-tight text-[#18201B]">
                  Порядок обслуживания и льготы
                </h2>
              </div>
              <p className="text-sm text-[#525C55] mt-1.5">
                Как получить заказ по кассовому чеку с талоном, способы оплаты и социальная
                поддержка в ГАПОУ СО «БТМСХ».
              </p>

              <div className="mt-6 bg-white border border-[#E2E5E1] rounded-xl divide-y divide-[#E2E5E1]">
                {SERVICE_MEMO_ITEMS.map((item) => (
                  <div key={item.title} className="p-4 sm:p-5">
                    <h3 className="text-sm font-bold text-[#18201B]">{item.title}</h3>
                    <p className="mt-1 text-sm text-[#15803d] font-medium">{item.summary}</p>
                    <p className="mt-1 text-xs text-[#525C55] leading-relaxed">{item.details}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Форма обратной связи со строгой валидацией */}
        <section
          id="feedback"
          aria-labelledby="feedback-heading"
          className="bg-white border-t border-[#E2E5E1] py-14"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-5">
                <div className="flex items-center gap-2 text-[#15803d] mb-2">
                  <MessageSquare className="w-5 h-5" aria-hidden="true" />
                  <span className="text-sm font-semibold">Обратная связь</span>
                </div>
                <h2
                  id="feedback-heading"
                  className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18201B]"
                >
                  Отзывы и предложения по работе столовой
                </h2>
                <p className="mt-3 text-sm text-[#525C55] leading-relaxed">
                  Каждое обращение автоматически поступает в панель управления заведующей столовой
                  для рассмотрения и учета при составлении меню на следующую неделю.
                </p>

                <div className="mt-6 pt-6 border-t border-[#E2E5E1] space-y-3 text-sm text-[#525C55]">
                  <div className="flex items-center gap-2.5">
                    <Phone className="w-4 h-4 text-[#15803d] shrink-0" aria-hidden="true" />
                    <span className="tabular-nums">Телефон столовой: {settings.phone}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-[#d97706] shrink-0" aria-hidden="true" />
                    <span>{settings.address}</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <form
                  onSubmit={handleFeedbackSubmit}
                  noValidate
                  aria-label="Форма отзывов и предложений"
                  className="bg-[#FAFBF9] border border-[#E2E5E1] rounded-xl p-6 sm:p-8 space-y-5"
                >
                  {submittedSuccess && (
                    <div
                      role="status"
                      className="flex items-start gap-3 p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-sm text-[#166534]"
                    >
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">Спасибо! Ваше обращение принято.</p>
                        <p className="mt-0.5 text-xs text-[#15803d]">
                          Отзыв передан в административную панель (CMS) со статусом «Новое».
                        </p>
                      </div>
                    </div>
                  )}

                  {feedbackSubmitError && (
                    <div
                      role="alert"
                      data-testid="feedback-submit-error"
                      className="flex items-start gap-3 p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#b91c1c]"
                    >
                      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{feedbackSubmitError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="fb-author"
                        className="block text-sm font-medium text-[#18201B] mb-1.5"
                      >
                        Имя и фамилия <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        id="fb-author"
                        type="text"
                        value={authorName}
                        onChange={(e) => {
                          setAuthorName(e.target.value);
                          if (formErrors.authorName) {
                            setFormErrors((prev) => ({ ...prev, authorName: undefined }));
                          }
                        }}
                        placeholder="Например: Иванов Кирилл"
                        aria-invalid={Boolean(formErrors.authorName)}
                        aria-describedby={formErrors.authorName ? 'fb-author-err' : undefined}
                        className={`w-full px-3.5 py-2.5 rounded-lg bg-white border text-sm text-[#18201B] focus:outline-none focus:ring-2 focus:ring-[#15803d]/25 ${
                          formErrors.authorName
                            ? 'border-[#dc2626] focus:border-[#dc2626]'
                            : 'border-[#D4D9D2] focus:border-[#15803d]'
                        }`}
                      />
                      {formErrors.authorName && (
                        <p id="fb-author-err" role="alert" className="mt-1.5 text-xs text-[#dc2626]">
                          {formErrors.authorName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="fb-role"
                        className="block text-sm font-medium text-[#18201B] mb-1.5"
                      >
                        Ваш статус <span className="text-[#dc2626]">*</span>
                      </label>
                      <select
                        id="fb-role"
                        value={visitorRole}
                        onChange={(e) => {
                          setVisitorRole(e.target.value);
                          if (formErrors.visitorRole) {
                            setFormErrors((prev) => ({ ...prev, visitorRole: undefined }));
                          }
                        }}
                        aria-invalid={Boolean(formErrors.visitorRole)}
                        aria-describedby={formErrors.visitorRole ? 'fb-role-err' : undefined}
                        className={`w-full px-3.5 py-2.5 rounded-lg bg-white border text-sm text-[#18201B] focus:outline-none focus:ring-2 focus:ring-[#15803d]/25 ${
                          formErrors.visitorRole
                            ? 'border-[#dc2626] focus:border-[#dc2626]'
                            : 'border-[#D4D9D2] focus:border-[#15803d]'
                        }`}
                      >
                        <option value="">Выберите статус посетителя...</option>
                        <option value="Студент">Студент</option>
                        <option value="Преподаватель">Преподаватель</option>
                        <option value="Сотрудник техникума">Сотрудник техникума</option>
                        <option value="Родитель">Родитель / законный представитель</option>
                        <option value="Гость">Гость</option>
                      </select>
                      {formErrors.visitorRole && (
                        <p id="fb-role-err" role="alert" className="mt-1.5 text-xs text-[#dc2626]">
                          {formErrors.visitorRole}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="fb-topic"
                      className="block text-sm font-medium text-[#18201B] mb-1.5"
                    >
                      Тема обращения <span className="text-[#dc2626]">*</span>
                    </label>
                    <input
                      id="fb-topic"
                      type="text"
                      value={topic}
                      onChange={(e) => {
                        setTopic(e.target.value);
                        if (formErrors.topic) {
                          setFormErrors((prev) => ({ ...prev, topic: undefined }));
                        }
                      }}
                      placeholder="Например: Предложение по меню завтраков"
                      aria-invalid={Boolean(formErrors.topic)}
                      aria-describedby={formErrors.topic ? 'fb-topic-err' : undefined}
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-white border text-sm text-[#18201B] focus:outline-none focus:ring-2 focus:ring-[#15803d]/25 ${
                        formErrors.topic
                          ? 'border-[#dc2626] focus:border-[#dc2626]'
                          : 'border-[#D4D9D2] focus:border-[#15803d]'
                      }`}
                    />
                    {formErrors.topic && (
                      <p id="fb-topic-err" role="alert" className="mt-1.5 text-xs text-[#dc2626]">
                        {formErrors.topic}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="fb-message"
                      className="block text-sm font-medium text-[#18201B] mb-1.5"
                    >
                      Текст сообщения <span className="text-[#dc2626]">*</span>
                    </label>
                    <textarea
                      id="fb-message"
                      rows={4}
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        if (formErrors.message) {
                          setFormErrors((prev) => ({ ...prev, message: undefined }));
                        }
                      }}
                      placeholder="Напишите ваш отзыв, пожелание или замечание (минимум 10 символов)..."
                      aria-invalid={Boolean(formErrors.message)}
                      aria-describedby={formErrors.message ? 'fb-message-err' : undefined}
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-white border text-sm text-[#18201B] focus:outline-none focus:ring-2 focus:ring-[#15803d]/25 resize-y ${
                        formErrors.message
                          ? 'border-[#dc2626] focus:border-[#dc2626]'
                          : 'border-[#D4D9D2] focus:border-[#15803d]'
                      }`}
                    />
                    <div className="mt-1 flex items-center justify-between gap-4">
                      {formErrors.message ? (
                        <p id="fb-message-err" role="alert" className="text-xs text-[#dc2626]">
                          {formErrors.message}
                        </p>
                      ) : (
                        <span className="text-xs text-[#6B726D]">Минимум 10 символов</span>
                      )}
                      <span className="text-xs text-[#6B726D] font-mono tabular-nums">
                        {message.trim().length} / 1000
                      </span>
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-end">
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-sm font-medium transition-colors cursor-pointer"
                    >
                      Отправить обращение
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Подвал сайта */}
      <footer className="bg-[#18201B] text-[#D1D8D3] py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="text-base font-bold text-white">{settings.organizationName}</p>
            <p className="text-xs text-[#9BA69E] mt-1">
              {settings.address} · {settings.phone}
            </p>
          </div>
          <div className="text-xs text-[#9BA69E] flex flex-wrap items-center gap-4">
            <span>{settings.workingHoursWeekdays}</span>
            <span aria-hidden="true">·</span>
            <span>{settings.workingHoursSaturday}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              className="text-white hover:underline cursor-pointer"
            >
              {currentUser ? 'Панель управления (CMS)' : 'Вход для сотрудников'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
