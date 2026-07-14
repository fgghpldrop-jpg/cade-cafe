'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/utils';
import { Modal } from '@/components/ui/modal';
import { Btn, Field, Input, Select, Textarea, Tabs } from '@/components/ui/form';
import { ImageUpload } from '@/components/ui/image-upload';

type ProductType = 'DISH' | 'PRODUCT' | 'SEMI_FINISHED' | 'INGREDIENT';

interface Product {
  id: string;
  name: string;
  description?: string | null;
  barcode?: string | null;
  type: ProductType;
  unit: string;
  costPrice: number;
  imageUrl?: string | null;
  isActive: boolean;
  category?: { id: string; name: string } | null;
  prices: { price: number; outletId?: string | null }[];
  recipe?: {
    items: { ingredientId: string; quantity: number; unit: string; ingredient: { id: string; name: string } }[];
  } | null;
  modifierLinks?: { group: { id: string; name: string } }[];
}

interface Category {
  id: string;
  name: string;
  parentId?: string | null;
  children?: { id: string; name: string }[];
  _count?: { products: number };
}

interface ModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  modifiers: { id: string; name: string; price: number }[];
}

const TABS = [
  { id: 'products', label: 'Товары' },
  { id: 'categories', label: 'Категории' },
  { id: 'recipes', label: 'Техкарты' },
  { id: 'modifiers', label: 'Модификаторы' },
];

const PRODUCT_TYPES: { value: ProductType; label: string }[] = [
  { value: 'DISH', label: 'Блюдо' },
  { value: 'PRODUCT', label: 'Товар' },
  { value: 'SEMI_FINISHED', label: 'Полуфабрикат' },
  { value: 'INGREDIENT', label: 'Ингредиент' },
];

const UNITS = ['шт', 'г', 'кг', 'л', 'мл', 'порц'];

const emptyProductForm = () => ({
  name: '',
  type: 'DISH' as ProductType,
  categoryId: '',
  price: '',
  unit: 'шт',
  barcode: '',
  description: '',
  imageUrl: '',
});

const emptyCategoryForm = () => ({
  name: '',
  parentId: '',
});

const emptyModifierForm = () => ({
  name: '',
  minSelect: '0',
  maxSelect: '1',
  isRequired: false,
  modifiers: [{ name: '', price: '' }],
});

function productTypeLabel(type: string) {
  return PRODUCT_TYPES.find((t) => t.value === type)?.label ?? type;
}

export default function CatalogPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState('products');

  const { data: products } = useQuery({
    queryKey: ['products'],
    queryFn: () => api<Product[]>('/catalog/products'),
  });

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api<Category[]>('/catalog/categories'),
  });

  const { data: modifierGroups } = useQuery({
    queryKey: ['modifier-groups'],
    queryFn: () => api<ModifierGroup[]>('/catalog/modifier-groups'),
  });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Каталог</h1>
      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'products' && (
        <ProductsTab products={products} categories={categories} qc={qc} />
      )}
      {tab === 'categories' && (
        <CategoriesTab categories={categories} qc={qc} />
      )}
      {tab === 'recipes' && (
        <RecipesTab products={products} qc={qc} />
      )}
      {tab === 'modifiers' && (
        <ModifiersTab
          products={products}
          modifierGroups={modifierGroups}
          qc={qc}
        />
      )}
    </div>
  );
}

