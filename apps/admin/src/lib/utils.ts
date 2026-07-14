import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMoney(value: number | string, currency = 'BYN') {
  return new Intl.NumberFormat('ru-BY', {
    style: 'currency',
    currency,
  }).format(Number(value));
}
