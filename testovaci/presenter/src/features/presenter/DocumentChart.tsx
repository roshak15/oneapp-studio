import React from 'react';
import { BarChart3, TrendingUp, PieChart, Activity } from 'lucide-react';
import { DocumentChart as DocumentChartType } from '../../core/types/document';

interface DocumentChartProps {
  chart: DocumentChartType;
  className?: string;
  isPrintMode?: boolean;
}

export const DocumentChart: React.FC<DocumentChartProps> = ({
  chart,
  className = '',
  isPrintMode = false,
}) => {
  const chartData = Array.isArray(chart?.data) ? chart.data : [];
  const numericValues = chartData.map(d => Number(d.value) || 0);
  const maxValue = Math.max(...numericValues, 1);

  const getChartIcon = () => {
    switch (chart.type) {
      case 'bar':
        return <BarChart3 className="w-4 h-4" style={{ color: 'var(--accent-cyan)' }} />;
      case 'comparison':
        return <TrendingUp className="w-4 h-4" style={{ color: 'var(--success)' }} />;
      case 'doughnut':
        return <PieChart className="w-4 h-4" style={{ color: 'var(--warning)' }} />;
      default:
        return <Activity className="w-4 h-4" style={{ color: 'var(--primary)' }} />;
    }
  };

  const defaultColors = [
    '#38bdf8', // sky
    '#34d399', // emerald
    '#fbbf24', // amber
    '#f87171', // red
    '#818cf8', // indigo
    '#ec4899', // pink
  ];

  return (
    <div
      className={`rounded-xl border p-4 my-4 transition-all ${
        isPrintMode
          ? 'bg-slate-50 border-slate-300 text-slate-900 shadow-none'
          : 'panel shadow-lg shadow-black/40'
      } ${className}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3 pb-2.5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg" style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}>
            {getChartIcon()}
          </div>
          <div>
            <h4
              className={`text-xs font-bold ${
                isPrintMode ? 'text-slate-900' : ''
              }`}
            >
              {chart.title}
            </h4>
            {chart.description && (
              <p
                className={`text-[11px] mt-0.5 ${
                  isPrintMode ? 'text-slate-600' : ''
                }`}
              >
                {chart.description}
              </p>
            )}
          </div>
        </div>
        <span
          className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded border ${
            isPrintMode
              ? 'bg-slate-200 border-slate-300 text-slate-700'
              : 'badge'
          }`}
        >
          {chart.type} diagram
        </span>
      </div>

      {/* Render Chart Based on Type */}
      {chart.type === 'bar' || chart.type === 'comparison' ? (
        <div className="space-y-2.5 pt-1">
          {chartData.map((item, idx) => {
            const numVal = Number(item.value) || 0;
            const percentage = Math.round((numVal / maxValue) * 100);
            const color = item.color || defaultColors[idx % defaultColors.length];

            return (
              <div key={idx} className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span className={isPrintMode ? 'text-slate-800' : ''}>
                    {item.label}
                  </span>
                  <span className="font-mono font-bold" style={{ color: color }}>
                    {item.value} {item.unit || ''}
                  </span>
                </div>
                <div
                  className="w-full h-3 rounded-full overflow-hidden"
                  style={{ background: isPrintMode ? '#e2e8f0' : 'var(--bg-surface-2)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(percentage, 4)}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
              </div>
            );
          })}

          {chart.xAxisLabel && (
            <div className="flex justify-between items-center text-[10px] font-mono pt-1" style={{ color: 'var(--text-faint)' }}>
              <span>0</span>
              <span>{chart.xAxisLabel}</span>
              <span>{maxValue}</span>
            </div>
          )}
        </div>
      ) : chart.type === 'doughnut' ? (
        /* Doughnut / Metric Distribution View */
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-2">
          {/* SVG Pie Chart */}
          <div className="flex justify-center">
            <svg viewBox="0 0 100 100" className="w-28 h-28 transform -rotate-90">
              {(() => {
                const total = chartData.reduce((acc, d) => acc + (Number(d.value) || 0), 0) || 1;
                let accumulatedPercent = 0;

                return chartData.map((item, idx) => {
                  const numVal = Number(item.value) || 0;
                  const percent = (numVal / total) * 100;
                  const strokeDasharray = `${percent} ${100 - percent}`;
                  const strokeDashoffset = -accumulatedPercent;
                  accumulatedPercent += percent;
                  const color = item.color || defaultColors[idx % defaultColors.length];

                  return (
                    <circle
                      key={idx}
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke={color}
                      strokeWidth="20"
                      strokeDasharray={strokeDasharray}
                      strokeDashoffset={strokeDashoffset}
                      pathLength="100"
                    />
                  );
                });
              })()}
            </svg>
          </div>

          {/* Legend */}
          <div className="space-y-1.5">
            {chartData.map((item, idx) => {
              const color = item.color || defaultColors[idx % defaultColors.length];
              const total = chartData.reduce((acc, d) => acc + (Number(d.value) || 0), 0) || 1;
              const percent = Math.round(((Number(item.value) || 0) / total) * 100);

              return (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className={isPrintMode ? 'text-slate-800' : ''}>
                      {item.label}
                    </span>
                  </div>
                  <span className="font-mono font-bold" style={{ color: 'var(--text-muted)' }}>
                    {item.value} {item.unit || ''} ({percent}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Timeline/Metric cards */
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {chartData.map((item, idx) => {
            const color = item.color || defaultColors[idx % defaultColors.length];
            return (
              <div
                key={idx}
                className={`p-2.5 rounded-lg border text-center ${
                  isPrintMode
                    ? 'bg-white border-slate-200'
                    : ''
                }`}
                style={
                  isPrintMode ? undefined : { background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }
                }
              >
                <div className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>{item.label}</div>
                <div className="text-sm font-bold font-mono mt-1" style={{ color: color }}>
                  {item.value} {item.unit || ''}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
