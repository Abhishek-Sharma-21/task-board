import React from 'react';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { COLORS } from '../theme/tokens';

function Sparkle({ x, y, s, fill }: { x: number; y: number; s: number; fill: string }) {
  return (
    <Path
      d={`M${x} ${y - s}L${x + s * 0.28} ${y - s * 0.28}L${x + s} ${y}L${x + s * 0.28} ${y + s * 0.28}L${x} ${y + s}L${x - s * 0.28} ${y + s * 0.28}L${x - s} ${y}L${x - s * 0.28} ${y - s * 0.28}Z`}
      fill={fill}
    />
  );
}

/**
 * Friendly AI robot mascot — flat solid colors only (no gradients),
 * aligned with the web primary blue (#4F46E5 via COLORS.primary).
 */
export function AiRobotMascot({ size = 84 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" fill="none">
      {/* Ground shadow */}
      <Ellipse cx="60" cy="106" rx="32" ry="6" fill={COLORS.primary} fillOpacity="0.12" />

      {/* Floating accents */}
      <Circle cx="16" cy="44" r="3.5" fill={COLORS.info} />
      <Circle cx="104" cy="36" r="4" fill="#A5B4FC" />
      <Sparkle x={102} y={62} s={5} fill={COLORS.primary} />
      <Sparkle x={18} y={76} s={4} fill={COLORS.info} />

      {/* Antenna */}
      <Path d="M60 30V17" stroke={COLORS.primary} strokeWidth="4" strokeLinecap="round" />
      <Circle cx="60" cy="12" r="6.5" fill={COLORS.info} />
      <Circle cx="57.8" cy="9.8" r="2" fill="#FFFFFF" fillOpacity="0.85" />

      {/* Ear cups */}
      <Rect x="14" y="52" width="11" height="26" rx="5.5" fill={COLORS.primary} />
      <Rect x="95" y="52" width="11" height="26" rx="5.5" fill={COLORS.primary} />
      <Circle cx="19.5" cy="65" r="2.4" fill="#FFFFFF" fillOpacity="0.9" />
      <Circle cx="100.5" cy="65" r="2.4" fill="#FFFFFF" fillOpacity="0.9" />

      {/* Head */}
      <Rect x="23" y="30" width="74" height="62" rx="24" fill="#FFFFFF" stroke={COLORS.border} strokeWidth="2.5" />

      {/* Visor + glowing eyes (flat) */}
      <Rect x="33" y="43" width="54" height="35" rx="17" fill="#1B1D2A" />
      <Rect x="48" y="55" width="7" height="11" rx="3.5" fill="#93C5FD" />
      <Rect x="65" y="55" width="7" height="11" rx="3.5" fill="#93C5FD" />
      <Circle cx="51" cy="57.5" r="1.4" fill="#FFFFFF" fillOpacity="0.9" />
      <Circle cx="68" cy="57.5" r="1.4" fill="#FFFFFF" fillOpacity="0.9" />

      {/* Smile + cheeks */}
      <Path
        d="M52 85Q60 91 68 85"
        stroke={COLORS.primary}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <Ellipse cx="37" cy="84" rx="4.5" ry="2.8" fill="#FBCFE8" />
      <Ellipse cx="83" cy="84" rx="4.5" ry="2.8" fill="#FBCFE8" />

      {/* Neck */}
      <Rect x="47" y="92" width="26" height="9" rx="4.5" fill={COLORS.primarySoft} />
    </Svg>
  );
}
