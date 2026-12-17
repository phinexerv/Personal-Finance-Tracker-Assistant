'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { Plus } from 'lucide-react';

export interface DockNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

interface MobileLiquidDockProps {
  items: DockNavItem[];
  onQuickAdd: () => void;
}

const PAD_X = 6;

export function MobileLiquidDock({ items, onQuickAdd }: MobileLiquidDockProps) {
  const pathname = usePathname();
  const router = useRouter();

  const activeIdx = useMemo(() => {
    const found = items.findIndex(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    );
    return found >= 0 ? found : 0;
  }, [items, pathname]);

  const navRef = useRef<HTMLElement | null>(null);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const iconWrapRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const labelRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const [isHolding, setIsHolding] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number>(activeIdx);

  const physicsRef = useRef({
    currentX: 0,
    targetX: 0,
    velocityX: 0,
    bloom: 0,
    targetBloom: 0,
    bloomVel: 0,
    slotWidth: 64,
    lensWidth: 70,
    initialized: false,
    pointerId: null as number | null,
    lastHapticIdx: -1,
  });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    for (const item of items) {
      router.prefetch(item.href);
    }
  }, [items, router]);

  const getSlotCenter = useCallback(
    (idx: number, width: number) => {
      const inner = Math.max(1, width - PAD_X * 2);
      const slotW = inner / items.length;
      return PAD_X + (idx + 0.5) * slotW;
    },
    [items.length],
  );

  const measureDock = useCallback(() => {
    const el = navRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const inner = rect.width - PAD_X * 2;
    const slotW = inner / items.length;
    physicsRef.current.slotWidth = slotW;
    // Elongated horizontal pill matching the capsule proportions of the menu bar (~1.7-1.9x width vs height)
    physicsRef.current.lensWidth = Math.max(82, Math.min(112, slotW * 1.52));
    return rect;
  }, [items.length]);

  const applyVisualFrame = useCallback(() => {
    const p = physicsRef.current;
    const lens = lensRef.current;
    const sheen = sheenRef.current;
    if (!lens) return;

    const speed = Math.min(1.25, Math.abs(p.velocityX) / 13);
    const stretchX = 1 + p.bloom * (0.06 + speed * 0.14);
    const stretchY = 1 + p.bloom * (0.04 - speed * 0.04);
    const restingW = Math.max(54, p.slotWidth * 0.94);
    const baseW = restingW + (p.lensWidth - restingW) * Math.min(1, p.bloom);
    const leftPx = p.currentX - baseW / 2;
    const transformStr = `translate3d(${leftPx.toFixed(2)}px, 0, 0) scale(${stretchX.toFixed(
      3,
    )}, ${stretchY.toFixed(3)})`;

    lens.style.width = `${baseW.toFixed(1)}px`;
    lens.style.transform = transformStr;

    if (sheen) {
      sheen.style.width = `${baseW.toFixed(1)}px`;
      sheen.style.transform = transformStr;
      sheen.style.opacity = Math.min(1, p.bloom * 1.15).toFixed(3);
    }

    // Proximity magnification & dual-icon illumination inside the liquid glass lens
    const isDark =
      typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    const influenceRadius = Math.max(46, p.slotWidth * 0.9);

    for (let i = 0; i < items.length; i++) {
      const btnEl = buttonRefs.current[i];
      const iconEl = iconWrapRefs.current[i];
      const labelEl = labelRefs.current[i];
      if (!iconEl) continue;

      const slotCenter = PAD_X + (i + 0.5) * p.slotWidth;
      const dist = Math.abs(p.currentX - slotCenter);
      const proximity =
        p.bloom > 0.05 ? Math.max(0, 1 - dist / influenceRadius) * p.bloom : 0;

      const scale = 1 + proximity * 0.2;
      const liftY = -proximity * 2.5;
      iconEl.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;

      if (proximity > 0.24) {
        iconEl.style.filter = `drop-shadow(0 0 ${(proximity * 10).toFixed(1)}px rgba(56, 189, 248, ${(
          proximity * 0.7
        ).toFixed(2)}))`;
        if (btnEl) {
          btnEl.style.color = isDark ? '#38BDF8' : '#2528D0';
        }
      } else {
        iconEl.style.filter = 'none';
        if (btnEl) {
          btnEl.style.color = '';
        }
      }

      if (labelEl) {
        labelEl.style.transform = `translate3d(0, ${(proximity * 1).toFixed(2)}px, 0)`;
      }
    }
  }, [items.length]);

  const startSpringLoop = useCallback(() => {
    if (rafRef.current !== null) return;

    const tick = () => {
      const p = physicsRef.current;

      const posForce = (p.targetX - p.currentX) * 0.24;
      p.velocityX = (p.velocityX + posForce) * 0.72;
      p.currentX += p.velocityX;

      const bloomForce = (p.targetBloom - p.bloom) * 0.22;
      p.bloomVel = (p.bloomVel + bloomForce) * 0.72;
      p.bloom = Math.max(0, Math.min(1.25, p.bloom + p.bloomVel));

      applyVisualFrame();

      const settled =
        Math.abs(p.targetX - p.currentX) < 0.15 &&
        Math.abs(p.velocityX) < 0.15 &&
        Math.abs(p.targetBloom - p.bloom) < 0.01 &&
        Math.abs(p.bloomVel) < 0.01;

      if (settled) {
        p.currentX = p.targetX;
        p.velocityX = 0;
        p.bloom = p.targetBloom;
        p.bloomVel = 0;
        applyVisualFrame();
        rafRef.current = null;
      } else {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [applyVisualFrame]);

  useEffect(() => {
    const syncToActive = () => {
      const rect = measureDock();
      if (!rect) return;
      const center = getSlotCenter(activeIdx, rect.width);
      const p = physicsRef.current;
      p.targetX = center;
      if (!p.initialized) {
        p.currentX = center;
        p.initialized = true;
        applyVisualFrame();
      } else {
        startSpringLoop();
      }
    };

    syncToActive();
    setHoveredIdx(activeIdx);

    window.addEventListener('resize', syncToActive);
    return () => {
      window.removeEventListener('resize', syncToActive);
    };
  }, [activeIdx, applyVisualFrame, getSlotCenter, measureDock, startSpringLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const updatePointerPosition = useCallback(
    (clientX: number) => {
      const rect = measureDock();
      if (!rect) return activeIdx;
      const p = physicsRef.current;

      const rawX = clientX - rect.left;
      const halfLens = p.lensWidth / 2;
      const minCenter = Math.max(getSlotCenter(0, rect.width), PAD_X + halfLens - 4);
      const maxCenter = Math.min(
        getSlotCenter(items.length - 1, rect.width),
        rect.width - PAD_X - halfLens + 4,
      );

      let clampedX = rawX;
      if (rawX < minCenter) {
        clampedX = minCenter - (minCenter - rawX) * 0.16;
      } else if (rawX > maxCenter) {
        clampedX = maxCenter + (rawX - maxCenter) * 0.16;
      }

      p.targetX = clampedX;

      const rel = Math.max(0, Math.min(rect.width - PAD_X * 2 - 0.01, rawX - PAD_X));
      const idx = Math.max(0, Math.min(items.length - 1, Math.floor(rel / p.slotWidth)));

      if (idx !== p.lastHapticIdx) {
        if (p.lastHapticIdx !== -1 && typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(6);
        }
        p.lastHapticIdx = idx;
        setHoveredIdx(idx);
      }

      startSpringLoop();
      return idx;
    },
    [activeIdx, getSlotCenter, items.length, measureDock, startSpringLoop],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const p = physicsRef.current;
    p.pointerId = e.pointerId;
    p.targetBloom = 1;
    p.lastHapticIdx = -1;

    setIsHolding(true);
    updatePointerPosition(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (physicsRef.current.pointerId !== e.pointerId) return;
    updatePointerPosition(e.clientX);
  };

  const finishPointerInteraction = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    const p = physicsRef.current;
    if (p.pointerId !== e.pointerId) return;
    p.pointerId = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const rect = measureDock();
    const targetIdx = cancelled ? activeIdx : updatePointerPosition(e.clientX);
    if (rect) {
      p.targetX = getSlotCenter(targetIdx, rect.width);
    }
    p.targetBloom = 0;
    p.lastHapticIdx = -1;
    setIsHolding(false);
    setHoveredIdx(targetIdx);
    startSpringLoop();

    if (!cancelled && items[targetIdx] && items[targetIdx].href !== pathname) {
      router.push(items[targetIdx].href);
    }
  };

  return (
    <>
      {/* Hidden SVG Optical Refraction Filter for Real Liquid Lens Distortion */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        className="pointer-events-none fixed left-0 top-0 h-0 w-0 opacity-0"
      >
        <defs>
          <filter id="ios-liquid-refract" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.015 0.025"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feGaussianBlur in="noise" stdDeviation="1.8" result="smoothNoise" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="smoothNoise"
              scale="9"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <div className="ui-shell-dock fixed bottom-[calc(0.875rem+env(safe-area-inset-bottom))] inset-x-3.5 z-40 flex items-center justify-between gap-2.5 md:hidden pointer-events-none">
        {/* iOS 26 Liquid Glass Tab Capsule */}
        <nav
          ref={navRef}
          aria-label="Navigasi Bawah"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishPointerInteraction(e, false)}
          onPointerCancel={(e) => finishPointerInteraction(e, true)}
          onContextMenu={(e) => e.preventDefault()}
          className={`pointer-events-auto ios-liquid-dock flex flex-1 items-center justify-between rounded-full px-[6px] py-[6px] ${
            isHolding ? 'ios-liquid-dock-active' : ''
          }`}
        >
          {/* Back Layer (z-[5]): Refracts & brightens background behind the dock */}
          <div
            ref={lensRef}
            aria-hidden="true"
            className={`pointer-events-none absolute left-0 rounded-full transition-[top,bottom,background,box-shadow,border-color] duration-200 ${
              isHolding
                ? 'ios-liquid-lens top-[2px] bottom-[2px] z-[5]'
                : 'ios-liquid-resting-pill top-[4px] bottom-[4px] z-0'
            }`}
            style={{ width: '64px', willChange: 'transform, width' }}
          />

          {/* Tab Icons & Labels (z-10, always razor-sharp) */}
          {items.map((item, idx) => {
            const Icon = item.icon;
            const highlighted = isHolding ? hoveredIdx === idx : activeIdx === idx;
            return (
              <button
                key={item.href}
                ref={(el) => {
                  buttonRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={activeIdx === idx}
                aria-label={item.label}
                draggable={false}
                onClick={() => {
                  if (items[idx].href !== pathname) {
                    router.push(items[idx].href);
                  }
                }}
                className={`relative z-10 flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 select-none transition-colors duration-150 focus:outline-none ${
                  highlighted
                    ? 'text-[#2528D0] dark:text-[#38BDF8]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <span
                  ref={(el) => {
                    iconWrapRefs.current[idx] = el;
                  }}
                  className="flex items-center justify-center will-change-transform"
                >
                  <Icon
                    className={`h-[19px] w-[19px] transition-all duration-150 ${
                      highlighted ? 'stroke-[2.35]' : 'stroke-[1.95]'
                    }`}
                  />
                </span>
                <span
                  ref={(el) => {
                    labelRefs.current[idx] = el;
                  }}
                  className={`text-[10px] leading-none tracking-tight will-change-transform ${
                    highlighted ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}

          {/* Front Specular Meniscus Layer (z-20, wraps over icons with 3D glass rim & sheen, zero blur) */}
          <div
            ref={sheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-[2px] bottom-[2px] z-20 rounded-full ios-liquid-lens-sheen"
            style={{ width: '64px', opacity: 0, willChange: 'transform, width, opacity' }}
          />
        </nav>

        {/* Quick-Add Transaction Action Button */}
        <button
          type="button"
          onClick={onQuickAdd}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Tambah Transaksi Cepat"
          className="pointer-events-auto flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-[#0B0D14] dark:bg-gradient-to-br dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-ios-obsidian border border-white/25 hover:scale-105 active:scale-90 transition-transform duration-200 select-none"
        >
          <Plus className="h-6 w-6 stroke-[2.4]" />
        </button>
      </div>
    </>
  );
}
