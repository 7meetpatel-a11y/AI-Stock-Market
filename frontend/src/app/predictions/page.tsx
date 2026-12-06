'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid, StatCard } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardDescription, CardBody } from '@/components/ui';
import { Tabs, TabPanels, TabPanel } from '@/components/ui';
import { Table, formatPriceColumn, formatPercentageColumn } from '@/components/ui';
import { Badge } from '@/components/ui';
import { formatPriceINR, formatPercentage, formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api';
import { PredictionResponse, LatestPredictionResponse, ModelPerformanceSummary } from '@/lib/api';
import { BrainIcon, TrendingUpIcon, TargetIcon, BarChartIcon } from 'lucide-react';

const HORIZONS = [
  { id: 'intraday', label: 'Intraday (15m-1h)', icon: '⚡' },
  { id: 'swing_1d', label: 'Swing 1 Day', icon: '📈' },
  { id: 'swing_1w', label: 'Swing 1 Week', icon: '📊' },
  { id: 'position_1m', label: 'Position 1 Month', icon: '📅' },
];

const POPULAR_STOCKS = ['RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY', 'HINDUNILVR', 'ITC', 'SBIN', 'BHARTIARTL', 'KOTAKBANK', 'LT', 'AXISBANK', 'BAJFINANCE', 'MARUTI', 'ASIANPAINT'];

export default function PredictionsPage() {
  const [predictions, setPredictions] = useState<Record<string, LatestPredictionResponse>>({});
  const [modelPerformance, setModelPerformance] = useState<ModelPerformanceSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeHorizon, setActiveHorizon] = useState('intraday');
  const [selectedStock, setSelectedStock] = useState<PredictionResponse | null>(null);
  const [showDetail, setShowDetail] = useState(false);

  const fetchPredictions = async () => {
    try {
      const [performance, ...stockPredictions] = await Promise.all([
        api.getModelPerformance(),
        ...POPULAR_STOCKS.map(symbol => api.getLatestPredictions(symbol).catch(() => null)),
      ]);
      setModelPerformance(performance || []);
      const predMap: Record<string, LatestPredictionResponse> = {};
      stockPredictions.forEach((pred, i) => {
        if (pred) predMap[POPULAR_STOCKS[i]] = pred;
      });
      setPredictions(predMap);
    } catch (err) {
      console.error('Failed to fetch predictions:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPredictions();
    const interval = setInterval(fetchPredictions, 60000); // Refresh every minute
    return () => clearInterval(interval);
  }, []);

  const getHorizonPredictions = (horizon: string) => {
    return Object.entries(predictions)
      .map(([symbol, data]) => data.predictions.find(p => p.horizon === horizon))
      .filter(Boolean) as PredictionResponse[];
  };

  const horizonPredictions = getHorizonPredictions(activeHorizon);

  if (isLoading) {
    return (
      <MainLayout>
        <PageHeader
          title="AI Predictions"
          description="Machine learning powered price direction forecasts"
        />
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="card p-6 animate-pulse space-y-4">
                <div className="h-4 w-1/4 bg-surface-tertiary rounded" />
                <div className="h-8 w-3/4 bg-surface-tertiary rounded" />
                <div className="h-3 w-1/3 bg-surface-tertiary rounded" />
              </div>
            ))}
          </div>
          <div className="card p-6 animate-pulse">
            <div className="h-4 w-1/4 bg-surface-tertiary rounded mb-4" />
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 bg-surface-tertiary rounded" />
              ))}
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <PageHeader
        title="AI Predictions"
        description="Machine learning powered price direction forecasts with confidence scores"
      />

      {/* Model Performance Summary */}
      <Section title="Model Performance" className="mb-6">
        <CardGrid columns={4}>
          {modelPerformance.map((model) => (
            <StatCard
              key={`${model.model_type}-${model.horizon}`}
              label={`${model.model_type.toUpperCase()} (${model.horizon})`}
              value={`${(model.accuracy * 100).toFixed(1)}%`}
              change={model.directional_accuracy ? (model.directional_accuracy * 100).toFixed(1) : 0}
              changeLabel="Directional Accuracy"
              trend={model.accuracy > 0.55 ? 'up' : model.accuracy > 0.45 ? 'neutral' : 'down'}
              icon={<BrainIcon className="w-6 h-6" />}
            />
          ))}
        </CardGrid>
      </Section>

      {/* Horizon Tabs */}
      <Section title="Predictions by Horizon" className="mb-6">
        <Tabs
          tabs={HORIZONS.map(h => ({ id: h.id, label: h.label }))}
          activeTab={activeHorizon}
          onChange={setActiveHorizon}
          variant="pills"
        />
        <TabPanels className="mt-4">
          {HORIZONS.map(horizon => (
            <TabPanel key={horizon.id} id={horizon.id} active={activeHorizon === horizon.id}>
              <Card>
                <CardBody className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border-primary">
                          <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Symbol</th>
                          <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Name</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Current Price</th>
                          <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Direction</th>
                          <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Confidence</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Bullish %</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Bearish %</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Target</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Stop Loss</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Model</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Updated</th>
                        </tr>
                      </thead>
                      <tbody>
                        {horizonPredictions.map((pred, i) => (
                          <tr
                            key={pred.id}
                            className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}
                            onClick={() => { setSelectedStock(pred); setShowDetail(true); }}
                            style={{ cursor: 'pointer' }}
                          >
                            <td className="px-4 py-3 font-mono font-medium text-text-primary">{pred.instrument_symbol}</td>
                            <td className="px-4 py-3 text-text-secondary">{pred.instrument_name}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                              {formatPriceINR(pred.current_price)}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <Badge
                                variant={
                                  pred.direction === 'BULLISH' ? 'bullish' :
                                  pred.direction === 'BEARISH' ? 'bearish' : 'neutral'
                                }
                              >
                                {pred.direction}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <div className="w-24 mx-auto">
                                <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-blue-500 transition-all"
                                    style={{ width: `${pred.confidence * 100}%` }}
                                  />
                                </div>
                                <span className="text-xs text-text-muted mt-1 block text-center">
                                  {(pred.confidence * 100).toFixed(0)}%
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums price-up">
                              {(pred.bullish_probability * 100).toFixed(1)}%
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums price-down">
                              {(pred.bearish_probability * 100).toFixed(1)}%
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                              {pred.target_price ? formatPriceINR(pred.target_price) : '-'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                              {pred.stop_loss ? formatPriceINR(pred.stop_loss) : '-'}
                            </td>
                            <td className="px-4 py-3 text-right text-sm text-text-muted">{pred.model_type}</td>
                            <td className="px-4 py-3 text-right text-sm text-text-muted">
                              {formatRelativeTime(pred.prediction_timestamp)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardBody>
              </Card>
            </TabPanel>
          ))}
        </TabPanels>
      </Section>

      {/* Top Predictions Summary */}
      <CardGrid columns={2} className="mb-6">
        <Section title="Highest Confidence Predictions" description="Most confident predictions across all horizons">
          <div className="space-y-3">
            {Object.values(predictions)
              .flatMap(p => p.predictions)
              .sort((a, b) => b.confidence - a.confidence)
              .slice(0, 5)
              .map((pred, i) => (
                <div key={pred.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-secondary transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium text-text-primary">{pred.instrument_symbol}</span>
                      <Badge
                        variant={
                          pred.direction === 'BULLISH' ? 'bullish' :
                          pred.direction === 'BEARISH' ? 'bearish' : 'neutral'
                        }
                        size="sm"
                      >
                        {pred.direction}
                      </Badge>
                    </div>
                    <div className="text-sm text-text-muted">{pred.horizon} • {pred.model_type}</div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="font-mono tabular-nums text-text-primary">{formatPriceINR(pred.current_price)}</div>
                    <div className="text-sm text-text-muted">Confidence: {(pred.confidence * 100).toFixed(0)}%</div>
                  </div>
                </div>
              ))}
          </div>
        </Section>

        <Section title="Strongest Bullish Signals" description="Highest bullish probability predictions">
          <div className="space-y-3">
            {Object.values(predictions)
              .flatMap(p => p.predictions)
              .filter(p => p.direction === 'BULLISH')
              .sort((a, b) => b.bullish_probability - a.bullish_probability)
              .slice(0, 5)
              .map((pred, i) => (
                <div key={pred.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-secondary transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium text-text-primary">{pred.instrument_symbol}</span>
                      <Badge variant="bullish" size="sm">BULLISH</Badge>
                    </div>
                    <div className="text-sm text-text-muted">{pred.horizon} • {(pred.bullish_probability * 100).toFixed(1)}% bullish</div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="font-mono tabular-nums text-text-primary">{formatPriceINR(pred.current_price)}</div>
                    <div className="text-sm price-up">Target: {pred.target_price ? formatPriceINR(pred.target_price) : 'N/A'}</div>
                  </div>
                </div>
              ))}
          </div>
        </Section>
      </CardGrid>

      {/* Model Performance Details */}
      <Section title="Model Performance Details">
        <Card>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border-primary">
                    <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Model</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Horizon</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Total Predictions</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Accuracy</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Directional Accuracy</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Avg Return</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Sharpe Ratio</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Last Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {modelPerformance.map((model, i) => (
                    <tr key={`${model.model_type}-${model.horizon}`} className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}>
                      <td className="px-4 py-3 font-medium text-text-primary">{model.model_type.toUpperCase()}</td>
                      <td className="px-4 py-3 text-center">{model.horizon}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{model.total_predictions.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <span className={model.accuracy > 0.55 ? 'price-up' : model.accuracy > 0.45 ? 'price-neutral' : 'price-down'}>
                          {(model.accuracy * 100).toFixed(2)}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {model.directional_accuracy ? `${(model.directional_accuracy * 100).toFixed(2)}%` : '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {model.avg_return ? `${(model.avg_return * 100).toFixed(2)}%` : '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {model.sharpe_ratio ? model.sharpe_ratio.toFixed(2) : '-'}
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-text-muted">
                        {formatRelativeTime(model.last_updated)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      </Section>

      {/* Prediction Detail Modal */}
      {showDetail && selectedStock && (
        <Modal
          isOpen={showDetail}
          onClose={() => setShowDetail(false)}
          title={`Prediction Details: ${selectedStock.instrument_symbol}`}
          size="lg"
        >
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <StatCard
                label="Current Price"
                value={formatPriceINR(selectedStock.current_price)}
              />
              <StatCard
                label="Predicted Direction"
                value={selectedStock.direction}
                trend={selectedStock.direction === 'BULLISH' ? 'up' : selectedStock.direction === 'BEARISH' ? 'down' : 'neutral'}
              />
              <StatCard
                label="Confidence"
                value={`${(selectedStock.confidence * 100).toFixed(1)}%`}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="font-medium text-text-primary mb-2">Probabilities</h4>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span>Bullish</span>
                      <span className="price-up font-mono">{(selectedStock.bullish_probability * 100).toFixed(1)}%</span>
                    </div>
                    <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                      <div className="h-full bg-bullish-500" style={{ width: `${selectedStock.bullish_probability * 100}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span>Sideways</span>
                      <span className="price-neutral font-mono">{(selectedStock.sideways_probability * 100).toFixed(1)}%</span>
                    </div>
                    <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                      <div className="h-full bg-neutral-500" style={{ width: `${selectedStock.sideways_probability * 100}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span>Bearish</span>
                      <span className="price-down font-mono">{(selectedStock.bearish_probability * 100).toFixed(1)}%</span>
                    </div>
                    <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                      <div className="h-full bg-bearish-500" style={{ width: `${selectedStock.bearish_probability * 100}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-medium text-text-primary mb-2">Key Levels</h4>
                <div className="space-y-3">
                  {selectedStock.target_price && (
                    <div className="flex items-center justify-between p-3 rounded-lg bg-bullish-50 dark:bg-bullish-900/20">
                      <span className="text-sm text-text-secondary">Target Price</span>
                      <span className="font-mono text-bullish-600 dark:text-bullish-400">{formatPriceINR(selectedStock.target_price)}</span>
                    </div>
                  )}
                  {selectedStock.stop_loss && (
                    <div className="flex items-center justify-between p-3 rounded-lg bg-bearish-50 dark:bg-bearish-900/20">
                      <span className="text-sm text-text-secondary">Stop Loss</span>
                      <span className="font-mono text-bearish-600 dark:text-bearish-400">{formatPriceINR(selectedStock.stop_loss)}</span>
                    </div>
                  )}
                  {selectedStock.entry_zone_low && selectedStock.entry_zone_high && (
                    <div className="flex items-center justify-between p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20">
                      <span className="text-sm text-text-secondary">Entry Zone</span>
                      <span className="font-mono text-blue-600 dark:text-blue-400">
                        {formatPriceINR(selectedStock.entry_zone_low)} - {formatPriceINR(selectedStock.entry_zone_high)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between p-3 rounded-lg bg-surface-secondary">
                    <span className="text-sm text-text-secondary">Risk:Reward</span>
                    <span className="font-mono text-text-primary">
                      {selectedStock.target_price && selectedStock.stop_loss && selectedStock.current_price
                        ? ((selectedStock.target_price - selectedStock.current_price) / (selectedStock.current_price - selectedStock.stop_loss)).toFixed(2)
                        : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-medium text-text-primary mb-2">Model Info</h4>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><span className="text-text-secondary">Model:</span> <span className="ml-2 font-mono">{selectedStock.model_type} v{selectedStock.model_version}</span></div>
                <div><span className="text-text-secondary">Horizon:</span> <span className="ml-2">{selectedStock.horizon}</span></div>
                <div><span className="text-text-secondary">Generated:</span> <span className="ml-2">{formatRelativeTime(selectedStock.prediction_timestamp)}</span></div>
                <div><span className="text-text-secondary">Expires:</span> <span className="ml-2">{formatRelativeTime(selectedStock.expires_at)}</span></div>
              </div>
            </div>

            {selectedStock.contributing_factors && (
              <div>
                <h4 className="font-medium text-text-primary mb-2">Contributing Factors</h4>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(selectedStock.contributing_factors as Record<string, number>).map(([factor, value]) => (
                    <Badge key={factor} variant={value > 0 ? 'bullish' : value < 0 ? 'bearish' : 'neutral'}>
                      {factor}: {value > 0 ? '+' : ''}{value.toFixed(2)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </MainLayout>
  );
}