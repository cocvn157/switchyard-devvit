import React from 'react';
import {
  CAR_SPECS,
  type CarId,
  type SwitchId,
  type YardAction,
  type YardEvaluation,
  type YardPuzzle,
  type YardState,
} from '../../shared/yardEngine';

interface YardSchematicProps {
  puzzle: YardPuzzle;
  state: YardState;
  evalRes: YardEvaluation;
  hintAction: YardAction | null;
  onToggleSwitch: (id: SwitchId) => void;
  onShuntEast: () => void;
  onShuntWest: () => void;
}

const WEST_Y = [76, 176, 276] as const;
const EAST_Y = [76, 176, 276] as const;

const SW_NODES: { id: SwitchId; code: string; x: number; y: number }[] = [
  { id: 1, code: 'SW2', x: 274, y: 176 },
  { id: 0, code: 'SW1', x: 326, y: 176 },
  { id: 2, code: 'SW3', x: 394, y: 176 },
  { id: 3, code: 'SW4', x: 446, y: 176 },
];

export const YardSchematic: React.FC<YardSchematicProps> = ({
  puzzle,
  state,
  evalRes,
  hintAction,
  onToggleSwitch,
  onShuntEast,
  onShuntWest,
}) => {
  const { activeWest, activeEast } = evalRes;
  const sw = state.switches;

  // Determine exact SVG paths for static base rails and active lined emerald route
  const westBranchPaths: Record<0 | 1 | 2, string> = {
    0: `M 28 ${WEST_Y[0]} L 222 ${WEST_Y[0]} C 246 ${WEST_Y[0]}, 254 ${WEST_Y[1]}, 274 ${WEST_Y[1]} L 326 ${WEST_Y[1]}`,
    1: `M 28 ${WEST_Y[1]} L 326 ${WEST_Y[1]}`,
    2: `M 28 ${WEST_Y[2]} L 222 ${WEST_Y[2]} C 266 ${WEST_Y[2]}, 296 ${WEST_Y[1]}, 326 ${WEST_Y[1]}`,
  };

  const eastBranchPaths: Record<3 | 4 | 5, string> = {
    3: `M 394 ${WEST_Y[1]} L 446 ${WEST_Y[1]} C 466 ${WEST_Y[1]}, 474 ${EAST_Y[0]}, 498 ${EAST_Y[0]} L 692 ${EAST_Y[0]}`,
    4: `M 394 ${WEST_Y[1]} L 692 ${EAST_Y[1]}`,
    5: `M 394 ${WEST_Y[1]} C 424 ${WEST_Y[1]}, 454 ${EAST_Y[2]}, 498 ${EAST_Y[2]} L 692 ${EAST_Y[2]}`,
  };

  const throatPath = `M 326 ${WEST_Y[1]} L 394 ${WEST_Y[1]}`;

  const renderSleepers = (x1: number, x2: number, y: number) => {
    const ties: React.ReactNode[] = [];
    for (let x = x1 + 8; x <= x2 - 8; x += 14) {
      ties.push(
        <line
          key={`${y}-${x}`}
          x1={x}
          y1={y - 7}
          x2={x}
          y2={y + 7}
          stroke="#CBD5E1"
          strokeWidth={2}
          strokeLinecap="round"
        />
      );
    }
    return ties;
  };

  const renderCar = (
    carId: CarId,
    x: number,
    y: number,
    opts: {
      clickable: boolean;
      onClick?: () => void;
      isMatched?: boolean;
      ariaLabel: string;
    }
  ) => {
    const spec = CAR_SPECS[carId];
    return (
      <g
        key={`${carId}-${x}-${y}`}
        transform={`translate(${x}, ${y - 16})`}
        onClick={opts.clickable ? opts.onClick : undefined}
        style={{ cursor: opts.clickable ? 'pointer' : 'default' }}
        role={opts.clickable ? 'button' : undefined}
        tabIndex={opts.clickable ? 0 : undefined}
        aria-label={opts.ariaLabel}
        onKeyDown={
          opts.clickable && opts.onClick
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  opts.onClick?.();
                }
              }
            : undefined
        }
      >
        {/* Couplers */}
        <rect x={-3} y={13} width={4} height={4} rx={1} fill="#475569" />
        <rect x={51} y={13} width={4} height={4} rx={1} fill="#475569" />
        {/* Car body */}
        <rect
          x={0}
          y={-2}
          width={52}
          height={31}
          rx={5}
          fill={spec.fill}
          stroke={opts.clickable ? '#F59E0B' : spec.stroke}
          strokeWidth={opts.clickable ? 2.2 : 1.5}
        />
        {/* Top roof rib */}
        <line
          x1={5}
          y1={1.5}
          x2={47}
          y2={1.5}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={1.5}
          strokeLinecap="round"
        />
        {/* Wheels */}
        <circle cx={12} cy={30} r={3.5} fill="#0F172A" stroke="#94A3B8" strokeWidth={1} />
        <circle cx={40} cy={30} r={3.5} fill="#0F172A" stroke="#94A3B8" strokeWidth={1} />
        {/* Car ID */}
        <text
          x={26}
          y={10.5}
          textAnchor="middle"
          dominantBaseline="central"
          fill={spec.textColor}
          fontSize={13}
          fontWeight={600}
          fontFamily="var(--font-mono)"
        >
          {spec.id}
        </text>
        {/* Cargo sublabel */}
        <text
          x={26}
          y={22}
          textAnchor="middle"
          dominantBaseline="central"
          fill="rgba(255,255,255,0.85)"
          fontSize={7}
          fontWeight={500}
          fontFamily="var(--font-sans)"
        >
          {spec.cargo.toUpperCase()}
        </text>
        {/* Exact target match pip */}
        {opts.isMatched && (
          <g transform="translate(42, -4)">
            <circle cx={6} cy={6} r={6} fill="#15803D" stroke="#FFFFFF" strokeWidth={1.5} />
            <path
              d="M3.5 6.2 L5.3 8 L8.7 4.2"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
      </g>
    );
  };

  const hintSwitchId = hintAction?.type === 'toggle' ? hintAction.switchId : null;

  return (
    <svg
      viewBox="0 0 720 340"
      className="yard-svg"
      role="img"
      aria-label="SwitchYard daily freight classification schematic"
    >
      {/* Subtle ballast grid background */}
      <rect x={0} y={0} width={720} height={340} rx={8} fill="#F8F7F4" />

      {/* Zone labels */}
      <text
        x={28}
        y={26}
        fill="#475569"
        fontSize={11}
        fontWeight={600}
        fontFamily="var(--font-sans)"
      >
        West Inbound Spurs (Shunt Right)
      </text>
      <text
        x={360}
        y={26}
        textAnchor="middle"
        fill="#475569"
        fontSize={11}
        fontWeight={600}
        fontFamily="var(--font-sans)"
      >
        Turnout Throat
      </text>
      <text
        x={692}
        y={26}
        textAnchor="end"
        fill="#475569"
        fontSize={11}
        fontWeight={600}
        fontFamily="var(--font-sans)"
      >
        East Outbound Manifest
      </text>

      {/* Rail sleepers on West & East spurs */}
      {[0, 1, 2].map((i) => (
        <g key={`ties-${i}`}>
          {renderSleepers(28, 222, WEST_Y[i])}
          {renderSleepers(498, 692, EAST_Y[i])}
        </g>
      ))}
      {renderSleepers(274, 446, WEST_Y[1])}

      {/* Base unlined rail beds */}
      {([0, 1, 2] as const).map((i) => (
        <path
          key={`base-w-${i}`}
          d={westBranchPaths[i]}
          fill="none"
          stroke="#94A3B8"
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {([3, 4, 5] as const).map((i) => (
        <path
          key={`base-e-${i}`}
          d={eastBranchPaths[i]}
          fill="none"
          stroke="#94A3B8"
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <path
        d={throatPath}
        fill="none"
        stroke="#94A3B8"
        strokeWidth={5}
        strokeLinecap="round"
      />

      {/* Lined active route in Signal Emerald */}
      <path
        d={westBranchPaths[activeWest]}
        fill="none"
        stroke="#15803D"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={throatPath}
        fill="none"
        stroke="#15803D"
        strokeWidth={5.5}
        strokeLinecap="round"
      />
      <path
        d={eastBranchPaths[activeEast]}
        fill="none"
        stroke="#15803D"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Active route pulse chevrons */}
      <path
        d={`${westBranchPaths[activeWest]} ${eastBranchPaths[activeEast].replace(/^M [^ ]+ [^ ]+/, '')}`}
        fill="none"
        stroke="#BBF7D0"
        strokeWidth={2}
        strokeLinecap="round"
        className="rail-signal-dash"
      />

      {/* Bumper stops */}
      {[0, 1, 2].map((i) => (
        <g key={`bumpers-${i}`}>
          <rect x={22} y={WEST_Y[i] - 10} width={6} height={20} rx={2} fill="#1E293B" />
          <rect x={692} y={EAST_Y[i] - 10} width={6} height={20} rx={2} fill="#1E293B" />
        </g>
      ))}

      {/* West Track labels + capacity slots */}
      {([0, 1, 2] as const).map((wIdx) => {
        const cap = puzzle.trackCapacities[wIdx];
        const isLined = activeWest === wIdx;
        const cars = state.tracks[wIdx];
        return (
          <g key={`west-track-${wIdx}`}>
            <text
              x={32}
              y={WEST_Y[wIdx] - 26}
              fill={isLined ? '#15803D' : '#64748B'}
              fontSize={10.5}
              fontWeight={600}
              fontFamily="var(--font-mono)"
            >
              W{wIdx + 1} · {cars.length}/{cap}
            </text>
            {/* Empty berth brackets aligned from throat leftward */}
            {Array.from({ length: cap }, (_, slotFromRight) => {
              const slotX = 166 - slotFromRight * 58;
              return (
                <rect
                  key={`w-slot-${wIdx}-${slotFromRight}`}
                  x={slotX}
                  y={WEST_Y[wIdx] - 16}
                  width={52}
                  height={28}
                  rx={5}
                  fill="none"
                  stroke={isLined ? 'rgba(21, 128, 61, 0.25)' : 'rgba(100, 116, 139, 0.2)'}
                  strokeDasharray="3 3"
                  strokeWidth={1.2}
                />
              );
            })}
            {/* Cars on West spur (last element is nearest throat at slotFromRight=0) */}
            {cars.map((carId, idx) => {
              const slotFromRight = cars.length - 1 - idx;
              const carX = 166 - slotFromRight * 58;
              const isThroatCar = idx === cars.length - 1 && isLined && evalRes.canShuntEast;
              return renderCar(carId, carX, WEST_Y[wIdx], {
                clickable: isThroatCar,
                onClick: onShuntEast,
                ariaLabel: isThroatCar
                  ? `Shunt car ${carId} east from W${wIdx + 1}`
                  : `Car ${carId} on W${wIdx + 1}`,
              });
            })}
          </g>
        );
      })}

      {/* East Track labels + ghost target manifest + actual cars */}
      {([0, 1, 2] as const).map((offset) => {
        const eIdx = (3 + offset) as 3 | 4 | 5;
        const cap = puzzle.trackCapacities[eIdx];
        const isLined = activeEast === eIdx;
        const target = puzzle.targetEast[offset];
        const actual = state.tracks[eIdx];
        const matched = evalRes.trackMatches[offset];

        return (
          <g key={`east-track-${eIdx}`}>
            <text
              x={688}
              y={EAST_Y[offset] - 26}
              textAnchor="end"
              fill={matched ? '#15803D' : isLined ? '#15803D' : '#64748B'}
              fontSize={10.5}
              fontWeight={600}
              fontFamily="var(--font-mono)"
            >
              E{offset + 1} Target: {target.length > 0 ? target.join(' ') : 'EMPTY'} ({actual.length}/{cap})
            </text>

            {/* Target manifest ghost slots aligned from bumper leftward */}
            {Array.from({ length: cap }, (_, slotFromRight) => {
              const slotX = 634 - slotFromRight * 58;
              const targetIdx = target.length - 1 - slotFromRight;
              const targetCar = targetIdx >= 0 ? target[targetIdx] : null;
              return (
                <g key={`e-slot-${eIdx}-${slotFromRight}`}>
                  <rect
                    x={slotX}
                    y={EAST_Y[offset] - 16}
                    width={52}
                    height={28}
                    rx={5}
                    fill={targetCar ? 'rgba(255,255,255,0.72)' : 'none'}
                    stroke={
                      targetCar
                        ? CAR_SPECS[targetCar].fill
                        : isLined
                          ? 'rgba(21, 128, 61, 0.25)'
                          : 'rgba(100, 116, 139, 0.2)'
                    }
                    strokeDasharray="3 3"
                    strokeWidth={1.3}
                  />
                  {targetCar && (
                    <text
                      x={slotX + 26}
                      y={EAST_Y[offset] - 2}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#64748B"
                      fontSize={11}
                      fontWeight={600}
                      fontFamily="var(--font-mono)"
                      opacity={0.7}
                    >
                      {targetCar}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Actual cars on East track (rightmost sits against bumper at slotFromRight=0, leftmost is nearest throat) */}
            {actual.map((carId, idx) => {
              const slotFromRight = actual.length - 1 - idx;
              const carX = 634 - slotFromRight * 58;
              const targetIdxFromRight = target.length - 1 - slotFromRight;
              const isInRightPlace =
                targetIdxFromRight >= 0 && target[targetIdxFromRight] === carId;
              const isThroatCar = idx === 0 && isLined && evalRes.canShuntWest;

              return renderCar(carId, carX, EAST_Y[offset], {
                clickable: isThroatCar,
                onClick: onShuntWest,
                isMatched: isInRightPlace,
                ariaLabel: isThroatCar
                  ? `Shunt car ${carId} west from E${offset + 1}`
                  : `Car ${carId} on E${offset + 1}`,
              });
            })}
          </g>
        );
      })}

      {/* Turnout Switch Controls */}
      {SW_NODES.map((node) => {
        const val = sw[node.id];
        const isHint = hintSwitchId === node.id;
        // Determine whether this switch is on the active path
        const isBypassed =
          (node.id === 1 && sw[0] === 1) || (node.id === 3 && sw[2] === 1);
        const labelY = node.id % 2 === 0 ? node.y + 36 : node.y - 38;
        const bladeEndX = node.id < 2 ? node.x - 12 : node.x + 12;
        const bladeEndY =
          val === 0
            ? node.y
            : node.id === 0 || node.id === 2
              ? node.y + 10
              : node.y - 10;

        return (
          <g
            key={node.code}
            onClick={() => onToggleSwitch(node.id)}
            style={{ cursor: 'pointer' }}
            role="button"
            tabIndex={0}
            aria-label={`Toggle turnout ${node.code}, currently ${val === 0 ? 'Main' : 'Diverging'}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggleSwitch(node.id);
              }
            }}
          >
            {/* Hint focus ring */}
            {isHint && (
              <circle
                cx={node.x}
                cy={node.y}
                r={21}
                fill="none"
                stroke="#D97706"
                strokeWidth={2.5}
                strokeDasharray="4 3"
              />
            )}

            {/* Turnout Housing */}
            <circle
              cx={node.x}
              cy={node.y}
              r={15}
              fill={val === 1 ? '#FFFBEB' : '#FFFFFF'}
              stroke={isBypassed ? '#94A3B8' : val === 1 ? '#D97706' : '#15803D'}
              strokeWidth={2.2}
            />

            {/* Switch point blade */}
            <line
              x1={node.x}
              y1={node.y}
              x2={bladeEndX}
              y2={bladeEndY}
              stroke={isBypassed ? '#64748B' : val === 1 ? '#B45309' : '#15803D'}
              strokeWidth={3}
              strokeLinecap="round"
            />
            <circle cx={node.x} cy={node.y} r={3} fill="#1E293B" />

            {/* Code badge */}
            <rect
              x={node.x - 19}
              y={labelY - 10}
              width={38}
              height={20}
              rx={4}
              fill={isHint ? '#FEF3C7' : '#FFFFFF'}
              stroke={isHint ? '#D97706' : 'rgba(30,41,59,0.18)'}
              strokeWidth={1}
            />
            <text
              x={node.x}
              y={labelY}
              textAnchor="middle"
              dominantBaseline="central"
              fill={isBypassed ? '#64748B' : '#0F172A'}
              fontSize={10}
              fontWeight={600}
              fontFamily="var(--font-mono)"
            >
              {node.code}
            </text>
          </g>
        );
      })}

      {/* Center Interlocking Signal Mast */}
      <g transform="translate(360, 134)">
        <rect
          x={-16}
          y={-12}
          width={32}
          height={22}
          rx={6}
          fill="#1E293B"
        />
        <circle
          cx={-6}
          cy={-1}
          r={4}
          fill={evalRes.canShuntEast || evalRes.canShuntWest ? '#22C55E' : '#475569'}
        />
        <circle
          cx={6}
          cy={-1}
          r={4}
          fill={evalRes.isSolved ? '#22C55E' : '#D97706'}
        />
      </g>
    </svg>
  );
};
