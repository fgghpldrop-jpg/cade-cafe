'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/utils';

interface Account { id: string; name: string; type: string; balance: number; isDefault: boolean }
interface Category { id: string; name: string; kind: 'INCOME' | 'EXPENSE' }
interface Txn {
  id: string; kind: 'INCOME' | 'EXPENSE'; amount: number; comment?: string | null; createdAt: string;
  account: { name: string }; category?: { name: string } | null;
}
interface Report { income: number; expense: number; netProfit: number; byCategory: { category: string; kind: string; amount: number }[] }

export default function FinancePage() {
  const qc = useQueryClient();
  const [txnForm, setTxnForm] = useState({ accountId: '', categoryId: '', kind: 'EXPENSE', amount: '', comment: '' });

  const { data: accounts } = useQuery({ queryKey: ['fin-accounts'], queryFn: () => api<Account[]>('/finance/accounts') });
  const { data: categories } = useQuery({ queryKey: ['fin-categories'], queryFn: () => api<Category[]>('/finance/categories') });
  const { data: txns } = useQuery({
    queryKey: ['fin-txns'],
    queryFn: () => api<{ data: Txn[] }>('/finance/transactions'),
  });
  const { data: report } = useQuery({ queryKey: ['fin-report'], queryFn: () => api<Report>('/finance/report') });

  const createTxn = useMutation({
    mutationFn: () =>
      api('/finance/transactions', {
        method: 'POST',
        body: JSON.stringify({
          accountId: txnForm.accountId,
          categoryId: txnForm.categoryId || undefined,
          kind: txnForm.kind,
          amount: Number(txnForm.amount),
          comment: txnForm.comment || undefined,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['fin-txns'] });
      qc.invalidateQueries({ queryKey: ['fin-accounts'] });
      qc.invalidateQueries({ queryKey: ['fin-report'] });
      setTxnForm({ ...txnForm, amount: '', comment: '' });
    },
  });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-8">Финансы</h1>

      <div className="grid md:grid-cols-3 gap-4 mb-8">
        <div className="bg-white border rounded-xl p-5">
          <p className="text-sm text-slate-500">Доходы</p>
          <p className="text-2xl font-bold text-green-600">{formatMoney(report?.income ?? 0)}</p>
        </div>
        <div className="bg-white border rounded-xl p-5">
          <p className="text-sm text-slate-500">Расходы</p>
          <p className="text-2xl font-bold text-red-600">{formatMoney(report?.expense ?? 0)}</p>
        </div>
        <div className="bg-white border rounded-xl p-5">
          <p className="text-sm text-slate-500">Чистая прибыль</p>
          <p className="text-2xl font-bold">{formatMoney(report?.netProfit ?? 0)}</p>
        </div>
      </div>

      <h2 className="font-semibold mb-4">Счета</h2>
      <div className="grid md:grid-cols-3 gap-3 mb-8">
        {accounts?.map((a) => (
          <div key={a.id} className="bg-white border rounded-xl p-4">
            <p className="font-medium">{a.name}{a.isDefault ? ' · осн.' : ''}</p>
            <p className="text-sm text-slate-500">{a.type}</p>
            <p className="text-xl font-bold mt-1">{formatMoney(a.balance)}</p>
          </div>
        ))}
      </div>

      <h2 className="font-semibold mb-4">Новая транзакция</h2>
      <div className="bg-white border rounded-xl p-4 mb-8 grid md:grid-cols-6 gap-3">
        <select className="border rounded-lg px-3 py-2 text-sm" value={txnForm.accountId}
          onChange={(e) => setTxnForm({ ...txnForm, accountId: e.target.value })}>
          <option value="">Счёт</option>
          {accounts?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select className="border rounded-lg px-3 py-2 text-sm" value={txnForm.kind}
          onChange={(e) => setTxnForm({ ...txnForm, kind: e.target.value })}>
          <option value="EXPENSE">Расход</option>
          <option value="INCOME">Доход</option>
        </select>
        <select className="border rounded-lg px-3 py-2 text-sm" value={txnForm.categoryId}
          onChange={(e) => setTxnForm({ ...txnForm, categoryId: e.target.value })}>
          <option value="">Статья</option>
          {categories?.filter((c) => c.kind === txnForm.kind).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Сумма" type="number"
          value={txnForm.amount} onChange={(e) => setTxnForm({ ...txnForm, amount: e.target.value })} />
        <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Комментарий"
          value={txnForm.comment} onChange={(e) => setTxnForm({ ...txnForm, comment: e.target.value })} />
        <button disabled={!txnForm.accountId || !txnForm.amount || createTxn.isPending} onClick={() => createTxn.mutate()}
          className="cade-btn-primary">Добавить</button>
      </div>

      <h2 className="font-semibold mb-4">Транзакции</h2>
      <div className="bg-white border rounded-xl overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left p-4">Дата</th>
              <th className="text-left p-4">Счёт</th>
              <th className="text-left p-4">Статья</th>
              <th className="text-left p-4">Комментарий</th>
              <th className="text-right p-4">Сумма</th>
            </tr>
          </thead>
          <tbody>
            {txns?.data.length === 0 && (
              <tr><td colSpan={5} className="p-4 text-slate-500">Транзакций нет</td></tr>
            )}
            {txns?.data.map((t) => (
              <tr key={t.id} className="border-b">
                <td className="p-4 text-slate-600">{new Date(t.createdAt).toLocaleString('ru')}</td>
                <td className="p-4">{t.account.name}</td>
                <td className="p-4 text-slate-600">{t.category?.name ?? '—'}</td>
                <td className="p-4 text-slate-600">{t.comment ?? ''}</td>
                <td className={`p-4 text-right font-medium ${t.kind === 'INCOME' ? 'text-green-600' : 'text-red-600'}`}>
                  {t.kind === 'INCOME' ? '+' : '−'}{formatMoney(t.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