function ProductsTab({
  products,
  categories,
  qc,
}: {
  products?: Product[];
  categories?: Category[];
  qc: ReturnType<typeof useQueryClient>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyProductForm());

  const openCreate = () => {
    setEditing(null);
    setForm(emptyProductForm());
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      type: p.type,
      categoryId: p.category?.id ?? '',
      price: String(p.prices[0]?.price ?? 0),
      unit: p.unit,
      barcode: p.barcode ?? '',
      description: p.description ?? '',
      imageUrl: p.imageUrl ?? '',
    });
    setModalOpen(true);
  };

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name,
        type: form.type,
        categoryId: form.categoryId || undefined,
        price: parseFloat(form.price) || 0,
        unit: form.unit,
        barcode: form.barcode || undefined,
        description: form.description || undefined,
        imageUrl: form.imageUrl || undefined,
      };
      if (editing) {
        return api(`/catalog/products/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      }
      return api('/catalog/products', { method: 'POST', body: JSON.stringify(body) });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] });
      setModalOpen(false);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/catalog/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['products'] }),
  });

  const activeProducts = products?.filter((p) => p.isActive) ?? [];

  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <p className="text-sm text-slate-500">{activeProducts.length} позиций</p>
        <Btn onClick={openCreate}>
          <span className="flex items-center gap-1">
            <Plus size={16} /> Товар
          </span>
        </Btn>
      </div>

      <div className="bg-white border rounded-xl overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left p-4">Название</th>
              <th className="text-left p-4">Категория</th>
              <th className="text-left p-4">Тип</th>
              <th className="text-left p-4">Состав / КБЖУ</th>
              <th className="text-right p-4">Себестоимость</th>
              <th className="text-right p-4">Цена</th>
              <th className="p-4 w-24" />
            </tr>
          </thead>
          <tbody>
            {activeProducts.length === 0 && (
              <tr>
                <td colSpan={7} className="p-4 text-slate-500">
                  Товаров пока нет
                </td>
              </tr>
            )}
            {activeProducts.map((p) => {
              const kbju = p.description?.match(/(\d+)\s*ккал[^.\n]*/i)?.[0];
              const preview = p.description
                ?.replace(/КБЖУ[\s\S]*/i, '')
                .replace(/^Состав:\s*/i, '')
                .replace(/\n+/g, ' · ')
                .trim()
                .slice(0, 80);
              return (
              <tr key={p.id} className="border-b last:border-0">
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    {p.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt="" className="w-8 h-8 rounded object-cover border" />
                    )}
                    <span className="font-medium">{p.name}</span>
                  </div>
                </td>
                <td className="p-4 text-slate-600">{p.category?.name ?? '—'}</td>
                <td className="p-4 text-slate-600">{productTypeLabel(p.type)}</td>
                <td className="p-4 text-slate-500 text-xs max-w-[240px]">
                  {kbju ? (
                    <span className="block font-medium text-slate-700">{kbju}</span>
                  ) : null}
                  <span className="line-clamp-2">{preview || '—'}</span>
                </td>
                <td className="p-4 text-right">{formatMoney(p.costPrice)}</td>
                <td className="p-4 text-right font-medium">
                  {formatMoney(p.prices[0]?.price ?? 0)}
                </td>
                <td className="p-4">
                  <div className="flex justify-end gap-1">
                    <button
                      onClick={() => openEdit(p)}
                      className="p-2 text-slate-500 hover:text-cade-accent hover:bg-slate-100 rounded-lg"
                      title="Редактировать"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() => remove.mutate(p.id)}
                      className="p-2 text-slate-500 hover:text-red-600 hover:bg-slate-100 rounded-lg"
                      title="Удалить"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Редактировать товар' : 'Новый товар'}
        wide
      >
        <div className="space-y-4">
          <Field label="Название">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Название товара"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Тип">
              <Select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as ProductType })}
              >
                {PRODUCT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Категория">
              <Select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                <option value="">Без категории</option>
                {categories?.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Цена">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </Field>
            <Field label="Единица измерения">
              <Select
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Штрихкод">
            <Input
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              placeholder="EAN / штрихкод"
            />
          </Field>

          <Field label="Описание">
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Описание товара"
            />
          </Field>

          <Field label="Фото">
            <ImageUpload
              value={form.imageUrl}
              onChange={(url) => setForm({ ...form, imageUrl: url })}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setModalOpen(false)}>
              Отмена
            </Btn>
            <Btn
              disabled={!form.name || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending ? 'Сохранение…' : 'Сохранить'}
            </Btn>
          </div>
        </div>
      </Modal>
    </>
  );
}

function CategoriesTab({
  categories,
  qc,
}: {
  categories?: Category[];
  qc: ReturnType<typeof useQueryClient>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState(emptyCategoryForm());

  const openCreate = () => {
    setEditing(null);
    setForm(emptyCategoryForm());
    setModalOpen(true);
  };

  const openEdit = (c: Category) => {
    setEditing(c);
    setForm({ name: c.name, parentId: c.parentId ?? '' });
    setModalOpen(true);
  };

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name,
        parentId: form.parentId || undefined,
      };
      if (editing) {
        return api(`/catalog/categories/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      }
      return api('/catalog/categories', { method: 'POST', body: JSON.stringify(body) });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['categories'] });
      setModalOpen(false);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/catalog/categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  });

  const parentName = (parentId?: string | null) =>
    categories?.find((c) => c.id === parentId)?.name;

  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <p className="text-sm text-slate-500">{categories?.length ?? 0} категорий</p>
        <Btn onClick={openCreate}>
          <span className="flex items-center gap-1">
            <Plus size={16} /> Категория
          </span>
        </Btn>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
        {categories?.length === 0 && (
          <p className="text-slate-500 col-span-full">Категорий пока нет</p>
        )}
        {categories?.map((c) => (
          <div key={c.id} className="bg-white border rounded-xl p-4 flex justify-between items-start">
            <div>
              <p className="font-medium">{c.name}</p>
              {c.parentId && (
                <p className="text-sm text-slate-500 mt-1">
                  Родитель: {parentName(c.parentId) ?? '—'}
                </p>
              )}
              <p className="text-sm text-slate-500 mt-1">
                {c._count?.products ?? 0} товаров
                {c.children && c.children.length > 0 && ` · ${c.children.length} подкатегорий`}
              </p>
            </div>
            <div className="flex gap-1">
              <button
                onClick={() => openEdit(c)}
                className="p-2 text-slate-500 hover:text-cade-accent hover:bg-slate-100 rounded-lg"
              >
                <Pencil size={16} />
              </button>
              <button
                onClick={() => remove.mutate(c.id)}
                className="p-2 text-slate-500 hover:text-red-600 hover:bg-slate-100 rounded-lg"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Редактировать категорию' : 'Новая категория'}
      >
        <div className="space-y-4">
          <Field label="Название">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Название категории"
            />
          </Field>
          <Field label="Родительская категория">
            <Select
              value={form.parentId}
              onChange={(e) => setForm({ ...form, parentId: e.target.value })}
            >
              <option value="">Корневая категория</option>
              {categories
                ?.filter((c) => c.id !== editing?.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setModalOpen(false)}>
              Отмена
            </Btn>
            <Btn disabled={!form.name || save.isPending} onClick={() => save.mutate()}>
              {save.isPending ? 'Сохранение…' : 'Сохранить'}
            </Btn>
          </div>
        </div>
      </Modal>
    </>
  );
}

function RecipesTab({
  products,
  qc,
}: {
  products?: Product[];
  qc: ReturnType<typeof useQueryClient>;
}) {
  const dishes = products?.filter(
    (p) => p.isActive && (p.type === 'DISH' || p.type === 'SEMI_FINISHED'),
  ) ?? [];
  const ingredients = products?.filter(
    (p) => p.isActive && (p.type === 'INGREDIENT' || p.type === 'SEMI_FINISHED'),
  ) ?? [];

  const [productId, setProductId] = useState('');
  const [items, setItems] = useState<{ ingredientId: string; quantity: string; unit: string }[]>([
    { ingredientId: '', quantity: '', unit: 'г' },
  ]);

  const selected = dishes.find((p) => p.id === productId);

  const selectProduct = (id: string) => {
    setProductId(id);
    const product = dishes.find((p) => p.id === id);
    if (product?.recipe?.items?.length) {
      setItems(
        product.recipe.items.map((item) => ({
          ingredientId: item.ingredientId,
          quantity: String(item.quantity),
          unit: item.unit,
        })),
      );
    } else {
      setItems([{ ingredientId: '', quantity: '', unit: 'г' }]);
    }
  };

  const addRow = () => {
    setItems([...items, { ingredientId: '', quantity: '', unit: 'г' }]);
  };

  const updateRow = (index: number, field: string, value: string) => {
    setItems(items.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const removeRow = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const save = useMutation({
    mutationFn: () =>
      api('/catalog/recipes', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          items: items
            .filter((row) => row.ingredientId && parseFloat(row.quantity) > 0)
            .map((row) => ({
              ingredientId: row.ingredientId,
              quantity: parseFloat(row.quantity),
              unit: row.unit,
            })),
        }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['products'] }),
  });

  const validItems = items.filter(
    (row) => row.ingredientId && parseFloat(row.quantity) > 0,
  );

  return (
    <div className="max-w-2xl">
      <div className="bg-white border rounded-xl p-5 space-y-4">
        <Field label="Блюдо / полуфабрикат">
          <Select value={productId} onChange={(e) => selectProduct(e.target.value)}>
            <option value="">Выберите позицию</option>
            {dishes.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </Field>

        {productId && (
          <>
            <div className="flex justify-between items-center">
              <p className="text-sm font-medium text-slate-700">Ингредиенты</p>
              <Btn variant="ghost" onClick={addRow}>
                <span className="flex items-center gap-1">
                  <Plus size={16} /> Добавить
                </span>
              </Btn>
            </div>

            <div className="space-y-2">
              {items.map((row, i) => (
                <div key={i} className="flex gap-2 items-end">
                  <div className="flex-1">
                    {i === 0 && <span className="text-xs text-slate-500 mb-1 block">Ингредиент</span>}
                    <Select
                      value={row.ingredientId}
                      onChange={(e) => updateRow(i, 'ingredientId', e.target.value)}
                    >
                      <option value="">Выберите</option>
                      {ingredients
                        .filter((ing) => ing.id !== productId)
                        .map((ing) => (
                          <option key={ing.id} value={ing.id}>{ing.name}</option>
                        ))}
                    </Select>
                  </div>
                  <div className="w-24">
                    {i === 0 && <span className="text-xs text-slate-500 mb-1 block">Кол-во</span>}
                    <Input
                      type="number"
                      min="0"
                      step="0.001"
                      value={row.quantity}
                      onChange={(e) => updateRow(i, 'quantity', e.target.value)}
                    />
                  </div>
                  <div className="w-20">
                    {i === 0 && <span className="text-xs text-slate-500 mb-1 block">Ед.</span>}
                    <Select
                      value={row.unit}
                      onChange={(e) => updateRow(i, 'unit', e.target.value)}
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </Select>
                  </div>
                  <button
                    onClick={() => removeRow(i)}
                    disabled={items.length <= 1}
                    className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>

            {selected?.recipe?.items && selected.recipe.items.length > 0 && (
              <p className="text-xs text-slate-500">
                Текущая техкарта: {selected.recipe.items.length} ингредиентов
              </p>
            )}

            <div className="flex justify-end pt-2">
              <Btn
                disabled={!productId || validItems.length === 0 || save.isPending}
                onClick={() => save.mutate()}
              >
                {save.isPending ? 'Сохранение…' : 'Сохранить техкарту'}
              </Btn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ModifiersTab({
  products,
  modifierGroups,
  qc,
}: {
  products?: Product[];
  modifierGroups?: ModifierGroup[];
  qc: ReturnType<typeof useQueryClient>;
}) {
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupForm, setGroupForm] = useState(emptyModifierForm());
  const [linkProductId, setLinkProductId] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

  const dishProducts = products?.filter(
    (p) => p.isActive && (p.type === 'DISH' || p.type === 'PRODUCT'),
  ) ?? [];

  const selectLinkProduct = (id: string) => {
    setLinkProductId(id);
    const product = dishProducts.find((p) => p.id === id);
    setSelectedGroupIds(product?.modifierLinks?.map((l) => l.group.id) ?? []);
  };

  const toggleGroup = (groupId: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId],
    );
  };

  const createGroup = useMutation({
    mutationFn: () =>
      api('/catalog/modifier-groups', {
        method: 'POST',
        body: JSON.stringify({
          name: groupForm.name,
          minSelect: parseInt(groupForm.minSelect) || 0,
          maxSelect: parseInt(groupForm.maxSelect) || 1,
          isRequired: groupForm.isRequired,
          modifiers: groupForm.modifiers
            .filter((m) => m.name.trim())
            .map((m) => ({
              name: m.name,
              price: parseFloat(m.price) || 0,
            })),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['modifier-groups'] });
      setGroupForm(emptyModifierForm());
      setGroupModalOpen(false);
    },
  });

  const linkModifiers = useMutation({
    mutationFn: () =>
      api(`/catalog/products/${linkProductId}/modifiers`, {
        method: 'POST',
        body: JSON.stringify({ groupIds: selectedGroupIds }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] });
    },
  });

  const addModifierRow = () => {
    setGroupForm({
      ...groupForm,
      modifiers: [...groupForm.modifiers, { name: '', price: '' }],
    });
  };

  const updateModifierRow = (index: number, field: 'name' | 'price', value: string) => {
    setGroupForm({
      ...groupForm,
      modifiers: groupForm.modifiers.map((m, i) =>
        i === index ? { ...m, [field]: value } : m,
      ),
    });
  };

  const removeModifierRow = (index: number) => {
    if (groupForm.modifiers.length <= 1) return;
    setGroupForm({
      ...groupForm,
      modifiers: groupForm.modifiers.filter((_, i) => i !== index),
    });
  };

  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <p className="text-sm text-slate-500">{modifierGroups?.length ?? 0} групп</p>
        <Btn onClick={() => { setGroupForm(emptyModifierForm()); setGroupModalOpen(true); }}>
          <span className="flex items-center gap-1">
            <Plus size={16} /> Группа модификаторов
          </span>
        </Btn>
      </div>

      <div className="grid md:grid-cols-2 gap-4 mb-8">
        {modifierGroups?.length === 0 && (
          <p className="text-slate-500 col-span-full">Групп модификаторов пока нет</p>
        )}
        {modifierGroups?.map((g) => (
          <div key={g.id} className="bg-white border rounded-xl p-4">
            <div className="flex justify-between items-start mb-2">
              <p className="font-medium">{g.name}</p>
              <span className="text-xs text-slate-500">
                {g.minSelect}–{g.maxSelect}
                {g.isRequired && ' · обяз.'}
              </span>
            </div>
            <ul className="text-sm text-slate-600 space-y-1">
              {g.modifiers.map((m) => (
                <li key={m.id} className="flex justify-between">
                  <span>{m.name}</span>
                  {Number(m.price) > 0 && (
                    <span className="text-slate-500">+{formatMoney(m.price)}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <h2 className="font-semibold mb-3">Привязка к товару</h2>
      <div className="bg-white border rounded-xl p-5 max-w-lg space-y-4">
        <Field label="Товар">
          <Select value={linkProductId} onChange={(e) => selectLinkProduct(e.target.value)}>
            <option value="">Выберите товар</option>
            {dishProducts.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </Field>

        {linkProductId && (
          <>
            <Field label="Группы модификаторов">
              <div className="border rounded-lg divide-y max-h-48 overflow-y-auto">
                {modifierGroups?.length === 0 && (
                  <p className="p-3 text-sm text-slate-500">Сначала создайте группы</p>
                )}
                {modifierGroups?.map((g) => (
                  <label
                    key={g.id}
                    className="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedGroupIds.includes(g.id)}
                      onChange={() => toggleGroup(g.id)}
                      className="rounded"
                    />
                    <span className="text-sm">{g.name}</span>
                    <span className="text-xs text-slate-400 ml-auto">
                      {g.modifiers.length} опц.
                    </span>
                  </label>
                ))}
              </div>
            </Field>
            <div className="flex justify-end">
              <Btn
                disabled={linkModifiers.isPending}
                onClick={() => linkModifiers.mutate()}
              >
                {linkModifiers.isPending ? 'Сохранение…' : 'Сохранить привязку'}
              </Btn>
            </div>
          </>
        )}
      </div>

      <Modal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        title="Новая группа модификаторов"
        wide
      >
        <div className="space-y-4">
          <Field label="Название группы">
            <Input
              value={groupForm.name}
              onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
              placeholder="Например: Размер, Добавки"
            />
          </Field>

          <div className="grid grid-cols-3 gap-4">
            <Field label="Мин. выбор">
              <Input
                type="number"
                min="0"
                value={groupForm.minSelect}
                onChange={(e) => setGroupForm({ ...groupForm, minSelect: e.target.value })}
              />
            </Field>
            <Field label="Макс. выбор">
              <Input
                type="number"
                min="1"
                value={groupForm.maxSelect}
                onChange={(e) => setGroupForm({ ...groupForm, maxSelect: e.target.value })}
              />
            </Field>
            <Field label="Обязательная">
              <label className="flex items-center gap-2 mt-2">
                <input
                  type="checkbox"
                  checked={groupForm.isRequired}
                  onChange={(e) => setGroupForm({ ...groupForm, isRequired: e.target.checked })}
                  className="rounded"
                />
                <span className="text-sm">Да</span>
              </label>
            </Field>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium text-slate-700">Модификаторы</span>
              <Btn variant="ghost" onClick={addModifierRow}>
                <span className="flex items-center gap-1">
                  <Plus size={16} /> Добавить
                </span>
              </Btn>
            </div>
            <div className="space-y-2">
              {groupForm.modifiers.map((m, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    className="flex-1"
                    value={m.name}
                    onChange={(e) => updateModifierRow(i, 'name', e.target.value)}
                    placeholder="Название"
                  />
                  <Input
                    className="w-28"
                    type="number"
                    min="0"
                    step="0.01"
                    value={m.price}
                    onChange={(e) => updateModifierRow(i, 'price', e.target.value)}
                    placeholder="Цена"
                  />
                  <button
                    onClick={() => removeModifierRow(i)}
                    disabled={groupForm.modifiers.length <= 1}
                    className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setGroupModalOpen(false)}>
              Отмена
            </Btn>
            <Btn
              disabled={
                !groupForm.name ||
                !groupForm.modifiers.some((m) => m.name.trim()) ||
                createGroup.isPending
              }
              onClick={() => createGroup.mutate()}
            >
              {createGroup.isPending ? 'Сохранение…' : 'Создать'}
            </Btn>
          </div>
        </div>
      </Modal>
    </>
  );
}
