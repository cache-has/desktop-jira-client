import { useMemo, type Ref } from "react";
import type { PhaseSegment, BlockedInterval } from "../../types/timeline";
import { BLOCKED_COLOR, LEGEND } from "../../lib/timeline/config";
import {
  MS_PER_DAY,
  PX_PER_DAY,
  startOfDay,
  addDays,
  axisTicks,
  monthBands,
  type Zoom,
} from "../../lib/timeline/scale";

export interface GanttActivityRow {
  issueKey: string;
  summary: string;
  start: number | null;
  finish: number | null;
  segments: PhaseSegment[];
  blocked: BlockedInterval[];
  plannedStart?: number;
  plannedEnd?: number;
}

export interface GanttStageGroup {
  stage: { id: string; name: string; color: string };
  rows: GanttActivityRow[];
}

export interface GanttRollup {
  actualStart: number | null;
  actualEnd: number | null;
  plannedStart?: number;
  plannedEnd?: number;
}

export interface GanttProjectGroup {
  project: { id: string; name: string; color: string; collapsed?: boolean };
  stages: GanttStageGroup[];
  rollup: GanttRollup;
}

interface GanttChartProps {
  projects: GanttProjectGroup[];
  zoom: Zoom;
  now?: number;
  svgRef?: Ref<SVGSVGElement>;
  onToggleProject?: (projectId: string) => void;
}

const LABEL_W = 260;
const BAR_H = 14;
const ROLLUP_H = 11;
const ROW_H = 28;
const STAGE_H = 24;
const PROJECT_H = 30;
const HEADER_H = 48;
const LEGEND_H = 38;
const RIGHT_PAD = 28;
const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

type Band =
  | { kind: "project"; y: number; group: GanttProjectGroup }
  | { kind: "stage"; y: number; stage: GanttStageGroup["stage"] }
  | { kind: "activity"; y: number; row: GanttActivityRow; clipIdx: number };

