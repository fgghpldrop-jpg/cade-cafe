'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Pencil, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Btn, Field, Input } from '@/components/ui/form';

interface Table {
  id: string;
  name: string;
  seats: number;
  posX: number;
  posY: number;
}

interface Hall {
  id: string;
  name: string;
  tables: Table[];
}

interface Outlet {
  id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  isActive: boolean;
  warehouse?: { id: string; name: string };
  halls?: Hall[];
}

const emptyOutletForm = () => ({ name: '', address: '', phone: '' });
const emptyHallForm = () => ({ name: '' });
const emptyTableForm = () => ({ name: '', seats: '4', posX: '0', posY: '0' });

export default function OutletsPage() {
  const qc = useQueryClient();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [outletModalOpen, setOutletModalOpen] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState<Outlet | null>(null);
  const [outletForm, setOutletForm] = useState(emptyOutletForm());

  const [hallModalOpen, setHallModalOpen] = useState(false);
  const [hallOutletId, setHallOutletId] = useState('');
  const [hallForm, setHallForm] = useState(emptyHallForm());

  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableHallId, setTableHallId] = useState('');
  const [tableForm, setTableForm] = useState(emptyTableForm());

  const { data: outlets, isLoading } = useQuery({
    queryKey: ['outlets'],
    queryFn: () => api<Outlet[]>('/outlets'),
  });

  const openCreateOutlet = () => {
    setEditingOutlet(null);
    setOutletForm(emptyOutletForm());
    setOutletModalOpen(true);
  };

  const openEditOutlet = (outlet: Outlet) => {
    setEditingOutlet(outlet);
    setOutletForm({
      name: outlet.name,
      address: outlet.address ?? '',
      phone: outlet.phone ?? '',
    });
    setOutletModalOpen(true);
  };

  const openCreateHall = (outletId: string) => {
    setHallOutletId(outletId);
    setHallForm(emptyHallForm());
    setHallModalOpen(true);
  };

  const openCreateTable = (hallId: string) => {
    setTableHallId(hallId);
    setTableForm(emptyTableForm());
    setTableModalOpen(true);
  };

  const saveOutlet = useMutation({
    mutationFn: () => {
      const body = {
        name: outletForm.name,
        address: outletForm.address || undefined,
        phone: outletForm.phone || undefined,
      };
      if (editingOutlet) {
        return api(`/outlets/${editingOutlet.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      }
      return api('/outlets', { method: 'POST', body: JSON.stringify(body) });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['outlets'] });
      setOutletModalOpen(false);
    },
  });

  const createHall = useMutation({
    mutationFn: () =>
      api('/outlets/halls', {
        method: 'POST',
        body: JSON.stringify({
          outletId: hallOutletId,
          name: hallForm.name,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['outlets'] });
      setHallModalOpen(false);
    },
  });

  const createTable = useMutation({
    mutationFn: () =>
      api('/outlets/tables', {
        method: 'POST',
        body: JSON.stringify({
          hallId: tableHallId,
          name: tableForm.name,
          seats: parseInt(tableForm.seats) || 4,
          posX: parseFloat(tableForm.posX) || 0,
          posY: parseFloat(tableForm.posY) || 0,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['outlets'] });
      setTableModalOpen(false);
    },
  });

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold">Точки продаж</h1>
        <Btn onClick={openCreateOutlet}>
          <span className="flex items-center gap-1">
            <Plus size={16} /> Добавить
          </span>
        </Btn>
      </div>

      {isLoading ? (
        <p className="text-slate-500">Загрузка…</p>
      ) : outlets?.length === 0 ? (
        <p className="text-slate-500">Точек продаж пока нет</p>
      ) : (
        <div className="grid gap-4">
          {outlets?.map((outlet) => {
            const expanded = expandedId === outlet.id;
            return (
              <div key={outlet.id} className="bg-white border rounded-xl overflow-hidden">
                <div className="p-6">
                  <div className="flex justify-between items-start">
                    <button
                      onClick={() => toggleExpand(outlet.id)}
                      className="flex items-start gap-2 text-left flex-1"
                    >
                      {expanded ? (
                        <ChevronUp size={20} className="text-slate-400 mt-1 shrink-0" />
                      ) : (
                        <ChevronDown size={20} className="text-slate-400 mt-1 shrink-0" />
                      )}
                      <div>
                        <h3 className="font-semibold text-lg">{outlet.name}</h3>
                        <p className="text-slate-500">{outlet.address ?? '—'}</p>
                        <p className="text-sm text-slate-400 mt-1">
                          {outlet.phone ? `${outlet.phone} · ` : ''}
                          Склад: {outlet.warehouse?.name ?? '—'}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-1 rounded text-xs ${
                          outlet.isActive
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {outlet.isActive ? 'Активна' : 'Неактивна'}
                      </span>
                      <button
                        onClick={() => openEditOutlet(outlet)}
                        className="p-2 text-slate-500 hover:text-cade-accent hover:bg-slate-100 rounded-lg"
                        title="Редактировать"
                      >
                        <Pencil size={16} />
                      </button>
                    </div>
                  </div>
                </div>

                {expanded && (
                  <div className="px-6 pb-6 border-t pt-4">
                    <div className="flex justify-between items-center mb-3">
                      <p className="text-sm font-medium text-slate-700">Залы и столы</p>
                      <Btn variant="ghost" onClick={() => openCreateHall(outlet.id)}>
                        <span className="flex items-center gap-1">
                          <Plus size={16} /> Зал
                        </span>
                      </Btn>
                    </div>

                    {outlet.halls && outlet.halls.length > 0 ? (
                      <div className="space-y-4">
                        {outlet.halls.map((hall) => (
                          <div key={hall.id} className="bg-slate-50 rounded-lg p-4">
                            <div className="flex justify-between items-center mb-2">
                              <p className="font-medium">{hall.name}</p>
                              <Btn variant="ghost" onClick={() => openCreateTable(hall.id)}>
                                <span className="flex items-center gap-1 text-sm">
                                  <Plus size={14} /> Стол
                                </span>
                              </Btn>
                            </div>
                            {hall.tables.length > 0 ? (
                              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
                                {hall.tables.map((t) => (
                                  <div
                                    key={t.id}
                                    className="bg-white border rounded-lg px-3 py-2 text-sm"
                                  >
                                    <span className="font-medium">{t.name}</span>
                                    <span className="text-slate-500">
                                      {' '}
                                      · {t.seats} мест · ({t.posX}, {t.posY})
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-sm text-slate-400">Столов нет</p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-400">Залов нет</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={outletModalOpen}
        onClose={() => setOutletModalOpen(false)}
        title={editingOutlet ? 'Редактировать точку' : 'Новая точка продаж'}
      >
        <div className="space-y-4">
          <Field label="Название">
            <Input
              value={outletForm.name}
              onChange={(e) => setOutletForm({ ...outletForm, name: e.target.value })}
              placeholder="Название точки"
            />
          </Field>
          <Field label="Адрес">
            <Input
              value={outletForm.address}
              onChange={(e) => setOutletForm({ ...outletForm, address: e.target.value })}
              placeholder="Необязательно"
            />
          </Field>
          <Field label="Телефон">
            <Input
              value={outletForm.phone}
              onChange={(e) => setOutletForm({ ...outletForm, phone: e.target.value })}
              placeholder="Необязательно"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setOutletModalOpen(false)}>
              Отмена
            </Btn>
            <Btn
              disabled={!outletForm.name || saveOutlet.isPending}
              onClick={() => saveOutlet.mutate()}
            >
              {saveOutlet.isPending ? 'Сохранение…' : 'Сохранить'}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal
        open={hallModalOpen}
        onClose={() => setHallModalOpen(false)}
        title="Новый зал"
      >
        <div className="space-y-4">
          <Field label="Название зала">
            <Input
              value={hallForm.name}
              onChange={(e) => setHallForm({ ...hallForm, name: e.target.value })}
              placeholder="Например: Основной зал"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setHallModalOpen(false)}>
              Отмена
            </Btn>
            <Btn
              disabled={!hallForm.name || createHall.isPending}
              onClick={() => createHall.mutate()}
            >
              {createHall.isPending ? 'Создание…' : 'Создать'}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title="Новый стол"
      >
        <div className="space-y-4">
          <Field label="Название">
            <Input
              value={tableForm.name}
              onChange={(e) => setTableForm({ ...tableForm, name: e.target.value })}
              placeholder="Например: Стол 1"
            />
          </Field>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Мест">
              <Input
                type="number"
                min="1"
                value={tableForm.seats}
                onChange={(e) => setTableForm({ ...tableForm, seats: e.target.value })}
              />
            </Field>
            <Field label="Позиция X">
              <Input
                type="number"
                value={tableForm.posX}
                onChange={(e) => setTableForm({ ...tableForm, posX: e.target.value })}
              />
            </Field>
            <Field label="Позиция Y">
              <Input
                type="number"
                value={tableForm.posY}
                onChange={(e) => setTableForm({ ...tableForm, posY: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setTableModalOpen(false)}>
              Отмена
            </Btn>
            <Btn
              disabled={!tableForm.name || createTable.isPending}
              onClick={() => createTable.mutate()}
            >
              {createTable.isPending ? 'Создание…' : 'Создать'}
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
