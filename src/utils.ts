import { PureComputed, isComputed } from './computed.js';
import { getObservable, getStoredDecoratedKeys } from './decorators.js';
import { isReadableSubscribable } from './subscribable.js';
import type { ReadableSubscribable, Subscription } from './subscribable.js';
import { options } from './options.js';

const MAX_NESTED_OBSERVABLE_DEPTH = 10;

export function unwrapObservable(value: unknown): unknown {
  for (let i = 0; isReadableSubscribable(value) && i < MAX_NESTED_OBSERVABLE_DEPTH; i++) {
    value = value.get();
  }
  return value;
}

export function peekObservable(value: unknown): unknown {
  for (let i = 0; isReadableSubscribable(value) && i < MAX_NESTED_OBSERVABLE_DEPTH; i++) {
    value = value.peek();
  }
  return value;
}

function getObjectKeys(obj: object): (string | symbol)[] {
  const keys = new Set<string | symbol>();
  for (const key in obj) {
    keys.add(key);
  }
  for (const key of getStoredDecoratedKeys(obj)) {
    keys.add(key);
  }
  return [...keys];
}

function canHaveProperties(obj: unknown): obj is Record<string | number, unknown> {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    !(obj instanceof RegExp) &&
    !(obj instanceof Date) &&
    !(obj instanceof String) &&
    !(obj instanceof Number) &&
    !(obj instanceof Boolean)
  );
}

function mapJsObjectGraph(
  rootObject: unknown,
  visited: Map<object, unknown>,
): unknown {
  rootObject = peekObservable(rootObject);

  if (!canHaveProperties(rootObject)) {
    return rootObject;
  }

  const previouslyMapped = visited.get(rootObject);
  if (previouslyMapped !== undefined) {
    return previouslyMapped;
  }

  const isArray = Array.isArray(rootObject);
  const output: Record<string, unknown> | unknown[] = isArray ? [] as unknown[] : {};
  visited.set(rootObject, output);

  if (isArray) {
    const arr = rootObject as unknown as unknown[];
    const out = output as unknown[];
    for (let i = 0; i < arr.length; i++) {
      const propertyValue = peekObservable(arr[i]);
      out[i] = canHaveProperties(propertyValue)
        ? (visited.get(propertyValue as object) ?? mapJsObjectGraph(propertyValue, visited))
        : propertyValue;
    }
  } else {
    const src = rootObject as Record<string | symbol, unknown>;
    const out = output as Record<string | symbol, unknown>;
    for (const key of getObjectKeys(rootObject)) {
      const rawValue = src[key];
      if (isComputed(rawValue) || isComputed(getObservable(rootObject, key))) {
        continue;
      }
      const propertyValue = peekObservable(rawValue);
      out[key] = canHaveProperties(propertyValue)
        ? (visited.get(propertyValue as object) ?? mapJsObjectGraph(propertyValue, visited))
        : propertyValue;
    }
  }

  return output;
}

// TODO: toJS/toJSON currently omit computeds so the result can be restored.
// Knockout's ko.toJS is a snapshot and includes computeds. Decide later whether
// Tapout should keep restore semantics, match Knockout, or offer both. Any change
// to the default is breaking. See TASKS.md item 54.
export function toJS<T>(rootObject: T): unknown {
  return mapJsObjectGraph(rootObject, new Map());
}

export function toJSON(
  rootObject: unknown,
  replacer?: (key: string, value: unknown) => unknown,
  space?: string | number,
): string {
  const plainObject = toJS(rootObject);
  return JSON.stringify(plainObject, replacer as Parameters<typeof JSON.stringify>[1], space);
}

export function when(
  predicate: () => unknown,
  callback?: (value: unknown) => void,
): Promise<unknown> | Subscription<unknown> {
  function kowhen(resolve: (value: unknown) => void): Subscription<unknown> {
    const observable = new PureComputed(predicate);
    observable.extend({ notify: 'always' });
    const subscription = observable.subscribe((value: unknown) => {
      if (value) {
        subscription.dispose();
        observable.dispose();
        resolve(value);
      }
    });
    observable.notifySubscribers(observable.peek());
    return subscription;
  }

  if (!callback) {
    return new Promise(kowhen);
  } else {
    return kowhen(callback);
  }
}

export function catchFunctionErrors<T extends (...args: never[]) => unknown>(delegate: T): T {
  if (!options.onError) return delegate;
  return function (this: unknown, ...args: Parameters<T>) {
    try {
      return delegate.apply(this, args);
    } catch (e) {
      options.onError?.(e);
      throw e;
    }
  } as unknown as T;
}
