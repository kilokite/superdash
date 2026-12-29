import { cn } from '@/lib/utils';

interface DotMatrixChartProps {
  /** Array of 1..5 dot heights per column (typically 20-24 columns) */
  heights: number[];
  /** Inclusive [start, end] index range to highlight in accent color */
  accentRange?: [number, number];
  /** Accent dot color */
  accentColor?: 'orange' | 'green' | 'blue';
  className?: string;
}

const ACCENT_CLASSES = {
  orange: 'bg-[#F97316]',
  green: 'bg-[#16A34A]',
  blue: 'bg-[#2563EB]',
};

export function DotMatrixChart({
  heights,
  accentRange = [-1, -1],
  accentColor = 'orange',
  className,
}: DotMatrixChartProps) {
  const accentClass = ACCENT_CLASSES[accentColor];

  return (
    <div
      className={cn('flex h-[36px] w-full items-end justify-between gap-[3px]', className)}
      aria-hidden="true"
    >
      {heights.map((rawH, colIdx) => {
        const h = Math.max(1, Math.min(5, Math.round(rawH)));
        const isAccent = colIdx >= accentRange[0] && colIdx <= accentRange[1];
        return (
          <div key={colIdx} className="flex flex-col-reverse items-center gap-[4px]">
            {Array.from({ length: h }).map((_, rowIdx) => {
              const isTop = rowIdx === h - 1;
              return (
                <span
                  key={rowIdx}
                  style={{ animationDelay: `${Math.min(colIdx * 14 + rowIdx * 20, 320)}ms` }}
                  className={cn(
                    'sd-dot-cell h-[4px] w-[4px] rounded-full',
                    isAccent ? accentClass : isTop ? 'bg-[#D4D4DC]' : 'bg-[#E4E4EA]'
                  )}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
