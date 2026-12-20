import { collectEdgeBandingIds } from './collect-edge-banding-ids';

describe('collectEdgeBandingIds', () => {
  it('devuelve un conjunto vacío sin tapacantos', () => {
    expect(collectEdgeBandingIds({ defaultEdgeBandingId: null, overrides: {} }).size).toBe(0);
  });

  it('junta el tapacanto por defecto y los de cada lado sin repetir', () => {
    const ids = collectEdgeBandingIds({
      defaultEdgeBandingId: 'a',
      overrides: {
        'panel-left': { L1: 'b', L2: null, A1: 'a' },
        'panel-right': { A2: 'c' },
      },
    });
    expect([...ids].sort()).toEqual(['a', 'b', 'c']);
  });

  it('ignora los nulos', () => {
    const ids = collectEdgeBandingIds({
      defaultEdgeBandingId: null,
      overrides: { 'panel-top': { L1: null } },
    });
    expect(ids.size).toBe(0);
  });
});
