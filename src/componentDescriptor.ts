import { getComponentTag } from './componentDecorator.js';
import type { Observable } from './observable.js';
import type { Computed } from './computed.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ComponentClass<T = unknown> = abstract new (...args: any[]) => T;

declare const componentTagBrand: unique symbol;

/** A tag name branded with the component instance type, so string-based descriptors stay typed. */
export type ComponentTag<T> = string & { readonly [componentTagBrand]: T };

export function componentTag<T>(name: string): ComponentTag<T> {
  return name as ComponentTag<T>;
}

/** Unique-symbol key used by {@link WithParams}. Type-only; classes declare it with `declare`. */
export const componentParamsBrand: unique symbol = Symbol('tapout.componentParams');

/**
 * Optional explicit params type for a component.
 *
 * ```ts
 * class RadBox implements WithParams<{ title: string }> {
 *   declare readonly [componentParamsBrand]: { title: string };
 * }
 * ```
 */
export interface WithParams<P> {
  readonly [componentParamsBrand]: P;
}

type LifecycleKeys = 'onInit' | 'onDescendantsComplete' | 'dispose';

type IfEquals<X, Y, A, B> =
  (<G>() => G extends X ? 1 : 2) extends (<G>() => G extends Y ? 1 : 2) ? A : B;

type NonMethodKeys<T> = {
  [K in keyof T]-?: T[K] extends (...args: never[]) => unknown ? never : K;
}[keyof T];

type WritableKeys<T> = {
  [K in keyof T]-?: IfEquals<
    { [Q in K]: T[K] },
    { -readonly [Q in K]: T[K] },
    K,
    never
  >;
}[keyof T];

type UnwrapObservable<V> = [V] extends [Observable<infer U>] ? U : V;

type ParamValue<V> =
  | UnwrapObservable<V>
  | Observable<UnwrapObservable<V>>
  | Computed<UnwrapObservable<V>>;

type InferredParams<T> = {
  [K in Exclude<NonMethodKeys<T> & WritableKeys<T>, LifecycleKeys>]?: ParamValue<T[K]>;
};

type WireableParams<P> = {
  [K in keyof P]: ParamValue<P[K]>;
};

/**
 * Params accepted by `descriptorFor` for a component instance type.
 * Uses {@link WithParams} when the class declares it; otherwise infers from public writable data properties.
 */
export type ParamsOf<T> = T extends WithParams<infer P> ? WireableParams<P> : InferredParams<T>;

type IsAny<T> = 0 extends 1 & T ? true : false;

type LooseDescriptor = {
  readonly name: string;
  readonly params?: Record<string, unknown>;
};

type TypedDescriptor<T> = {
  readonly name: string;
  readonly params?: ParamsOf<T>;
};

export type ComponentDescriptor<T = unknown> =
  [unknown] extends [T] ? LooseDescriptor : TypedDescriptor<T>;

/**
 * Build a `{ name, params }` object for the `component` binding.
 * Pass a registered class or a {@link ComponentTag}. A plain tag string is accepted only as `descriptorFor<any>(...)`.
 */
export function descriptorFor<T>(
  target: ComponentClass<T> | ComponentTag<T>,
  params?: ParamsOf<T>,
): ComponentDescriptor<T>;
export function descriptorFor<T = unknown>(
  target: IsAny<T> extends true ? string : never,
  params?: Record<string, unknown>,
): ComponentDescriptor;
export function descriptorFor(
  target: ComponentClass | string,
  params?: object,
): ComponentDescriptor {
  const name = typeof target === 'function'
    ? getComponentTag(target)
    : target;

  if (!name) {
    const label = typeof target === 'function' ? target.name : String(target);
    throw new Error(label + ' is not a registered component');
  }

  return (params === undefined ? { name } : { name, params }) as ComponentDescriptor;
}
