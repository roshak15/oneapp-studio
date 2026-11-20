// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createNotificationStore,
  notificationReducer,
  type NotificationItem,
} from '../components/notifications/store';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('Phase B – reducer oznámení', () => {
  it('přidá zprávu a odstraní pouze zvolené id bez mutace vstupu', () => {
    const first: NotificationItem = { id: '1', message: 'Hotovo', kind: 'success', durationMs: 6000 };
    const second: NotificationItem = { id: '2', message: 'Chyba', kind: 'error', durationMs: null };
    const original = Object.freeze([first]);
    const added = notificationReducer(original, { type: 'add', notification: second });
    expect(original).toEqual([first]);
    expect(added).toEqual([first, second]);
    expect(notificationReducer(added, { type: 'dismiss', id: first.id })).toEqual([second]);
    expect(notificationReducer(added, { type: 'dismiss', id: 'neexistuje' })).toBe(added);
    expect(notificationReducer(added, { type: 'clear' })).toEqual([]);
  });
});

describe('Phase B – úložiště oznámení a časovače', () => {
  it('chyby nepovažuje za dočasné ani při explicitně zadaném trvání', () => {
    const store = createNotificationStore();
    const first = store.error('Export se nezdařil.');
    const second = store.notify({ kind: 'error', message: 'Další chyba', durationMs: 1 });
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(600_000);
    expect(store.getSnapshot().map((item) => item.id)).toEqual([first, second]);
    expect(store.getSnapshot().every((item) => item.durationMs === null)).toBe(true);
    store.dismiss(first);
    expect(store.getSnapshot().map((item) => item.id)).toEqual([second]);
    store.dispose();
  });

  it('úspěch zmizí až po šesti sekundách; jiná zpráva zůstane', () => {
    const store = createNotificationStore();
    const success = store.success('Zkopírováno!');
    const error = store.error('Trvalá chyba');
    vi.advanceTimersByTime(5999);
    expect(store.getSnapshot().map((item) => item.id)).toContain(success);
    vi.advanceTimersByTime(1);
    expect(store.getSnapshot().map((item) => item.id)).toEqual([error]);
    expect(vi.getTimerCount()).toBe(0);
    store.dispose();
  });

  it('ruční zavření vyčistí časovač a opakované zavření nic neprovede', () => {
    const store = createNotificationStore();
    const listener = vi.fn();
    store.subscribe(listener);
    const id = store.notify({ message: 'Průběžná informace', durationMs: 50 });
    expect(vi.getTimerCount()).toBe(1);
    store.dismiss(id);
    expect(vi.getTimerCount()).toBe(0);
    expect(store.getSnapshot()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
    store.dismiss(id);
    expect(listener).toHaveBeenCalledTimes(2);
    store.dispose();
  });

  it('trvalý informační stav nemá časovač a chybné trvání má bezpečný výchozí čas', () => {
    const store = createNotificationStore();
    store.notify({ message: 'Trvalá informace', durationMs: null });
    for (const durationMs of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      store.notify({ message: 'Dočasná informace', durationMs });
    }
    expect(store.getSnapshot().map((item) => item.durationMs)).toEqual([null, 6000, 6000, 6000, 6000]);
    vi.advanceTimersByTime(6000);
    expect(store.getSnapshot()).toHaveLength(1);
    store.dispose();
  });

  it('id neopakuje a předává stabilní snapshot do useSyncExternalStore', () => {
    const store = createNotificationStore();
    expect(store.getSnapshot()).toBe(store.getSnapshot());
    const ids = new Set(Array.from({ length: 20 }, () => store.error('Stejná zpráva')));
    expect(ids.size).toBe(20);
    const snapshot = store.getSnapshot();
    expect(store.getSnapshot()).toBe(snapshot);
    store.success('Nová zpráva');
    expect(store.getSnapshot()).not.toBe(snapshot);
    expect(snapshot).toHaveLength(20);
    store.dispose();
  });

  it('odhlásí posluchače a při odpojení zruší všechny časovače', () => {
    const store = createNotificationStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.success('První');
    unsubscribe();
    store.success('Druhá');
    expect(listener).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(2);
    store.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(store.getSnapshot()).toEqual([]);
    store.success('Pozdní asynchronní výsledek');
    expect(vi.getTimerCount()).toBe(0);
    expect(store.getSnapshot()).toEqual([]);
  });

  it('po kontrolním odpojení React StrictMode lze provider znovu připojit', () => {
    const store = createNotificationStore();
    store.dispose();
    store.resume();
    store.success('Znovu připojeno');
    expect(store.getSnapshot()).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);
    store.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});
