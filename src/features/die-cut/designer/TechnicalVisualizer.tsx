import { useId, useRef, useState, type ReactNode } from "react";
import { FIXED_CUTTING_PLATE_MARGIN_MM, formatMm, type DieSpecification, type LayoutCalculation, type PressProfile } from "../../../domain/die-cut/engine";
import type { DesignerText } from "./designerText";

export type Layers = { machine: boolean; plate: boolean; margins: boolean; labels: boolean; measurements: boolean };

// Ported from legacy TechnicalVisualizer (DigitalDieDesigner.tsx lines 75-143).
// Geometry, scale and drawing order are unchanged. Suite differences: SVG
// marker/pattern ids are namespaced per instance (useId) and text is localized.
export function TechnicalVisualizer({ die, press, calc, layers, webWidthMm, controls, text }: {
  die: DieSpecification; press: PressProfile; calc: LayoutCalculation; layers: Layers; webWidthMm?: number; controls?: ReactNode; text: DesignerText;
}) {
  const uid = useId().replace(/:/g, "");
  const arrowId = `dd-arrow-${uid}`;
  const gridId = `dd-grid-${uid}`;
  const topWebMarginMm = 18;
  const bottomWebMarginMm = 18;
  const minimumWebHeightMm = 220;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const printableWidthMm = press.maxPrintableWidthMm;
  const webWidth = webWidthMm && webWidthMm > 0 ? Math.max(webWidthMm, printableWidthMm) : printableWidthMm;
  const printableOffsetX = Math.max((webWidth - printableWidthMm) / 2, 0);
  const height = Math.max(calc.plateRepeatMm + topWebMarginMm + bottomWebMarginMm, minimumWebHeightMm);
  const padding = 42;
  const viewW = webWidth + padding * 2;
  const viewH = height + padding * 2;
  const labelW = calc.effectiveLabelWidthMm;
  const labelH = calc.effectiveLabelLengthMm;
  const startX = printableOffsetX + calc.leftOffsetMm;
  const plateStartY = topWebMarginMm;
  const labelStartY = plateStartY + calc.leadingPlateMarginMm;
  const plateMargin = FIXED_CUTTING_PLATE_MARGIN_MM;
  const plateMarginX = startX - plateMargin;
  const plateMarginY = labelStartY - plateMargin;
  const plateMarginW = calc.occupiedWidthMm + plateMargin * 2;
  const plateMarginH = calc.occupiedLabelLengthMm + plateMargin * 2;
  const arrow = `url(#${arrowId})`;
  return <div className="dd-visualizer">
    <div className="dd-visual-controls">
      <div className="dd-layer-menu">{controls}</div>
      <div className="dd-drawing-toolbar" aria-label={text.drawingControls}>
        <button type="button" onClick={() => { setZoom((z) => Math.min(z * 1.2, 3)); }} aria-label={text.zoomIn}>＋</button>
        <button type="button" onClick={() => { setZoom((z) => Math.max(z / 1.2, .5)); }} aria-label={text.zoomOut}>−</button>
        <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>{text.fit}</button>
        <span>{Math.round(zoom * 100)}%</span>
      </div>
    </div>
    <svg className="dd-svg" viewBox={`${String(-padding)} ${String(-padding)} ${String(viewW)} ${String(viewH)}`} role="img" aria-label={text.svgLabel(die.layout.labelsAcross, die.layout.labelsAround)}
      onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { const start = drag.current; if (start) setPan({ x: start.px + (e.clientX - start.x) / zoom, y: start.py + (e.clientY - start.y) / zoom }); }}
      onPointerUp={() => { drag.current = null; }}>
      <defs>
        <marker id={arrowId} markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="currentColor" /></marker>
        <pattern id={gridId} width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#dbe4e7" strokeWidth=".35" /></pattern>
      </defs>
      <g transform={`translate(${String(pan.x)} ${String(pan.y)}) scale(${String(zoom)})`}>
        <rect x="0" y="0" width={webWidth} height={height} fill="#f8fbfb" />
        <rect x="0" y="0" width={webWidth} height={height} fill={`url(#${gridId})`} />
        {webWidth > printableWidthMm && <rect x="0" y="0" width={webWidth} height={height} className="dd-web-boundary" />}
        {layers.machine && <rect x={printableOffsetX} y="0" width={printableWidthMm} height={height} className={`dd-press-boundary ${calc.fitsPressWidth ? "" : "invalid"}`} />}
        {layers.margins && <rect x={plateMarginX} y={plateMarginY} width={plateMarginW} height={plateMarginH} className="dd-plate-margin-zone" />}
        {layers.plate && <rect x={startX} y={plateStartY} width={calc.occupiedWidthMm} height={calc.plateRepeatMm} className="dd-plate-boundary" />}
        {layers.labels && Array.from({ length: Math.max(0, die.layout.labelsAround) }).flatMap((_, row) => Array.from({ length: Math.max(0, die.layout.labelsAcross) }).map((__, col) => {
          const x = startX + col * (labelW + die.layout.gapAcrossMm);
          const y = labelStartY + row * (labelH + die.layout.gapAroundMm);
          const className = `dd-cut-path ${calc.errors.length ? "invalid" : ""}`;
          const key = `${String(row)}-${String(col)}`;
          if (die.label.shape === "circle") return <circle key={key} cx={x + labelW / 2} cy={y + labelH / 2} r={labelW / 2} className={className} />;
          if (die.label.shape === "ellipse") return <ellipse key={key} cx={x + labelW / 2} cy={y + labelH / 2} rx={labelW / 2} ry={labelH / 2} className={className} />;
          return <rect key={key} x={x} y={y} width={labelW} height={labelH} rx={die.label.shape === "roundedRectangle" ? die.label.cornerRadiusMm : 0} className={className} />;
        }))}
        {layers.measurements && <>
          <g className="dd-dimension"><line x1={printableOffsetX} y1="-12" x2={printableOffsetX + printableWidthMm} y2="-12" markerStart={arrow} markerEnd={arrow} /><text x={printableOffsetX + printableWidthMm / 2} y="-17">{text.printableWidth} {formatMm(printableWidthMm)}</text></g>
          {webWidth > printableWidthMm && <g className="dd-dimension"><line x1="0" y1="-24" x2={webWidth} y2="-24" markerStart={arrow} markerEnd={arrow} /><text x={webWidth / 2} y="-29">{text.webWidth} {formatMm(webWidth)}</text></g>}
          <g className="dd-dimension"><line x1={startX} y1={height + 12} x2={startX + calc.occupiedWidthMm} y2={height + 12} markerStart={arrow} markerEnd={arrow} /><text x={startX + calc.occupiedWidthMm / 2} y={height + 27}>{text.occupied} {formatMm(calc.occupiedWidthMm)}</text></g>
          <text x={startX + labelW / 2} y={labelStartY + labelH / 2} className="dd-label-measure" transform={`rotate(-90 ${String(startX + labelW / 2)} ${String(labelStartY + labelH / 2)})`}>{formatMm(labelW)} × {formatMm(labelH)}</text>
        </>}
        <g className="dd-web-arrow" transform={`translate(${String(webWidth + 18)} ${String(height / 2 - 35)})`}><line x1="0" y1="0" x2="0" y2="60" markerEnd={arrow} /><text transform="rotate(90 9 30)" x="9" y="30">{text.webDirection}</text></g>
      </g>
    </svg>
    <div className="dd-legend"><span><i className="dd-blue" />{text.legendPrintable}</span><span><i className="dd-purple" />{text.legendRepeat}</span><span><i className="dd-amber" />{text.legendMargin}</span><span><i className="dd-black" />{text.legendCut}</span></div>
  </div>;
}