export function GanttChart({ projects, zoom, now = Date.now(), svgRef, onToggleProject }: GanttChartProps) {
  const model = useMemo(() => {
    // Domain spans every dated thing, independent of collapse so the axis is stable.
    const stamps: number[] = [now];
    const pushRow = (r: GanttActivityRow) => {
      if (r.start != null) stamps.push(r.start);
      if (r.finish != null) stamps.push(r.finish);
      if (r.start != null && r.finish == null) stamps.push(now);
      if (r.plannedStart != null) stamps.push(r.plannedStart);
      if (r.plannedEnd != null) stamps.push(r.plannedEnd);
      for (const s of r.segments) stamps.push(s.start, s.end);
      for (const b of r.blocked) stamps.push(b.start, b.end);
    };
    for (const pg of projects) {
      for (const sg of pg.stages) for (const r of sg.rows) pushRow(r);
      const ru = pg.rollup;
      if (ru.actualStart != null) stamps.push(ru.actualStart);
      if (ru.actualEnd != null) stamps.push(ru.actualEnd);
      if (ru.plannedStart != null) stamps.push(ru.plannedStart);
      if (ru.plannedEnd != null) stamps.push(ru.plannedEnd);
    }

    const pxPerDay = PX_PER_DAY[zoom];
    const min = stamps.length ? Math.min(...stamps) : now;
    const max = stamps.length ? Math.max(...stamps) : addDays(now, 30);
    const padDays = zoom === "day" ? 2 : zoom === "week" ? 4 : 10;
    const domainStart = addDays(startOfDay(min), -padDays);
    const domainEnd = addDays(startOfDay(max), padDays);
    const totalDays = Math.max(1, Math.round((domainEnd - domainStart) / MS_PER_DAY));
    const chartWidth = totalDays * pxPerDay;
    const x = (ms: number) => LABEL_W + ((ms - domainStart) / MS_PER_DAY) * pxPerDay;

    // Vertical layout walk.
    const bands: Band[] = [];
    let y = HEADER_H;
    let clipIdx = 0;
    for (const pg of projects) {
      bands.push({ kind: "project", y, group: pg });
      y += PROJECT_H;
      if (!pg.project.collapsed) {
        for (const sg of pg.stages) {
          if (sg.rows.length === 0) continue;
          bands.push({ kind: "stage", y, stage: sg.stage });
          y += STAGE_H;
          for (const row of sg.rows) {
            bands.push({ kind: "activity", y, row, clipIdx });
            clipIdx += 1;
            y += ROW_H;
          }
        }
      }
    }

    return {
      x,
      domainStart,
      domainEnd,
      bands,
      bodyBottom: y,
      width: LABEL_W + chartWidth + RIGHT_PAD,
      height: y + LEGEND_H,
      ticks: axisTicks(domainStart, domainEnd, zoom),
      months: monthBands(domainStart, domainEnd),
    };
  }, [projects, zoom, now]);

  const { x, width, height, bands, bodyBottom } = model;
  const todayX = x(now);
  const showToday = now >= model.domainStart && now <= model.domainEnd;
  const activityBands = bands.filter((b): b is Extract<Band, { kind: "activity" }> => b.kind === "activity");

  return (
    <svg
      ref={svgRef}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      xmlns="http://www.w3.org/2000/svg"
      style={{ fontFamily: FONT, background: "#ffffff" }}
    >
      <defs>
        <pattern id="blockedHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill={BLOCKED_COLOR} fillOpacity={0.12} />
          <line x1="0" y1="0" x2="0" y2="6" stroke={BLOCKED_COLOR} strokeWidth="2" strokeOpacity={0.55} />
        </pattern>
        {activityBands.map(({ row, y, clipIdx }) => {
          if (row.start == null) return null;
          const end = row.finish ?? now;
          const bx = x(row.start);
          const bw = Math.max(2, x(end) - bx);
          const by = y + (ROW_H - BAR_H) / 2;
          return (
            <clipPath key={clipIdx} id={`bar-clip-${clipIdx}`}>
              <rect x={bx} y={by} width={bw} height={BAR_H} rx={4} />
            </clipPath>
          );
        })}
      </defs>

      <rect x={0} y={0} width={width} height={height} fill="#ffffff" />

      {/* month bands */}
      {model.months.map((b, i) => (
        <g key={`band-${i}`}>
          <rect
            x={x(b.startMs)}
            y={0}
            width={Math.max(0, x(b.endMs) - x(b.startMs))}
            height={HEADER_H}
            fill={i % 2 === 0 ? "#f4f5f7" : "#ffffff"}
          />
          <text x={x(b.startMs) + 6} y={16} fontSize={11} fontWeight={600} fill="#5e6c84">
            {b.label}
          </text>
        </g>
      ))}

      {/* axis ticks + gridlines */}
      {model.ticks.map((t, i) => {
        const tx = x(t.ms);
        return (
          <g key={`tick-${i}`}>
            <line x1={tx} y1={HEADER_H} x2={tx} y2={bodyBottom} stroke="#ebecf0" strokeWidth={1} />
            <text x={tx + 2} y={HEADER_H - 6} fontSize={10} fill="#7a869a">
              {t.label}
            </text>
          </g>
        );
      })}

      <line x1={0} y1={HEADER_H} x2={width} y2={HEADER_H} stroke="#dfe1e6" strokeWidth={1} />
      <line x1={LABEL_W} y1={0} x2={LABEL_W} y2={bodyBottom} stroke="#dfe1e6" strokeWidth={1} />

      {/* bands */}
      {bands.map((band, i) => {
        if (band.kind === "project") {
          const { project, rollup } = band.group;
          const cy = band.y + PROJECT_H / 2;
          const ry = band.y + (PROJECT_H - ROLLUP_H) / 2;
          return (
            <g key={`p-${project.id}`}>
              <rect x={0} y={band.y} width={width} height={PROJECT_H} fill="#f4f5f7" />
              <rect x={0} y={band.y} width={5} height={PROJECT_H} fill={project.color} />
              {/* clickable label region toggles collapse */}
              <g style={{ cursor: onToggleProject ? "pointer" : "default" }} onClick={() => onToggleProject?.(project.id)}>
                <rect x={0} y={band.y} width={LABEL_W} height={PROJECT_H} fill="transparent" />
                <text x={16} y={cy + 4} fontSize={11} fill="#5e6c84">
                  {project.collapsed ? "▸" : "▾"}
                </text>
                <text x={30} y={cy + 4} fontSize={12.5} fontWeight={700} fill="#172b4d">
                  {truncate(project.name, 28)}
                </text>
              </g>
              {/* roll-up bar (always shown) */}
              {rollup.plannedStart != null && rollup.plannedEnd != null && (
                <rect
                  x={x(rollup.plannedStart)}
                  y={ry - 2}
                  width={Math.max(2, x(rollup.plannedEnd) - x(rollup.plannedStart))}
                  height={ROLLUP_H + 4}
                  rx={4}
                  fill="none"
                  stroke="#a5adba"
                  strokeWidth={1}
                  strokeDasharray="3 2"
                />
              )}
              {rollup.actualStart != null && rollup.actualEnd != null && (
                <rect
                  x={x(rollup.actualStart)}
                  y={ry}
                  width={Math.max(2, x(rollup.actualEnd) - x(rollup.actualStart))}
                  height={ROLLUP_H}
                  rx={4}
                  fill={project.color}
                  fillOpacity={0.85}
                />
              )}
            </g>
          );
        }

        if (band.kind === "stage") {
          return (
            <g key={`s-${band.stage.id}-${i}`}>
              <rect x={0} y={band.y} width={width} height={STAGE_H} fill="#fafbfc" />
              <rect x={LABEL_W - 0} y={band.y} width={0} height={STAGE_H} fill="none" />
              <rect x={30} y={band.y + STAGE_H / 2 - 5} width={10} height={10} rx={2} fill={band.stage.color} />
              <text x={46} y={band.y + STAGE_H / 2 + 4} fontSize={11.5} fontWeight={600} fill="#172b4d">
                {truncate(band.stage.name, 30)}
              </text>
            </g>
          );
        }

        // activity
        const { row, y, clipIdx } = band;
        const by = y + (ROW_H - BAR_H) / 2;
        const started = row.start != null;
        const end = row.finish ?? now;
        return (
          <g key={`a-${clipIdx}`}>
            <line x1={0} y1={y + ROW_H} x2={width} y2={y + ROW_H} stroke="#f4f5f7" strokeWidth={1} />
            <text x={46} y={y + ROW_H / 2 + 4} fontSize={11} fill="#172b4d">
              {row.issueKey ? (
                <>
                  <tspan fontWeight={700}>{row.issueKey}</tspan>
                  <tspan fill="#5e6c84">{"  " + truncate(row.summary, 24)}</tspan>
                </>
              ) : (
                <tspan fill="#5e6c84">{"◇ " + truncate(row.summary, 30)}</tspan>
              )}
            </text>

            {row.plannedStart != null && row.plannedEnd != null && (
              <rect
                x={x(row.plannedStart)}
                y={by - 3}
                width={Math.max(2, x(row.plannedEnd) - x(row.plannedStart))}
                height={BAR_H + 6}
                rx={5}
                fill="none"
                stroke="#a5adba"
                strokeWidth={1}
                strokeDasharray="3 2"
              />
            )}

            {started ? (
              <g clipPath={`url(#bar-clip-${clipIdx})`}>
                <rect x={x(row.start!)} y={by} width={Math.max(2, x(end) - x(row.start!))} height={BAR_H} fill="#dfe1e6" />
                {row.segments.map((s, si) => (
                  <rect key={si} x={x(s.start)} y={by} width={Math.max(1, x(s.end) - x(s.start))} height={BAR_H} fill={s.color} />
                ))}
                {row.blocked.map((b, bi) => (
                  <rect key={`b-${bi}`} x={x(b.start)} y={by} width={Math.max(1, x(b.end) - x(b.start))} height={BAR_H} fill="url(#blockedHatch)" />
                ))}
              </g>
            ) : (
              !row.plannedStart && (
                <text x={LABEL_W + 8} y={y + ROW_H / 2 + 4} fontSize={10} fontStyle="italic" fill="#a5adba">
                  not started
                </text>
              )
            )}

            {started && (
              <rect
                x={x(row.start!)}
                y={by}
                width={Math.max(2, x(end) - x(row.start!))}
                height={BAR_H}
                rx={4}
                fill="none"
                stroke="#091e4214"
                strokeWidth={1}
              />
            )}
          </g>
        );
      })}

      {showToday && (
        <g>
          <line x1={todayX} y1={HEADER_H} x2={todayX} y2={bodyBottom} stroke={BLOCKED_COLOR} strokeWidth={1.5} strokeDasharray="4 3" />
          <text x={todayX + 3} y={HEADER_H + 10} fontSize={9} fontWeight={700} fill={BLOCKED_COLOR}>
            TODAY
          </text>
        </g>
      )}

      {/* legend */}
      <g transform={`translate(14, ${bodyBottom + 16})`}>
        {LEGEND.map((item, i) => (
          <g key={item.label} transform={`translate(${i * 120}, 0)`}>
            <rect x={0} y={-9} width={14} height={12} rx={2} fill={item.hatched ? "url(#blockedHatch)" : item.color} />
            {item.hatched && <rect x={0} y={-9} width={14} height={12} rx={2} fill="none" stroke={BLOCKED_COLOR} strokeOpacity={0.4} />}
            <text x={20} y={1} fontSize={11} fill="#5e6c84">
              {item.label}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
