/**
 * Shared SVG shape geometry helpers for BoardFlow and WordFlow.
 * Single source of truth for polygons, flowchart paths, gradient vectors,
 * and stroke dash patterns.
 */

export const POLYGON_TYPES = new Set([
  'triangle',
  'diamond',
  'hexagon',
  'star',
  'parallelogram',
]);

export const FLOWCHART_TYPES = new Set(['document', 'database', 'cloud']);

export function getGradientVector(angleDeg) {
  const rad = ((Number(angleDeg) || 0) * Math.PI) / 180;
  const x1 = Math.round((0.5 - 0.5 * Math.cos(rad)) * 100);
  const y1 = Math.round((0.5 - 0.5 * Math.sin(rad)) * 100);
  const x2 = Math.round((0.5 + 0.5 * Math.cos(rad)) * 100);
  const y2 = Math.round((0.5 + 0.5 * Math.sin(rad)) * 100);
  return { x1: `${x1}%`, y1: `${y1}%`, x2: `${x2}%`, y2: `${y2}%` };
}

export function applyFillIndicator(indicatorEl, shape) {
  if (!indicatorEl || !shape) return;
  const isGradient =
    shape.fillType === 'gradient' && shape.gradientStart && shape.gradientEnd;
  if (isGradient) {
    // CSS linear-gradient 0deg points up; SVG getGradientVector 0deg points right.
    const cssAngle = (((Number(shape.gradientAngle ?? 45) + 90) % 360) + 360) % 360;
    indicatorEl.style.background = `linear-gradient(${cssAngle}deg, ${shape.gradientStart}, ${shape.gradientEnd})`;
    indicatorEl.title = 'Gradient fill';
  } else {
    indicatorEl.style.background = '';
    indicatorEl.style.backgroundColor =
      shape.fillColor === 'none' ? 'transparent' : shape.fillColor || '#ffffff';
    indicatorEl.title = shape.fillColor === 'none' ? 'No fill' : '';
  }
}

export function getStrokeDashArray(style, strokeWidth) {
  const w = Math.max(1, Number(strokeWidth) || 2);
  if (style === 'dashed') return `${w * 3.2},${w * 2}`;
  if (style === 'dotted') return `${w},${w * 2}`;
  return '';
}

export function buildPolygonPoints(shape) {
  const w = shape.w;
  const h = shape.h;
  if (shape.type === 'triangle') return `${w / 2},2 ${w - 2},${h - 2} 2,${h - 2}`;
  if (shape.type === 'diamond') return `${w / 2},2 ${w - 2},${h / 2} ${w / 2},${h - 2} 2,${h / 2}`;
  if (shape.type === 'parallelogram') {
    const skew = Math.min(24, w * 0.18);
    return `${skew},2 ${w - 2},2 ${w - skew},${h - 2} 2,${h - 2}`;
  }
  if (shape.type === 'hexagon') {
    return `${w * 0.25},2 ${w * 0.75},2 ${w - 2},${h / 2} ${w * 0.75},${h - 2} ${w * 0.25},${h - 2} 2,${h / 2}`;
  }
  if (shape.type === 'star') {
    const pts = [];
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2 - 2;
    const ry = h / 2 - 2;
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? 1 : 0.42;
      const a = (-90 + i * 36) * (Math.PI / 180);
      pts.push(`${(cx + rx * r * Math.cos(a)).toFixed(1)},${(cy + ry * r * Math.sin(a)).toFixed(1)}`);
    }
    return pts.join(' ');
  }
  return '';
}

export function buildFlowchartPaths(shape) {
  const w = shape.w;
  const h = shape.h;
  if (shape.type === 'document') {
    const waveY = h - Math.max(10, h * 0.16);
    return [
      `M 2 2 L ${w - 2} 2 L ${w - 2} ${waveY} Q ${w * 0.75} ${waveY - 12} ${w * 0.5} ${waveY} T 2 ${waveY} Z`,
    ];
  }
  if (shape.type === 'database') {
    const ry = Math.min(16, Math.max(8, h * 0.14));
    return [
      `M 2 ${ry + 2} A ${(w - 4) / 2} ${ry} 0 0 1 ${w - 2} ${ry + 2} L ${w - 2} ${h - ry - 2} A ${(w - 4) / 2} ${ry} 0 0 1 2 ${h - ry - 2} Z`,
      `M 2 ${ry + 2} A ${(w - 4) / 2} ${ry} 0 0 0 ${w - 2} ${ry + 2}`,
    ];
  }
  if (shape.type === 'cloud') {
    return [
      `M ${w * 0.25} ${h * 0.78} ` +
        `C ${w * 0.08} ${h * 0.78}, ${w * 0.04} ${h * 0.56}, ${w * 0.16} ${h * 0.45} ` +
        `C ${w * 0.14} ${h * 0.22}, ${w * 0.34} ${h * 0.1}, ${w * 0.5} ${h * 0.2} ` +
        `C ${w * 0.62} ${h * 0.08}, ${w * 0.84} ${h * 0.18}, ${w * 0.82} ${h * 0.42} ` +
        `C ${w * 0.96} ${h * 0.48}, ${w * 0.94} ${h * 0.78}, ${w * 0.76} ${h * 0.78} Z`,
    ];
  }
  return [];
}
