import { Html } from '@react-three/drei';
import type { FurnitureModule } from '@/store/furnitureTypes';
import { innerVerticalShelfBounds, MIN_COMPARTMENT_WIDTH_M, newId } from '@/lib/furnitureStructure';
import { useAppStore } from '@/store/useAppStore';
import { EditableDimension } from '@/components/EditableDimension';

/** Coincide con el selector en `FurnitureEditor` (clic fuera no deselecciona las cotas HTML). */
const HTML_WRAPPER_CLASS = 'f3d-html-overlay';

const labelClass =
  'pointer-events-auto select-none whitespace-nowrap rounded border border-stone-400/80 bg-white/95 px-1.5 py-0.5 font-mono text-[10px] font-medium text-stone-800 shadow-sm';

type Props = { mod: FurnitureModule };

/**
 * Cotas 3D editables: ancho total, alto, fondo, vanos y tramos verticales.
 */
export function DimensionLabels({ mod }: Props) {
  const unit = useAppStore((s) => s.dimensionDisplayUnit);
  const updateFurnitureModule = useAppStore((s) => s.updateFurnitureModule);
  const updateCompartmentWidth = useAppStore((s) => s.updateCompartmentWidth);
  const setSectionHeightInModule = useAppStore((s) => s.setSectionHeightInModule);

  const W = mod.width;
  const H = mod.height;
  const D = mod.depth;
  const { yMin, yMax } = innerVerticalShelfBounds(mod);

  const onTotalW = (m: number) => {
    const minTotal = mod.compartments.length * MIN_COMPARTMENT_WIDTH_M;
    updateFurnitureModule(mod.id, { width: Math.max(minTotal, m) });
  };
  const onTotalH = (m: number) => updateFurnitureModule(mod.id, { height: Math.max(0.08, m) });
  const onDepth = (m: number) => updateFurnitureModule(mod.id, { depth: Math.max(0.08, m) });

  return (
    <group>
      <Html wrapperClass={HTML_WRAPPER_CLASS} position={[0, 0.04, D / 2 + 0.06]} center>
        <div className={labelClass}>
          <span className="mr-1 text-stone-600">Ancho</span>
          <EditableDimension
            value={W}
            displayUnit={unit}
            onChange={onTotalW}
            title="Ancho total"
            className="!text-[10px]"
          />
        </div>
      </Html>

      <Html wrapperClass={HTML_WRAPPER_CLASS} position={[-W / 2 - 0.1, H * 0.48, D / 2 + 0.04]} center>
        <div className={labelClass}>
          <span className="mr-1 text-stone-600">Alto</span>
          <EditableDimension
            value={H}
            displayUnit={unit}
            onChange={onTotalH}
            title="Alto total"
            className="!text-[10px]"
          />
        </div>
      </Html>

      <Html wrapperClass={HTML_WRAPPER_CLASS} position={[W / 2 + 0.1, H * 0.35, 0]} center>
        <div className={labelClass}>
          <span className="mr-1 text-stone-600">Fondo</span>
          <EditableDimension
            value={D}
            displayUnit={unit}
            onChange={onDepth}
            title="Fondo"
            className="!text-[10px]"
          />
        </div>
      </Html>

      {mod.compartments.map((comp, i) => {
        const cw = comp.width;
        let acc = -W / 2;
        for (let j = 0; j < i; j++) acc += mod.compartments[j].width;
        const x = acc + cw / 2;
        return (
          <Html wrapperClass={HTML_WRAPPER_CLASS} key={comp.id} position={[x, 0.035, D / 2 + 0.05]} center>
            <div className={`${labelClass} text-[9px]`}>
              <span className="mr-0.5 text-stone-600">V{i + 1}:</span>
              <EditableDimension
                value={cw}
                displayUnit={unit}
                onChange={(m) => updateCompartmentWidth(mod.id, comp.id, m)}
                title={`Ancho vano ${i + 1}`}
                className="!text-[9px]"
              />
            </div>
          </Html>
        );
      })}

      {mod.compartments.flatMap((comp) => {
        const idx = mod.compartments.findIndex((c) => c.id === comp.id);
        const cx =
          -W / 2 +
          mod.compartments.slice(0, idx < 0 ? 0 : idx).reduce((s, c) => s + c.width, 0) +
          comp.width / 2;

        const secs = comp.sections?.length ? comp.sections : [];
        const innerH = yMax - yMin;

        if (secs.length === 0) {
          return (
            <Html
              wrapperClass={HTML_WRAPPER_CLASS}
              key={`${comp.id}-seg-fallback`}
              position={[cx + comp.width * 0.25, (yMin + yMax) / 2, D / 2 + 0.04]}
              center
            >
              <div className={`${labelClass} text-[8px] text-stone-700`}>
                <EditableDimension
                  value={innerH}
                  displayUnit={unit}
                  onChange={(m) => {
                    updateFurnitureModule(mod.id, {
                      compartments: mod.compartments.map((col) =>
                        col.id !== comp.id ? col : { ...col, sections: [{ id: newId(), height: m }] },
                      ),
                    });
                  }}
                  prefix="Hueco "
                  title="Alto útil del vano"
                  className="!text-[8px]"
                />
              </div>
            </Html>
          );
        }

        let cum = yMin;
        return secs.map((sec, j) => {
          const yMid = cum + sec.height / 2;
          cum += sec.height;
          let prefix = '';
          if (secs.length === 1) prefix = 'Hueco ';
          else if (j === 0) prefix = '↓ ';
          else if (j === secs.length - 1) prefix = '↑ ';
          return (
            <Html
              wrapperClass={HTML_WRAPPER_CLASS}
              key={`${comp.id}-seg-${sec.id}`}
              position={[cx + comp.width * 0.25, yMid, D / 2 + 0.04]}
              center
            >
              <div className={`${labelClass} text-[8px] text-stone-700`}>
                <EditableDimension
                  value={sec.height}
                  displayUnit={unit}
                  onChange={(m) => setSectionHeightInModule(mod.id, comp.id, j, m)}
                  prefix={prefix}
                  title="Alto del hueco"
                  className="!text-[8px]"
                />
              </div>
            </Html>
          );
        });
      })}
    </group>
  );
}
