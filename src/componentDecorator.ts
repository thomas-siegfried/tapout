import * as components from './components.js';
import type { ComponentInfo } from './components.js';
import { options } from './options.js';

// --- Tag storage ---

const componentTagMap = new WeakMap<object, string>();

/**
 * Retrieve the custom element tag registered by @component.
 * Accepts either the decorated class or an instance of it.
 */
export function getComponentTag(target: object): string | undefined {
  if (typeof target === 'function') {
    return componentTagMap.get(target);
  }
  return componentTagMap.get(target.constructor);
}

// --- @component decorator ---

/** HTML markup, or `{ svg }` markup that is parsed in the SVG namespace (for use inside `<svg>`). */
export type ComponentTemplate = string | { svg: string };

export interface ComponentOptions {
  tag: string;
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

export function component(tag: string, template: ComponentTemplate): ComponentClassDecorator;
export function component(options: ComponentOptions): ComponentClassDecorator;
export function component(
  tagOrOptions: string | ComponentOptions,
  template?: ComponentTemplate,
): ComponentClassDecorator {
  const opts: ComponentOptions = typeof tagOrOptions === 'string'
    ? { tag: tagOrOptions, template: template! }
    : tagOrOptions;

  return function (target: AnyClass, _context?: ClassDecoratorContext): void {
    componentTagMap.set(target, opts.tag);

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
