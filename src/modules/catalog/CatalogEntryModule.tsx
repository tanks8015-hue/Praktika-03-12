import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  PackagePlus,
  Plus,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  DISH_CATEGORY_LABELS,
  MEAL_TYPE_LABELS,
  WAREHOUSE_CATEGORIES,
  WAREHOUSE_UNITS,
} from '../../data/seedData';
import { useCanteen } from '../../store/CanteenContext';
import type {
  Dish,
  DishCategory,
  MealType,
  RecipeIngredient,
  WarehouseCategory,
  WarehouseUnit,
} from '../../types/canteen';
import {
  formatRub,
  getStockStatus,
  getStockStatusLabel,
  validateDishForm,
  validateNewWarehouseItemForm,
  type DishValidationErrors,
  type NewWarehouseItemValidationErrors,
} from '../../utils/canteenLogic';

type CatalogTab = 'dish_add' | 'warehouse_add';

const PRESET_DISH_IMAGES: Array<{ label: string; url: string }> = [
  { label: 'Без фото', url: '' },
  { label: 'Борщ', url: '/src/assets/images/dish_borscht_lunch_1795423894790.jpg' },
  { label: 'Суп-лапша', url: '/src/assets/images/dish_noodle_soup_1796288597065.jpg' },
  { label: 'Котлета', url: '/src/assets/images/dish_cutlet_buckwheat_1795423894208.jpg' },
  { label: 'Куриное филе', url: '/src/assets/images/dish_chicken_cheese_1796288597765.jpg' },
  { label: 'Гречка', url: '/src/assets/images/dish_buckwheat_side_1796288598442.jpg' },
  { label: 'Пюре', url: '/src/assets/images/dish_mashed_potato_1796288598779.jpg' },
  { label: 'Компот', url: '/src/assets/images/dish_compote_drink_1796288600474.jpg' },
  { label: 'Каша', url: '/src/assets/images/dish_breakfast_porridge_1795423894145.jpg' },
  { label: 'Запеканка', url: '/src/assets/images/dish_cottage_casserole_1796288602046.jpg' },
];

interface CatalogEntryModuleProps {
  initialEditDishId?: string | null;
  onClearInitialEditDish?: () => void;
}

/**
 * Единый модуль «Ввод блюд и продуктов на склад».
 * 1) Ввод и редактирование блюд меню/кассы с уникальным кодом, фото и техкартой
 *    (привязка ингредиентов склада для автосписания при продаже).
 * 2) Ввод новой номенклатуры продуктов на склад с первичным оприходованием.
 */
