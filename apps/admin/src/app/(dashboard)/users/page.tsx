'use client';

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Btn, Field, Input } from '@/components/ui/form';

interface Role {
  id: string;
  name: string;
  slug: string;
}

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  isActive: boolean;
  isOwner: boolean;
  roles: { role: { id: string; name: string; slug: string } }[];
}

const emptyForm = {
  email: '',
  firstName: '',
  lastName: '',
  password: '',
  roleIds: [] as string[],
  isActive: true,
};

export default function UsersPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  const { data: users, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => api<User[]>('/users'),
  });

  const { data: roles } = useQuery({
    queryKey: ['roles'],
    queryFn: () => api<Role[]>('/organizations/roles'),
  });

  const roleOptions = useMemo(() => roles ?? [], [roles]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setOpen(true);
  }

  function openEdit(u: User) {
    setEditing(u);
    setForm({
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      password: '',
      roleIds: u.roles.map((r) => r.role.id),
      isActive: u.isActive,
    });
    setError('');
    setOpen(true);
  }

  function toggleRole(id: string) {
    setForm((prev) => ({
      ...prev,
      roleIds: prev.roleIds.includes(id)
        ? prev.roleIds.filter((x) => x !== id)
        : [...prev.roleIds, id],
    }));
  }

  const save = useMutation({
    mutationFn: async () => {
      const body: Record<string, unknown> = {
        email: form.email,
        firstName: form.firstName,
        lastName: form.lastName,
        roleIds: form.roleIds,
        isActive: form.isActive,
      };
      if (form.password.trim()) body.password = form.password;
      if (editing) {
        return api(`/users/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      }
      if (!form.password || form.password.length < 8) {
        throw new Error('Пароль не менее 8 символов');
      }
      body.password = form.password;
      return api('/users', { method: 'POST', body: JSON.stringify(body) });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      setOpen(false);
      setEditing(null);
      setForm(emptyForm);
      setError('');
    },
    onError: (e: Error) => setError(e.message || 'Ошибка сохранения'),
  });

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold">Сотрудники</h1>
          <p className="text-sm text-slate-500 mt-1">Назначение ролей и доступ к модулям</p>
        </div>
        <Btn onClick={openCreate}>+ Добавить</Btn>
      </div>

      <div className="bg-white border rounded-xl overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left p-4 font-medium">Имя</th>
              <th className="text-left p-4 font-medium">Email</th>
              <th className="text-left p-4 font-medium">Роли</th>
              <th className="text-left p-4 font-medium">Статус</th>
              <th className="p-4 w-28" />
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={5} className="p-4">
                  Загрузка...
                </td>
              </tr>
            ) : (
              users?.map((u) => (
                <tr key={u.id} className="border-b last:border-0">
                  <td className="p-4">
                    {u.firstName} {u.lastName}
                    {u.isOwner && (
                      <span className="ml-2 text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
                        владелец
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-slate-600">{u.email}</td>
                  <td className="p-4">
                    <div className="flex flex-wrap gap-1">
                      {u.roles.length === 0 && <span className="text-slate-400">—</span>}
                      {u.roles.map((r) => (
                        <span
                          key={r.role.id}
                          className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full"
                        >
                          {r.role.name}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="p-4">
                    <span className={u.isActive ? 'text-green-600' : 'text-red-600'}>
                      {u.isActive ? 'Активен' : 'Неактивен'}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="text-sm text-cade-accent hover:underline"
                    >
                      Изменить
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Редактировать сотрудника' : 'Новый сотрудник'}
      >
        <div className="space-y-4">
          <Field label="Email">
            <Input
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              type="email"
              disabled={!!editing?.isOwner}
            />
          </Field>
          <Field label="Имя">
            <Input
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
          </Field>
          <Field label="Фамилия">
            <Input
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </Field>
          <Field label={editing ? 'Новый пароль (необязательно)' : 'Пароль'}>
            <Input
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              type="password"
            />
          </Field>

          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">Роли</p>
            <div className="grid grid-cols-2 gap-2">
              {roleOptions.map((r) => (
                <label
                  key={r.id}
                  className={`flex items-center gap-2 border rounded-lg px-3 py-2 text-sm cursor-pointer ${
                    form.roleIds.includes(r.id)
                      ? 'border-cade-accent bg-cade-accent/5'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={form.roleIds.includes(r.id)}
                    onChange={() => toggleRole(r.id)}
                  />
                  <span>
                    {r.name}
                    <span className="block text-xs text-slate-400">{r.slug}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {editing && !editing.isOwner && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              Активен
            </label>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setOpen(false)}>
              Отмена
            </Btn>
            <Btn onClick={() => save.mutate()} disabled={save.isPending}>
              {editing ? 'Сохранить' : 'Создать'}
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
