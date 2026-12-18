import { Window } from 'happy-dom';
import {
  applyBindings,
  cleanNode,
  component,
  componentTag,
  components,
  descriptorFor,
  getComponentTag,
  Observable,
  reactive,
  type ComponentDescriptor,
} from '#src/index.js';

const window = new Window();
const document = window.document;
(globalThis as Record<string, unknown>).document = document;

function createElement(tag: string, attrs: Record<string, string> = {}): Element {
  const el = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    el.setAttribute(key, val);
  }
  return el as unknown as Element;
}

describe('component descriptors', () => {
  afterEach(() => {
    components._resetForTesting();
  });

  describe('descriptorFor', () => {
    it('resolves the tag from a class registered with @component', () => {
      @component({ tag: 'desc-decorated', template: '<span></span>', synchronous: true })
      class Decorated {
        @reactive accessor title = '';
      }

      expect(descriptorFor(Decorated, { title: 'Hi' })).toEqual({
        name: 'desc-decorated',
        params: { title: 'Hi' },
      });
    });

    it('resolves the tag from a class registered with components.register', () => {
      class Registered {
        label = '';
      }

      components.register('desc-registered', {
        template: '<span></span>',
        viewModel: Registered,
        synchronous: true,
      });

      expect(getComponentTag(Registered)).toBe('desc-registered');
      expect(descriptorFor(Registered, { label: 'Box' })).toEqual({
        name: 'desc-registered',
        params: { label: 'Box' },
      });
    });

    it('resolves the tag from a nested { viewModel: Ctor } config', () => {
      class Nested {}

      components.register('desc-nested', {
        template: '<span></span>',
        viewModel: { viewModel: Nested },
        synchronous: true,
      });

      expect(descriptorFor(Nested)).toEqual({ name: 'desc-nested' });
    });

    it('omits params when none are passed', () => {
      @component({ tag: 'desc-no-params', template: '<span></span>', synchronous: true })
      class NoParams {}

      expect(descriptorFor(NoParams)).toEqual({ name: 'desc-no-params' });
    });

    it('throws when the class is not registered', () => {
      class Plain {}
      expect(() => descriptorFor(Plain)).toThrowError(/not a registered component/);
    });

    it('throws for a subclass that has no registration of its own', () => {
      @component({ tag: 'desc-base', template: '<span></span>', synchronous: true })
      class Base {}

      class Sub extends Base {}

      expect(() => descriptorFor(Sub)).toThrowError(/not a registered component/);
    });

    it('uses a tag token as the component name', () => {
      class TokenBox {
        title = '';
      }
      const TokenBoxTag = componentTag<TokenBox>('desc-token');

      expect(descriptorFor(TokenBoxTag, { title: 'Hi' })).toEqual({
        name: 'desc-token',
        params: { title: 'Hi' },
      });
    });

    it('accepts a plain string when typed as any', () => {
      expect(descriptorFor<any>('desc-untyped', { anything: 1 })).toEqual({
        name: 'desc-untyped',
        params: { anything: 1 },
      });
    });
  });

  describe('register mapping', () => {
    it('throws when the same class is registered under a second tag', () => {
      class Shared {}

      components.register('desc-first', {
        template: '<span></span>',
        viewModel: Shared,
        synchronous: true,
      });

      expect(() => {
        components.register('desc-second', {
          template: '<span></span>',
          viewModel: Shared,
          synchronous: true,
        });
      }).toThrowError(/already registered/);

      expect(components.isRegistered('desc-second')).toBe(false);
      expect(getComponentTag(Shared)).toBe('desc-first');
    });

    it('clears the class mapping on unregister so the class can be registered again', () => {
      class Reusable {}

      components.register('desc-reuse-a', {
        template: '<span></span>',
        viewModel: Reusable,
        synchronous: true,
      });
      components.unregister('desc-reuse-a');

      expect(getComponentTag(Reusable)).toBeUndefined();

      components.register('desc-reuse-b', {
        template: '<span></span>',
        viewModel: Reusable,
        synchronous: true,
      });
      expect(descriptorFor(Reusable).name).toBe('desc-reuse-b');
    });
  });

  describe('@component tag tokens', () => {
    it('registers using a tag token and looks the class back up', () => {
      class TokenWidget {
        @reactive accessor title = '';
      }
      const TokenWidgetTag = componentTag<TokenWidget>('desc-token-widget');

      component(TokenWidgetTag, '<span data-bind="text: title"></span>')(TokenWidget);

      expect(components.isRegistered('desc-token-widget')).toBe(true);
      expect(getComponentTag(TokenWidget)).toBe('desc-token-widget');
      expect(descriptorFor(TokenWidgetTag, { title: 'Hi' }).name).toBe('desc-token-widget');
    });
  });

  describe('DOM integration', () => {
    it('renders a component from a descriptor', () => {
      @component({
        tag: 'desc-render',
        template: '<span data-bind="text: title"></span>',
        synchronous: true,
      })
      class RenderBox {
        @reactive accessor title = '';
      }

      const el = createElement('div', { 'data-bind': 'component: current' });
      document.body.appendChild(el as never);

      applyBindings({ current: descriptorFor(RenderBox, { title: 'Hello' }) }, el);

      expect(el.textContent).toContain('Hello');

      cleanNode(el);
      document.body.removeChild(el as never);
    });

    it('swaps components when an observable descriptor changes and disposes the old view model', () => {
      let disposeCount = 0;

      @component({ tag: 'desc-swap-a', template: '<span>A</span>', synchronous: true })
      class SwapA {
        dispose() { disposeCount++; }
      }

      @component({ tag: 'desc-swap-b', template: '<span>B</span>', synchronous: true })
      class SwapB {}

      const current = new Observable<ComponentDescriptor>(descriptorFor(SwapA));
      const el = createElement('div', { 'data-bind': 'component: current' });
      document.body.appendChild(el as never);

      applyBindings({ current }, el);
      expect(el.textContent).toContain('A');
      expect(disposeCount).toBe(0);

      current.set(descriptorFor(SwapB));

      expect(disposeCount).toBe(1);
      expect(el.textContent).toContain('B');

      cleanNode(el);
      document.body.removeChild(el as never);
    });

    it('wires observable params inside a descriptor two-way', () => {
      @component({
        tag: 'desc-twoway',
        template: '<span data-bind="text: value"></span>',
        synchronous: true,
      })
      class TwoWayBox {
        @reactive accessor value = '';
      }

      const shared = new Observable('initial');
      const el = createElement('div', { 'data-bind': 'component: current' });
      document.body.appendChild(el as never);

      applyBindings({ current: descriptorFor(TwoWayBox, { value: shared }) }, el);
      expect(el.textContent).toContain('initial');

      shared.set('updated');
      expect(el.textContent).toContain('updated');

      cleanNode(el);
      document.body.removeChild(el as never);
    });

    it('renders a component from a tag-token descriptor', () => {
      @component({
        tag: 'desc-token-render',
        template: '<span data-bind="text: title"></span>',
        synchronous: true,
      })
      class TokenRender {
        @reactive accessor title = '';
      }
      const TokenRenderTag = componentTag<TokenRender>('desc-token-render');

      const el = createElement('div', { 'data-bind': 'component: current' });
      document.body.appendChild(el as never);

      applyBindings({ current: descriptorFor(TokenRenderTag, { title: 'Token' }) }, el);
      expect(el.textContent).toContain('Token');

      cleanNode(el);
      document.body.removeChild(el as never);
    });
  });
});
