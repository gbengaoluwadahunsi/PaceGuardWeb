import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';

type ToastItem = { id: number; message: string };
let items: ToastItem[] = [];
let listeners: Array<(next: ToastItem[]) => void> = [];

function emit() {
  for (const listener of listeners) listener(items);
}

export function toast(message: string) {
  const item = { id: Date.now() + Math.random(), message };
  items = [...items, item];
  emit();
  window.setTimeout(() => {
    items = items.filter((i) => i.id !== item.id);
    emit();
  }, 3200);
}

export function ToastHost() {
  const [list, setList] = useState<ToastItem[]>(items);

  useEffect(() => {
    listeners.push(setList);
    return () => {
      listeners = listeners.filter((l) => l !== setList);
    };
  }, []);

  if (!list.length) return null;
  const latest = list[list.length - 1];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex justify-center px-4">
      <div className="flex items-center gap-2 rounded-full border border-line2 bg-panel3/95 px-4 py-2.5 text-sm text-ink shadow-2xl backdrop-blur">
        <CheckCircle2 className="h-4 w-4 text-ok" />
        <span>{latest.message}</span>
      </div>
    </div>
  );
}
