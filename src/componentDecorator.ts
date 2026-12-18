import * as components from './components.js';
import type { ComponentInfo } from './components.js';
import type { ComponentTag } from './componentDescriptor.js';
import { options } from './options.js';

// --- Tag storage ---

const componentTagMap = new WeakMap<object, string>();
const tagToClass = new Map<string, object>();

/**
 * Retrieve the custom element tag registered by @component or components.register.
 * Accepts either the class or an instance of it.
 */
export function getComponentTag(target: object): string | undefined {
  if (typeof target === 'function') {
    return componentTagMap.get(target);
  }
  return componentTagMap.get(target.constructor);
}

/**
 * Record a class-to-tag mapping. Throws if the class is already mapped to a different tag.
 * @internal
 */
export function setComponentTag(target: object, tag: string): void {
  const existing = componentTagMap.get(target);
  if (existing && existing !== tag) {
    throw new Error('Component class is already registered as ' + existing);
  }
  componentTagMap.set(target, tag);
  tagToClass.set(tag, target);
}

/** @internal */
export function clearComponentTagByName(tag: string): void {
  const target = tagToClass.get(tag);
  if (target) {
    componentTagMap.delete(target);
    tagToClass.delete(tag);
  }
}

/** @internal */
export function clearAllComponentTags(): void {
  for (const target of tagToClass.values()) {
    componentTagMap.delete(target);
  }
  tagToClass.clear();
}

// --- @component decorator ---

/** HTML markup, or `{ svg }` markup that is parsed in the SVG namespace (for use inside `<svg>`). */
export type ComponentTemplate = string | { svg: string };

export type ComponentTagName = string | ComponentTag<unknown>;

export interface ComponentOptions {
  tag: ComponentTagName;
  template: ComponentTemplate;
  synchronous?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClass = new (...args: any[]) => any;

/**
 * Works as either a Stage 3 class decorator or a legacy class decorator.
 */
export interface ComponentClassDecorator {
  (target: AnyClass, context: ClassDecoratorContext): void;
  (target: AnyClass): void;
}

export function component(tag: ComponentTagName, template: ComponentTemplate): ComponentClassDecorator;
export function component(options: ComponentOptions): ComponentClassDecorator;
export function component(
  tagOrOptions: ComponentTagName | ComponentOptions,
  template?: ComponentTemplate,
): ComponentClassDecorator {
  const opts: ComponentOptions = typeof tagOrOptions === 'string'
    ? { tag: tagOrOptions, template: template! }
    : tagOrOptions;

  return function (target: AnyClass, _context?: ClassDecoratorContext): void {
    setComponentTag(target, opts.tag);

    components.register(opts.tag, {
      template: opts.template,
      viewModel: {
        createViewModel(_params: unknown, _componentInfo: ComponentInfo) {
          return options.viewModelFactory(target);
        },
      },
      synchronous: opts.synchronous,
    });
  } as ComponentClassDecorator;
}
