import {
  componentParamsBrand,
  componentTag,
  Computed,
  descriptorFor,
  Observable,
  reactive,
  type ComponentDescriptor,
  type WithParams,
} from '#src/index.js';

class RadBox {
  @reactive accessor title = '';
  @reactive accessor expanded = false;
  size = 'md';
  count = new Observable(0);
  maybe: string | null = null;
  private svc = { id: 1 };

  get label() {
    return this.title;
  }

  toggle() {}
  onInit() {}
  onDescendantsComplete(_node: unknown) {}
  dispose() {}
}

class OtherBox {
  name = '';
}

interface ExplicitParams {
  title: string;
  expanded?: boolean;
}

class ExplicitBox implements WithParams<ExplicitParams> {
  declare readonly [componentParamsBrand]: ExplicitParams;
  title = '';
  expanded = false;
  extra = 1;
}

const RadBoxTag = componentTag<RadBox>('m-rad-box');

function _typeTests() {
  // Positive cases
  descriptorFor(RadBox, { title: 'Hi' });
  descriptorFor(RadBox, { title: new Observable('Hi'), expanded: new Computed(() => true) });
  descriptorFor(RadBox, { count: 5, size: 'lg' });
  descriptorFor(RadBox, { maybe: 'ok' });
  descriptorFor(RadBox, { maybe: null });
  descriptorFor(RadBoxTag, { title: 'Hi' });
  descriptorFor<any>('m-rad-box', { anything: 1 });
  descriptorFor(ExplicitBox, { title: 'Hi' });

  const mixed: ComponentDescriptor[] = [
    descriptorFor(RadBox, { title: 'Hi' }),
    descriptorFor(OtherBox, { name: 'there' }),
  ];
  void mixed;

  // @ts-expect-error method is not a param
  descriptorFor(RadBox, { toggle: () => {} });

  // @ts-expect-error readonly getter is not a param
  descriptorFor(RadBox, { label: 'x' });

  // @ts-expect-error private member is not a param
  descriptorFor(RadBox, { svc: null });

  // @ts-expect-error lifecycle hook is not a param
  descriptorFor(RadBox, { onInit: () => {} });

  // @ts-expect-error unknown param name
  descriptorFor(RadBox, { missing: true });

  // @ts-expect-error wrong param type
  descriptorFor(RadBox, { title: 5 });

  // @ts-expect-error union field does not accept Observable of one member
  descriptorFor(RadBox, { maybe: new Observable('ok') as Observable<string> | Observable<null> });

  // @ts-expect-error plain string requires an explicit <any>
  descriptorFor('m-rad-box', { title: 'Hi' });

  // @ts-expect-error tag token params are typed
  descriptorFor(RadBoxTag, { title: 5 });

  // @ts-expect-error WithParams replaces inferred params
  descriptorFor(ExplicitBox, { extra: 1 });

  // @ts-expect-error WithParams required field type
  descriptorFor(ExplicitBox, { title: 5 });

  // @ts-expect-error WithParams required field missing
  descriptorFor(ExplicitBox, { expanded: true });
}
void _typeTests;

describe('component descriptor types', () => {
  it('are checked by tsc', () => {
    expect(true).toBe(true);
  });
});
