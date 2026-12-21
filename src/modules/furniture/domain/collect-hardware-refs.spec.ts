import { collectHardwareRefs } from './collect-hardware-refs';

describe('collectHardwareRefs', () => {
  it('reúne bisagra, manija y familia de correderas', () => {
    const refs = collectHardwareRefs({ hingeId: 'h1', slideFamily: 'telescopica-45', handleId: 'm1' });
    expect([...refs.ids].sort()).toEqual(['h1', 'm1']);
    expect([...refs.families]).toEqual(['telescopica-45']);
  });

  it('ignora los null y los campos ausentes', () => {
    const refs = collectHardwareRefs({ hingeId: null, slideFamily: null });
    expect(refs.ids.size).toBe(0);
    expect(refs.families.size).toBe(0);
    expect(collectHardwareRefs({}).ids.size).toBe(0);
  });

  it('no repite el id si bisagra y manija coinciden', () => {
    expect(collectHardwareRefs({ hingeId: 'x', handleId: 'x' }).ids.size).toBe(1);
  });
});