export const CatalogEntryModule: React.FC<CatalogEntryModuleProps> = ({
  initialEditDishId,
  onClearInitialEditDish,
}) => {
  const {
    state,
    currentUser,
    saveDish,
    toggleDishPublished,
    deleteDish,
    addWarehouseItem,
  } = useCanteen();

  const isStorekeeperOnly = currentUser?.role === 'storekeeper';
  const [activeTab, setActiveTab] = useState<CatalogTab>(
    isStorekeeperOnly ? 'warehouse_add' : 'dish_add'
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteDishId, setConfirmDeleteDishId] = useState<string | null>(null);

  // --- Форма добавления / редактирования блюда + техкарта ---
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishCode, setDishCode] = useState('');
  const [dishName, setDishName] = useState('');
  const [dishMealType, setDishMealType] = useState<MealType>('lunch');
  const [dishCategory, setDishCategory] = useState<DishCategory>('second');
  const [dishPrice, setDishPrice] = useState('');
  const [dishWeight, setDishWeight] = useState('');
  const [dishCalories, setDishCalories] = useState('');
  const [dishDesc, setDishDesc] = useState('');
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [dishPublished, setDishPublished] = useState(true);
  const [dishRecipe, setDishRecipe] = useState<RecipeIngredient[]>([]);
  const [recipeWarehouseId, setRecipeWarehouseId] = useState<string>(
    state.warehouse[0]?.id ?? ''
  );
  const [recipeAmountStr, setRecipeAmountStr] = useState('0.1');
  const [recipeError, setRecipeError] = useState<string | null>(null);
  const [dishErrors, setDishErrors] = useState<DishValidationErrors>({});

  // --- Форма добавления нового продукта на склад ---
  const [whName, setWhName] = useState('');
  const [whCategory, setWhCategory] = useState<WarehouseCategory>('Овощи');
  const [whUnit, setWhUnit] = useState<WarehouseUnit>('кг');
  const [whQtyStr, setWhQtyStr] = useState('');
  const [whThresholdStr, setWhThresholdStr] = useState('');
  const [whPriceStr, setWhPriceStr] = useState('');
  const [whSupplierNote, setWhSupplierNote] = useState('');
  const [whErrors, setWhErrors] = useState<NewWarehouseItemValidationErrors>({});

  const warehouseMap = useMemo(
    () => new Map(state.warehouse.map((w) => [w.id, w])),
    [state.warehouse]
  );

  // Синхронизация выбранного продукта техкарты при обновлении номенклатуры склада
  useEffect(() => {
    if (!recipeWarehouseId || !state.warehouse.some((w) => w.id === recipeWarehouseId)) {
      setRecipeWarehouseId(state.warehouse[0]?.id ?? '');
    }
  }, [recipeWarehouseId, state.warehouse]);

  const resetDishForm = () => {
    setEditingDishId(null);
    setDishCode('');
    setDishName('');
    setDishMealType('lunch');
    setDishCategory('second');
    setDishPrice('');
    setDishWeight('');
    setDishCalories('');
    setDishDesc('');
    setDishImageUrl('');
    setDishPublished(true);
    setDishRecipe([]);
    setRecipeError(null);
    setDishErrors({});
  };

  const handleEditDish = (dish: Dish) => {
    setActiveTab('dish_add');
    setEditingDishId(dish.id);
    setDishCode(dish.code);
    setDishName(dish.name);
    setDishMealType(dish.mealType);
    setDishCategory(dish.category);
    setDishPrice(String(dish.price));
    setDishWeight(String(dish.weightGrams));
    setDishCalories(String(dish.calories));
    setDishDesc(dish.description);
    setDishImageUrl(dish.imageUrl ?? '');
    setDishPublished(dish.published);
    setDishRecipe(dish.recipe ? [...dish.recipe] : []);
    setRecipeError(null);
    setDishErrors({});
    setNotice(null);
    setActionError(null);
  };

  // Автооткрытие блюда на редактирование при переходе из CMS
  useEffect(() => {
    if (!initialEditDishId || isStorekeeperOnly) return;
    const found = state.dishes.find((d) => d.id === initialEditDishId);
    if (found) {
      handleEditDish(found);
    }
    onClearInitialEditDish?.();
  }, [initialEditDishId, isStorekeeperOnly, onClearInitialEditDish, state.dishes]);

  const handleAddRecipeIngredient = () => {
    const parsed = Number(recipeAmountStr.replace(',', '.'));
    if (!recipeWarehouseId) {
      setRecipeError('Выберите продукт со склада.');
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setRecipeError('Укажите положительную норму расхода на 1 порцию (например, 0.005 или 0.1).');
      return;
    }
    setRecipeError(null);

    const rounded = Math.round(parsed * 1000) / 1000;
    setDishRecipe((prev) => {
      const exists = prev.find((r) => r.warehouseItemId === recipeWarehouseId);
      if (exists) {
        return prev.map((r) =>
          r.warehouseItemId === recipeWarehouseId
            ? { ...r, amountPerPortion: Math.round((r.amountPerPortion + rounded) * 1000) / 1000 }
            : r
        );
      }
      return [...prev, { warehouseItemId: recipeWarehouseId, amountPerPortion: rounded }];
    });
  };

  const handleRemoveRecipeIngredient = (warehouseItemId: string) => {
    setDishRecipe((prev) => prev.filter((r) => r.warehouseItemId !== warehouseItemId));
  };

  const handleDishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);

    const errors = validateDishForm(
      {
        code: dishCode,
        name: dishName,
        mealType: dishMealType,
        category: dishCategory,
        priceStr: dishPrice,
        weightStr: dishWeight,
        caloriesStr: dishCalories,
        description: dishDesc,
        imageUrl: dishImageUrl,
      },
      state.dishes,
      editingDishId
    );
    if (Object.keys(errors).length > 0) {
      setDishErrors(errors);
      setNotice(null);
      return;
    }

    const res = saveDish({
      id: editingDishId ?? undefined,
      code: dishCode.trim(),
      name: dishName.trim(),
      mealType: dishMealType,
      category: dishCategory,
      price: Number(dishPrice),
      weightGrams: Number(dishWeight),
      calories: Number(dishCalories),
      description: dishDesc.trim(),
      published: dishPublished,
      imageUrl: dishImageUrl.trim() || undefined,
      recipe: dishRecipe.length > 0 ? dishRecipe : undefined,
    });

    if (!res.ok) {
      setActionError(res.error ?? 'Не удалось сохранить блюдо.');
      setNotice(null);
      return;
    }

    setNotice(
      editingDishId
        ? `Блюдо «${dishName.trim()}» обновлено и синхронизировано с кассой и сайтом.`
        : `Новое блюдо [#${dishCode.trim()}] «${dishName.trim()}» добавлено в меню и кассу.`
    );
    resetDishForm();
  };

  const handleConfirmDeleteDish = (dish: Dish) => {
    const res = deleteDish(dish.id);
    setConfirmDeleteDishId(null);
    if (res.ok) {
      setNotice(`Блюдо «${dish.name}» удалено из каталога.`);
      if (editingDishId === dish.id) resetDishForm();
    } else {
      setActionError(res.error ?? 'Не удалось удалить блюдо.');
    }
  };

  const handleWarehouseItemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const errors = validateNewWarehouseItemForm(
      {
        name: whName,
        quantityStr: whQtyStr,
        minThresholdStr: whThresholdStr,
        pricePerUnitStr: whPriceStr,
      },
      state.warehouse
    );
    if (Object.keys(errors).length > 0) {
      setWhErrors(errors);
      setNotice(null);
      return;
    }

    const res = addWarehouseItem({
      name: whName.trim(),
      category: whCategory,
      unit: whUnit,
      quantity: Number(whQtyStr.replace(',', '.')),
      minThreshold: Number(whThresholdStr.replace(',', '.')),
      pricePerUnit: Number(whPriceStr.replace(',', '.')),
      supplierNote: whSupplierNote.trim() || undefined,
    });

    if (!res.ok) {
      setWhErrors({ name: res.error });
      return;
    }

    setNotice(
      `Продукт «${whName.trim()}» (${whQtyStr} ${whUnit}) добавлен на склад и зафиксирован в журнале прихода.`
    );
    setWhName('');
    setWhQtyStr('');
    setWhThresholdStr('');
    setWhPriceStr('');
    setWhSupplierNote('');
    setWhErrors({});
  };

  return (
    <div className="space-y-6">
      {/* Переключатель вкладок модуля */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Режим ввода номенклатуры"
          className="inline-flex flex-wrap gap-1.5"
        >
          {!isStorekeeperOnly && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'dish_add'}
              onClick={() => {
                setActiveTab('dish_add');
                setNotice(null);
                setActionError(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeTab === 'dish_add'
                  ? 'bg-[#15803d] text-white'
                  : 'bg-[#F6F7F5] text-[#525C55] hover:text-[#18201B]'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
              <span>Добавить блюдо (меню и касса)</span>
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'warehouse_add'}
            onClick={() => {
              setActiveTab('warehouse_add');
              setNotice(null);
              setActionError(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'warehouse_add'
                ? 'bg-[#15803d] text-white'
                : 'bg-[#F6F7F5] text-[#525C55] hover:text-[#18201B]'
            }`}
          >
            <PackagePlus className="w-4 h-4" aria-hidden="true" />
            <span>Добавить продукт на склад</span>
          </button>
        </div>

        <div className="text-xs text-[#525C55] font-mono tabular-nums">
          Блюд в меню: {state.dishes.length} · Позиций на складе: {state.warehouse.length}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-sm text-[#166534]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#b91c1c]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* === ВКЛАДКА 1: ДОБАВЛЕНИЕ БЛЮДА + ТЕХКАРТА === */}
      {activeTab === 'dish_add' && !isStorekeeperOnly && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Форма добавления блюда */}
          <div className="xl:col-span-5 bg-white border border-[#E2E5E1] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#18201B]">
                  {editingDishId ? 'Редактирование блюда' : 'Новое блюдо в меню и кассу'}
                </h2>
                <p className="text-xs text-[#525C55] mt-0.5">
                  Единая точка управления: синхронизируется с сайтом, кассой и списанием склада
                </p>
              </div>
              {editingDishId && (
                <button
                  type="button"
                  onClick={resetDishForm}
                  className="text-xs text-[#525C55] hover:text-[#18201B] underline cursor-pointer"
                >
                  Отмена
                </button>
              )}
            </div>

            <form onSubmit={handleDishSubmit} noValidate className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="cat-dish-code" className="block text-xs font-semibold mb-1">
                    Код кассы <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="cat-dish-code"
                    type="text"
                    value={dishCode}
                    onChange={(e) => {
                      setDishCode(e.target.value);
                      setDishErrors((p) => ({ ...p, code: undefined }));
                    }}
                    placeholder="209"
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums focus:outline-none ${
                      dishErrors.code
                        ? 'border-[#dc2626]'
                        : 'border-[#D4D9D2] focus:border-[#15803d]'
                    }`}
                  />
                  {dishErrors.code && (
                    <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                      {dishErrors.code}
                    </p>
                  )}
                </div>

                <div className="col-span-2">
                  <label htmlFor="cat-dish-name" className="block text-xs font-semibold mb-1">
                    Название блюда <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="cat-dish-name"
                    type="text"
                    value={dishName}
                    onChange={(e) => {
                      setDishName(e.target.value);
                      setDishErrors((p) => ({ ...p, name: undefined }));
                    }}
                    placeholder="Например: Плов с говядиной"
                    className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none ${
                      dishErrors.name
                        ? 'border-[#dc2626]'
                        : 'border-[#D4D9D2] focus:border-[#15803d]'
                    }`}
                  />
                  {dishErrors.name && (
                    <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                      {dishErrors.name}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cat-dish-meal" className="block text-xs font-semibold mb-1">
                    Прием пищи
                  </label>
                  <select
                    id="cat-dish-meal"
                    value={dishMealType}
                    onChange={(e) => setDishMealType(e.target.value as MealType)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-sm"
                  >
                    <option value="breakfast">Завтрак</option>
                    <option value="lunch">Обед</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cat-dish-cat" className="block text-xs font-semibold mb-1">
                    Категория
                  </label>
                  <select
                    id="cat-dish-cat"
                    value={dishCategory}
                    onChange={(e) => setDishCategory(e.target.value as DishCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-sm"
                  >
                    {(Object.entries(DISH_CATEGORY_LABELS) as Array<[DishCategory, string]>).map(
                      ([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="cat-dish-price" className="block text-xs font-semibold mb-1">
                    Цена (₽) <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="cat-dish-price"
                    type="number"
                    min="1"
                    value={dishPrice}
                    onChange={(e) => {
                      setDishPrice(e.target.value);
                      setDishErrors((p) => ({ ...p, priceStr: undefined }));
                    }}
                    placeholder="95"
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                      dishErrors.priceStr ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {dishErrors.priceStr && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {dishErrors.priceStr}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="cat-dish-weight" className="block text-xs font-semibold mb-1">
                    Вес (г) <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="cat-dish-weight"
                    type="number"
                    min="10"
                    value={dishWeight}
                    onChange={(e) => {
                      setDishWeight(e.target.value);
                      setDishErrors((p) => ({ ...p, weightStr: undefined }));
                    }}
                    placeholder="220"
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                      dishErrors.weightStr ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {dishErrors.weightStr && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {dishErrors.weightStr}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="cat-dish-kcal" className="block text-xs font-semibold mb-1">
                    Ккал <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="cat-dish-kcal"
                    type="number"
                    min="0"
                    value={dishCalories}
                    onChange={(e) => {
                      setDishCalories(e.target.value);
                      setDishErrors((p) => ({ ...p, caloriesStr: undefined }));
                    }}
                    placeholder="340"
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                      dishErrors.caloriesStr ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {dishErrors.caloriesStr && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {dishErrors.caloriesStr}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="cat-dish-desc" className="block text-xs font-semibold mb-1">
                  Описание блюда <span className="text-[#dc2626]">*</span>
                </label>
                <textarea
                  id="cat-dish-desc"
                  rows={2}
                  value={dishDesc}
                  onChange={(e) => {
                    setDishDesc(e.target.value);
                    setDishErrors((p) => ({ ...p, description: undefined }));
                  }}
                  placeholder="Состав и особенности приготовления..."
                  className={`w-full px-3 py-2 rounded-lg border text-sm ${
                    dishErrors.description ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                  }`}
                />
                {dishErrors.description && (
                  <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                    {dishErrors.description}
                  </p>
                )}
              </div>

              {/* Фотография блюда (необязательно, с готовыми пресетами) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cat-dish-image"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18201B]"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#15803d]" aria-hidden="true" />
                  <span>Фото блюда (URL или пресет, необязательно)</span>
                </label>
                <input
                  id="cat-dish-image"
                  type="text"
                  value={dishImageUrl}
                  onChange={(e) => {
                    setDishImageUrl(e.target.value);
                    setDishErrors((p) => ({ ...p, imageUrl: undefined }));
                  }}
                  placeholder="/src/assets/images/... или https://..."
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs font-mono focus:outline-none ${
                    dishErrors.imageUrl
                      ? 'border-[#dc2626]'
                      : 'border-[#D4D9D2] focus:border-[#15803d]'
                  }`}
                />
                {dishErrors.imageUrl && (
                  <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                    {dishErrors.imageUrl}
                  </p>
                )}
                <div className="flex flex-wrap gap-1">
                  {PRESET_DISH_IMAGES.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setDishImageUrl(preset.url);
                        setDishErrors((p) => ({ ...p, imageUrl: undefined }));
                      }}
                      className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                        dishImageUrl === preset.url
                          ? 'bg-[#F0FDF4] border-[#15803d] text-[#15803d] font-semibold'
                          : 'bg-[#FAFBF9] border-[#E2E5E1] text-[#525C55] hover:border-[#15803d]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Конструктор технологической карты (привязка ингредиентов склада) */}
              <div className="p-3.5 rounded-lg bg-[#FAFBF9] border border-[#E2E5E1] space-y-2.5">
                <p className="text-xs font-semibold text-[#18201B]">
                  Техкарта (автосписание со склада на 1 порцию)
                </p>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <select
                    value={recipeWarehouseId}
                    onChange={(e) => {
                      setRecipeWarehouseId(e.target.value);
                      setRecipeError(null);
                    }}
                    aria-label="Выбор продукта со склада для техкарты"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-[#D4D9D2] bg-white text-xs"
                  >
                    {state.warehouse.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={recipeAmountStr}
                    onChange={(e) => {
                      setRecipeAmountStr(e.target.value);
                      setRecipeError(null);
                    }}
                    aria-label="Норма расхода на порцию"
                    className="w-24 px-2 py-1.5 rounded-md border border-[#D4D9D2] bg-white text-xs font-mono tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleAddRecipeIngredient}
                    className="px-2.5 py-1.5 rounded-md bg-white border border-[#15803d] text-[#15803d] hover:bg-[#F0FDF4] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    + В состав
                  </button>
                </div>
                {recipeError && (
                  <p role="alert" className="text-[11px] text-[#dc2626]">
                    {recipeError}
                  </p>
                )}

                {dishRecipe.length > 0 && (
                  <ul className="divide-y divide-[#E2E5E1] text-xs bg-white rounded-md border border-[#E2E5E1]">
                    {dishRecipe.map((row) => {
                      const wh = warehouseMap.get(row.warehouseItemId);
                      return (
                        <li
                          key={row.warehouseItemId}
                          className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{wh?.name ?? row.warehouseItemId}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono tabular-nums font-semibold">
                              {row.amountPerPortion} {wh?.unit ?? ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveRecipeIngredient(row.warehouseItemId)}
                              aria-label="Удалить ингредиент из техкарты"
                              className="text-[#b91c1c] hover:underline cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#18201B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishPublished}
                  onChange={(e) => setDishPublished(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#15803d]"
                />
                <span>Опубликовать на сайте и в кассе сразу</span>
              </label>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{editingDishId ? 'Сохранить блюдо' : 'Добавить блюдо в меню'}</span>
              </button>
            </form>
          </div>

          {/* Текущий каталог блюд */}
          <div className="xl:col-span-7 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E5E1] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#18201B]">Каталог блюд (меню и касса)</h3>
              <span className="text-xs font-mono tabular-nums text-[#525C55]">
                Всего: {state.dishes.length}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] text-xs font-semibold text-[#525C55]">
                    <th className="py-2.5 px-4">Код / Блюдо</th>
                    <th className="py-2.5 px-4">Категория</th>
                    <th className="py-2.5 px-4 text-right">Цена</th>
                    <th className="py-2.5 px-4 text-center">Техкарта</th>
                    <th className="py-2.5 px-4 text-right">Действия</th>
                  </tr>
                </thead>
                <tbody data-testid="catalog-dishes-tbody" className="divide-y divide-[#E2E5E1]">
                  {state.dishes.map((dish) => (
                    <tr key={dish.id} className="hover:bg-[#FAFBF9]">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#18201B]">
                          <span className="font-mono text-xs text-[#15803d] mr-1.5">
                            #{dish.code}
                          </span>
                          {dish.name}
                        </p>
                        <p className="text-[11px] text-[#6B726D] tabular-nums">
                          {MEAL_TYPE_LABELS[dish.mealType]} · {dish.weightGrams} г · {dish.calories}{' '}
                          ккал
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#525C55] whitespace-nowrap">
                        {DISH_CATEGORY_LABELS[dish.category]}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {formatRub(dish.price)}
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono text-xs whitespace-nowrap">
                        {dish.recipe?.length ? (
                          <span className="text-[#15803d] font-medium">
                            {dish.recipe.length} ингр.
                          </span>
                        ) : (
                          <span className="text-[#d97706]">Без техкарты</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {confirmDeleteDishId === dish.id ? (
                          <div className="inline-flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-md px-1.5 py-0.5">
                            <span className="text-[11px] font-medium text-[#b91c1c]">Удалить?</span>
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteDish(dish)}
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
                            <button
                              type="button"
                              onClick={() => {
                                const res = toggleDishPublished(dish.id);
                                if (!res.ok) {
                                  setActionError(res.error ?? 'Не удалось изменить статус блюда.');
                                } else {
                                  setActionError(null);
                                }
                              }}
                              title={dish.published ? 'Скрыть из меню' : 'Опубликовать'}
                              aria-label={`${
                                dish.published ? 'Скрыть из меню' : 'Опубликовать'
                              }: ${dish.name}`}
                              className={`p-1.5 rounded-md border cursor-pointer ${
                                dish.published
                                  ? 'border-[#BBF7D0] text-[#15803d] bg-[#F0FDF4]'
                                  : 'border-[#D4D9D2] text-[#6B726D]'
                              }`}
                            >
                              {dish.published ? (
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditDish(dish)}
                              aria-label={`Редактировать: ${dish.name}`}
                              className="p-1.5 rounded-md border border-[#D4D9D2] text-[#525C55] hover:text-[#15803d] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDishId(dish.id)}
                              aria-label={`Удалить: ${dish.name}`}
                              className="p-1.5 rounded-md border border-[#FECACA] text-[#b91c1c] hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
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
        </div>
      )}

      {/* === ВКЛАДКА 2: ДОБАВЛЕНИЕ НОВОГО ПРОДУКТА НА СКЛАД === */}
      {activeTab === 'warehouse_add' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Форма ввода нового продукта */}
          <div className="xl:col-span-5 bg-white border border-[#E2E5E1] rounded-xl p-5">
            <h2 className="text-base font-bold text-[#18201B]">
              Новая позиция продукта на склад
            </h2>
            <p className="text-xs text-[#525C55] mt-0.5 mb-4">
              Добавляет новую номенклатуру на склад, формирует первичный приход и позволяет
              использовать продукт в техкартах блюд
            </p>

            <form onSubmit={handleWarehouseItemSubmit} noValidate className="space-y-3.5">
              <div>
                <label htmlFor="new-wh-name" className="block text-xs font-semibold mb-1">
                  Наименование продукта <span className="text-[#dc2626]">*</span>
                </label>
                <input
                  id="new-wh-name"
                  type="text"
                  value={whName}
                  onChange={(e) => {
                    setWhName(e.target.value);
                    setWhErrors((p) => ({ ...p, name: undefined }));
                  }}
                  placeholder="Например: Масло подсолнечное рафинированное"
                  className={`w-full px-3 py-2 rounded-lg border text-sm focus:outline-none ${
                    whErrors.name
                      ? 'border-[#dc2626]'
                      : 'border-[#D4D9D2] focus:border-[#15803d]'
                  }`}
                />
                {whErrors.name && (
                  <p role="alert" className="mt-1 text-xs text-[#dc2626]">
                    {whErrors.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-wh-cat" className="block text-xs font-semibold mb-1">
                    Категория склада
                  </label>
                  <select
                    id="new-wh-cat"
                    value={whCategory}
                    onChange={(e) => setWhCategory(e.target.value as WarehouseCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-sm"
                  >
                    {WAREHOUSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="new-wh-unit" className="block text-xs font-semibold mb-1">
                    Единица измерения
                  </label>
                  <select
                    id="new-wh-unit"
                    value={whUnit}
                    onChange={(e) => setWhUnit(e.target.value as WarehouseUnit)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] bg-white text-sm"
                  >
                    {WAREHOUSE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="new-wh-qty" className="block text-xs font-semibold mb-1">
                    Начальный ост. <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="new-wh-qty"
                    type="number"
                    step="0.001"
                    min="0"
                    value={whQtyStr}
                    onChange={(e) => {
                      setWhQtyStr(e.target.value);
                      setWhErrors((p) => ({ ...p, quantityStr: undefined }));
                    }}
                    placeholder="12"
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                      whErrors.quantityStr ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {whErrors.quantityStr && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {whErrors.quantityStr}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="new-wh-min" className="block text-xs font-semibold mb-1">
                    Мин. порог <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="new-wh-min"
                    type="number"
                    step="0.001"
                    min="0"
                    value={whThresholdStr}
                    onChange={(e) => {
                      setWhThresholdStr(e.target.value);
                      setWhErrors((p) => ({ ...p, minThresholdStr: undefined }));
                    }}
                    placeholder="4"
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                      whErrors.minThresholdStr ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {whErrors.minThresholdStr && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {whErrors.minThresholdStr}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="new-wh-price" className="block text-xs font-semibold mb-1">
                    Цена / ед. (₽) <span className="text-[#dc2626]">*</span>
                  </label>
                  <input
                    id="new-wh-price"
                    type="number"
                    step="1"
                    min="1"
                    value={whPriceStr}
                    onChange={(e) => {
                      setWhPriceStr(e.target.value);
                      setWhErrors((p) => ({ ...p, pricePerUnitStr: undefined }));
                    }}
                    placeholder="620"
                    className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                      whErrors.pricePerUnitStr ? 'border-[#dc2626]' : 'border-[#D4D9D2]'
                    }`}
                  />
                  {whErrors.pricePerUnitStr && (
                    <p role="alert" className="mt-1 text-[11px] text-[#dc2626]">
                      {whErrors.pricePerUnitStr}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="new-wh-note" className="block text-xs font-semibold mb-1">
                  Поставщик / номер накладной (необязательно)
                </label>
                <input
                  id="new-wh-note"
                  type="text"
                  value={whSupplierNote}
                  onChange={(e) => setWhSupplierNote(e.target.value)}
                  placeholder="Например: Накладная №512 (ООО «БалашовМолПром»)"
                  className="w-full px-3 py-2 rounded-lg border border-[#D4D9D2] text-sm focus:outline-none focus:border-[#15803d]"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" aria-hidden="true" />
                <span>Добавить продукт на склад</span>
              </button>
            </form>
          </div>

          {/* Текущая номенклатура склада */}
          <div className="xl:col-span-7 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E5E1] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#18201B]">Номенклатура склада продуктов</h3>
              <span className="text-xs font-mono tabular-nums text-[#525C55]">
                Позиций: {state.warehouse.length}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E5E1] bg-[#FAFBF9] text-xs font-semibold text-[#525C55]">
                    <th className="py-2.5 px-4">Продукт</th>
                    <th className="py-2.5 px-4">Категория</th>
                    <th className="py-2.5 px-4 text-right">Остаток</th>
                    <th className="py-2.5 px-4 text-right">Цена</th>
                    <th className="py-2.5 px-4">Статус</th>
                  </tr>
                </thead>
                <tbody data-testid="catalog-warehouse-tbody" className="divide-y divide-[#E2E5E1]">
                  {state.warehouse.map((item) => {
                    const status = getStockStatus(item.quantity, item.minThreshold);
                    return (
                      <tr key={item.id} className="hover:bg-[#FAFBF9]">
                        <td className="py-2.5 px-4 font-medium text-[#18201B]">{item.name}</td>
                        <td className="py-2.5 px-4 text-xs text-[#525C55]">{item.category}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs text-[#525C55] tabular-nums whitespace-nowrap">
                          {formatRub(item.pricePerUnit)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              status === 'ok'
                                ? 'text-[#15803d]'
                                : status === 'low'
                                  ? 'text-[#d97706]'
                                  : 'text-[#dc2626]'
                            }`}
                          >
                            {getStockStatusLabel(status)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
