/** Hand-rolled SVG charts (no chart library): bar chart with target line, line chart with raw points. */
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { palette } from '@/lib/theme';

export interface BarDatum {
  key: string;
  label: string;
  /** null = no data → rendered as a faint stub, never as 0. */
  value: number | null;
  stack?: { value: number | null; color: string }[];
}

export function BarChart({ data, target, height = 160, color, labelEvery = 1 }: { data: BarDatum[]; target?: number; height?: number; color: string; labelEvery?: number }) {
  const [width, setWidth] = useState(0);
  const padTop = 12;
  const padBottom = 20;
  const chartH = height - padTop - padBottom;
  const max = Math.max(target ?? 0, ...data.map((d) => d.value ?? 0), 1) * 1.1;
  const slot = width > 0 ? width / data.length : 0;
  const barW = Math.max(2, Math.min(22, slot * 0.6));
  const y = (v: number) => padTop + chartH - (v / max) * chartH;

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {data.map((d, i) => {
            const x = i * slot + (slot - barW) / 2;
            if (d.value === null) {
              return <Rect key={d.key} x={x} y={padTop + chartH - 2} width={barW} height={2} rx={1} fill={palette.line} />;
            }
            if (d.stack && d.stack.some((s) => s.value !== null)) {
              let acc = 0;
              return (
                <G key={d.key}>
                  {d.stack.map((s, j) => {
                    const v = s.value ?? 0;
                    const top = y(acc + v);
                    const h = Math.max(0, y(acc) - top);
                    acc += v;
                    return <Rect key={j} x={x} y={top} width={barW} height={h} fill={s.color} />;
                  })}
                </G>
              );
            }
            const h = Math.max(2, padTop + chartH - y(d.value));
            return <Rect key={d.key} x={x} y={padTop + chartH - h} width={barW} height={h} rx={Math.min(3, barW / 2)} fill={color} />;
          })}
          {target ? (
            <>
              <Line x1={0} x2={width} y1={y(target)} y2={y(target)} stroke={palette.muted} strokeWidth={1} strokeDasharray="4 4" />
              <SvgText x={width - 2} y={y(target) - 4} fill={palette.muted} fontSize={10} textAnchor="end">
                {`target ${Math.round(target)}`}
              </SvgText>
            </>
          ) : null}
          {data.map((d, i) =>
            i % labelEvery === 0 || i === data.length - 1 ? (
              <SvgText key={`l-${d.key}`} x={i * slot + slot / 2} y={height - 4} fill={palette.muted} fontSize={10} textAnchor="middle">
                {d.label}
              </SvgText>
            ) : null,
          )}
        </Svg>
      ) : null}
    </View>
  );
}

export interface LinePoint {
  x: number; // day index
  y: number;
}

export function LineChart({
  points,
  line,
  height = 180,
  color,
  xLabels,
  unitLabel,
}: {
  points: LinePoint[];
  line: LinePoint[];
  height?: number;
  color: string;
  xLabels: { x: number; label: string }[];
  unitLabel: string;
}) {
  const [width, setWidth] = useState(0);
  const padL = 36;
  const padR = 8;
  const padT = 10;
  const padB = 20;
  const all = [...points, ...line];
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs, minX + 1);
  const rawMinY = Math.min(...ys);
  const rawMaxY = Math.max(...ys);
  const spanY = Math.max(1, rawMaxY - rawMinY);
  const minY = rawMinY - spanY * 0.15;
  const maxY = rawMaxY + spanY * 0.15;
  const w = width - padL - padR;
  const h = height - padT - padB;
  const sx = (x: number) => padL + ((x - minX) / (maxX - minX)) * w;
  const sy = (y: number) => padT + h - ((y - minY) / (maxY - minY)) * h;
  const path = line.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const ticks = [minY + (maxY - minY) * 0.2, (minY + maxY) / 2, maxY - (maxY - minY) * 0.2];

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 && all.length > 0 ? (
        <Svg width={width} height={height}>
          {ticks.map((t) => (
            <Line key={`g${t}`} x1={padL} x2={width - padR} y1={sy(t)} y2={sy(t)} stroke={palette.line} strokeWidth={1} />
          ))}
          {ticks.map((t) => (
            <SvgText key={`t${t}`} x={padL - 6} y={sy(t) + 3} fill={palette.muted} fontSize={10} textAnchor="end">
              {t.toFixed(1)}
            </SvgText>
          ))}
          <SvgText x={2} y={padT + 2} fill={palette.muted} fontSize={10}>
            {unitLabel}
          </SvgText>
          {points.map((p, i) => (
            <Circle key={`p${i}`} cx={sx(p.x)} cy={sy(p.y)} r={3} fill={palette.muted} />
          ))}
          {line.length > 1 ? <Path d={path} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {xLabels.map((l) => (
            <SvgText key={`x${l.x}`} x={sx(l.x)} y={height - 4} fill={palette.muted} fontSize={10} textAnchor="middle">
              {l.label}
            </SvgText>
          ))}
        </Svg>
      ) : null}
    </View>
  );
}
