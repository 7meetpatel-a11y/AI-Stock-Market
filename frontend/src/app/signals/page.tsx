'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardDescription, CardBody } from '@/components/ui';
import { Tabs, TabPanels, TabPanel } from '@/components/ui';
import { Table, formatPriceColumn, formatPercentageColumn } from '@/components/ui';
import { Badge, SignalTypeBadge } from '@/components/ui';
import { formatPriceINR, formatPercentage, formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api';
import { useSocketStore } from '@/lib/socket';
import { SignalResponse, SignalSummary } from '@/lib/api';
import { ZapIcon, TargetIcon, ShieldIcon, TrendingUpIcon } from 'lucide-react';

const SIGNAL_TYPES = ['BUY', 'SELL', 'STRONG_BUY', 'STRONG_SELL', 'HOLD', 'ACCUMULATE', 'DISTRIBUTE'];
const HORIZONS = ['intraday', 'swing_1d', 'swing_1w', 'position_1m'];

export default function SignalsPage() {
  const [signals, setSignals] = useState<SignalResponse[]>([]);
  const [activeSignals, setActiveSignals] = useState<SignalSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [filters, setFilters] = useState({
    signal_type: '',
    horizon: '',
    min_confidence: 0,
    active_only: true,
  });
  const [selectedSignal, setSelectedSignal] = useState<SignalResponse | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const { subscribeSignals, onSignalUpdate, isConnected } = useSocketStore();

  const fetchSignals = async () => {
    try {
      setIsLoading(true);
      const [allSignals, active] = await Promise.all([
        api.getSignals({ ...filters, page_size: 100 }),
        api.getActiveSignals(),
      ]);
      setSignals(allSignals.items);
      setActiveSignals(active);
    } catch (err) {
      console.error('Failed to fetch signals:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSignals();
    const interval = setInterval(fetchSignals, 30000);
    return () => clearInterval(interval);
  }, [filters]);

  // Subscribe to real-time signal updates
  useEffect(() => {
    if (isConnected) {
      subscribeSignals();
    }
  }, [isConnected, subscribeSignals]);

  // Handle real-time signal updates
  useEffect(() => {
    const unsubscribe = onSignalUpdate((update) => {
      setSignals(prev => {
        const exists = prev.find(s => s.id === update.id);
        if (exists) {
          return prev.map(s => s.id === update.id ? { ...s, ...update } : s);
        }
        return [update, ...prev];
      });
      setActiveSignals(prev => {
        const exists = prev.find(s => s.id === update.id);
        const summary: SignalSummary = {
          instrument_symbol: update.instrument_symbol,
          instrument_name: update.instrument_name,
          signal_type: update.signal_type,
          confidence: update.confidence,
          current_price: update.current_price,
          entry_zone: `${formatPriceINR(update.entry_zone_low)} - ${formatPriceINR(update.entry_zone_high)}`,
          target_zone: update.target_zone_low && update.target_zone_high
            ? `${formatPriceINR(update.target_zone_low)} - ${formatPriceINR(update.target_zone_high)}`
            : undefined,
          stop_loss: update.stop_loss,
          risk_reward_ratio: update.risk_reward_ratio,
          generated_at: update.generated_at,
          expires_at: update.expires_at,
          time_remaining_minutes: Math.max(0, Math.floor((new Date(update.expires_at).getTime() - Date.now()) / 60000)),
        };
        if (exists) {
          return prev.map(s => s.id === update.id ? summary : s);
        }
        return [summary, ...prev];
      });
    });
    return () => unsubscribe();
  }, [onSignalUpdate]);

  const filteredSignals = signals.filter(s => {
    if (activeTab === 'active' && s.status !== 'ACTIVE') return false;
    if (activeTab === 'closed' && s.status === 'ACTIVE') return false;
    if (activeTab === 'buy' && !s.signal_type.includes('BUY')) return false;
    if (activeTab === 'sell' && !s.signal_type.includes('SELL')) return false;
    return true;
  });

  const tabs = [
    { id: 'all', label: 'All Signals' },
    { id: 'active', label: 'Active' },
    { id: 'buy', label: 'Buy Signals' },
    { id: 'sell', label: 'Sell Signals' },
    { id: 'closed', label: 'Closed' },
  ];

  if (isLoading) {
    return (
      <MainLayout>
        <PageHeader
          title="Trading Signals"
          description="AI-generated trading signals with entry, exit, and stop-loss levels"
        />
        <div className="space-y-6">
          <div className="card p-6 animate-pulse">
            <div className="h-4 w-1/4 bg-surface-tertiary rounded mb-4" />
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-20 bg-surface-tertiary rounded" />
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
        title="Trading Signals"
        description="AI-generated trading signals with entry, exit, and stop-loss levels"
      />

      {/* Active Signals Summary */}
      {activeSignals.length > 0 && (
        <Section title="Active Signals Summary" className="mb-6">
          <CardGrid columns={4}>
            {activeSignals.slice(0, 4).map((signal) => (
              <div key={signal.id} className="card p-4 hover:shadow-card-hover transition-shadow">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="font-mono font-medium text-text-primary">{signal.instrument_symbol}</div>
                    <div className="text-sm text-text-muted">{signal.instrument_name}</div>
                  </div>
                  <SignalTypeBadge type={signal.signal_type} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-sm mb-3">
                  <div>
                    <div className="text-text-muted">Entry</div>
                    <div className="font-mono text-text-primary">{signal.entry_zone}</div>
                  </div>
                  <div>
                    <div className="text-text-muted">Target</div>
                    <div className="font-mono text-bullish-600">{signal.target_zone || '-'}</div>
                  </div>
                  <div>
                    <div className="text-text-muted">SL</div>
                    <div className="font-mono text-bearish-600">{formatPriceINR(signal.stop_loss)}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-text-muted">{signal.time_remaining_minutes}min left</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono">{(signal.confidence * 100).toFixed(0)}%</span>
                    <div className="w-16 h-1.5 bg-surface-tertiary rounded-full overflow-hidden">
                      <div className="h-full bg-blue-500" style={{ width: `${signal.confidence * 100}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </CardGrid>
        </Section>
      )}

      {/* Filters */}
      <Section title="Filters" className="mb-6">
        <div className="flex flex-wrap gap-4">
          <select
            value={filters.signal_type}
            onChange={(e) => setFilters(prev => ({ ...prev, signal_type: e.target.value }))}
            className="input w-auto"
          >
            <option value="">All Types</option>
            {SIGNAL_TYPES.map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
          <select
            value={filters.horizon}
            onChange={(e) => setFilters(prev => ({ ...prev, horizon: e.target.value }))}
            className="input w-auto"
          >
            <option value="">All Horizons</option>
            {HORIZONS.map(h => (
              <option key={h} value={h}>{h}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.active_only}
              onChange={(e) => setFilters(prev => ({ ...prev, active_only: e.target.checked }))}
              className="w-4 h-4 rounded border-border-primary text-blue-600 focus:ring-blue-500"
            />
            <span className="text-sm text-text-secondary">Active Only</span>
          </label>
          <div className="flex items-center gap-2">
            <label className="text-sm text-text-secondary">Min Confidence:</label>
            <input
              type="range"
              min="0"
              max="100"
              value={filters.min_confidence}
              onChange={(e) => setFilters(prev => ({ ...prev, min_confidence: parseInt(e.target.value) }))}
              className="w-32"
            />
            <span className="text-sm font-mono w-10">{filters.min_confidence}%</span>
          </div>
        </div>
      </Section>

      {/* Signals Table */}
      <Section title="All Signals">
        <Tabs
          tabs={tabs}
          activeTab={activeTab}
          onChange={setActiveTab}
          variant="pills"
        />
        <TabPanels className="mt-4">
          {tabs.map(tab => (
            <TabPanel key={tab.id} id={tab.id} active={activeTab === tab.id}>
              <Card>
                <CardBody className="p-0">
                  {filteredSignals.length === 0 ? (
                    <div className="p-8 text-center text-text-muted">
                      No signals found matching your filters
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-border-primary">
                            <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Signal</th>
                            <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Instrument</th>
                            <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Status</th>
                            <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Current Price</th>
                            <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Entry Zone</th>
                            <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Target Zone</th>
                            <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Stop Loss</th>
                            <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">R:R</th>
                            <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Confidence</th>
                            <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Generated</th>
                            <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Expires</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredSignals.map((signal, i) => (
                            <tr
                              key={signal.id}
                              className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}
                              onClick={() => { setSelectedSignal(signal); setShowDetail(true); }}
                              style={{ cursor: 'pointer' }}
                            >
                              <td className="px-4 py-3">
                                <SignalTypeBadge type={signal.signal_type} />
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-medium text-text-primary">{signal.instrument_symbol}</div>
                                <div className="text-xs text-text-muted">{signal.instrument_name}</div>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <Badge
                                  variant={
                                    signal.status === 'ACTIVE' ? 'bullish' :
                                    signal.status === 'CLOSED' ? 'neutral' :
                                    signal.status === 'EXPIRED' ? 'neutral' :
                                    'warning'
                                  }
                                >
                                  {signal.status}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                                {formatPriceINR(signal.current_price)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-text-secondary">
                                {formatPriceINR(signal.entry_zone_low)} - {formatPriceINR(signal.entry_zone_high)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-bullish-600">
                                {signal.target_zone_low && signal.target_zone_high
                                  ? `${formatPriceINR(signal.target_zone_low)} - ${formatPriceINR(signal.target_zone_high)}`
                                  : '-'}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-bearish-600">
                                {formatPriceINR(signal.stop_loss)}
                              </td>
                              <td className="px-4 py-3 text-center font-mono tabular-nums">
                                {signal.risk_reward_ratio ? signal.risk_reward_ratio.toFixed(2) : '-'}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <div className="w-20 mx-auto">
                                  <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                                    <div className="h-full bg-blue-500" style={{ width: `${signal.confidence * 100}%` }} />
                                  </div>
                                  <span className="text-xs text-text-muted block text-center mt-1">
                                    {(signal.confidence * 100).toFixed(0)}%
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right text-sm text-text-muted">
                                {formatRelativeTime(signal.generated_at)}
                              </td>
                              <td className="px-4 py-3 text-right text-sm text-text-muted">
                                {formatRelativeTime(signal.expires_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardBody>
              </Card>
            </TabPanel>
          ))}
        </TabPanels>
      </Section>

      {/* Signal Detail Modal */}
      {showDetail && selectedSignal && (
        <Modal
          isOpen={showDetail}
          onClose={() => setShowDetail(false)}
          title={`Signal Details: ${selectedSignal.instrument_symbol}`}
          size="lg"
        >
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <SignalTypeBadge type={selectedSignal.signal_type} />
                <Badge
                  variant={
                    selectedSignal.status === 'ACTIVE' ? 'bullish' :
                    selectedSignal.status === 'CLOSED' ? 'neutral' : 'warning'
                  }
                  className="ml-2"
                >
                  {selectedSignal.status}
                </Badge>
              </div>
              <div className="text-right">
                <div className="font-mono text-text-primary">{formatPriceINR(selectedSignal.current_price)}</div>
                <div className="text-sm text-text-muted">Confidence: {(selectedSignal.confidence * 100).toFixed(1)}%</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-bullish-50 dark:bg-bullish-900/20 border border-bullish-200 dark:border-bullish-800">
                <div className="text-sm text-text-secondary">Entry Zone</div>
                <div className="font-mono text-xl text-bullish-600 dark:text-bullish-400">
                  {formatPriceINR(selectedSignal.entry_zone_low)} - {formatPriceINR(selectedSignal.entry_zone_high)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
                <div className="text-sm text-text-secondary">Target Zone</div>
                <div className="font-mono text-xl text-blue-600 dark:text-blue-400">
                  {selectedSignal.target_zone_low && selectedSignal.target_zone_high
                    ? `${formatPriceINR(selectedSignal.target_zone_low)} - ${formatPriceINR(selectedSignal.target_zone_high)}`
                    : 'Not Set'}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-bearish-50 dark:bg-bearish-900/20 border border-bearish-200 dark:border-bearish-800">
                <div className="text-sm text-text-secondary">Stop Loss</div>
                <div className="font-mono text-xl text-bearish-600 dark:text-bearish-400">
                  {formatPriceINR(selectedSignal.stop_loss)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <h4 className="font-medium text-text-primary mb-3">Signal Info</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-text-secondary">Type:</span> <span>{selectedSignal.signal_type}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Horizon:</span> <span>{selectedSignal.prediction_horizon}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Source:</span> <span>{selectedSignal.source}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Generated:</span> <span>{formatRelativeTime(selectedSignal.generated_at)}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Expires:</span> <span>{formatRelativeTime(selectedSignal.expires_at)}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Volume Confirmation:</span> <span>{selectedSignal.volume_confirmation ? 'Yes' : 'No'}</span></div>
                </div>
              </div>
              <div>
                <h4 className="font-medium text-text-primary mb-3">Performance</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-text-secondary">Risk:Reward:</span> <span className="font-mono">{selectedSignal.risk_reward_ratio ? selectedSignal.risk_reward_ratio.toFixed(2) : '-'}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Max Favorable:</span> <span className="price-up font-mono">{selectedSignal.max_favorable_pct ? selectedSignal.max_favorable_pct.toFixed(2) + '%' : '-'}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Max Adverse:</span> <span className="price-down font-mono">{selectedSignal.max_adverse_pct ? selectedSignal.max_adverse_pct.toFixed(2) + '%' : '-'}</span></div>
                  {selectedSignal.outcome && (
                    <>
                      <div className="flex justify-between"><span className="text-text-secondary">Outcome:</span> <span className={selectedSignal.outcome === 'HIT_TARGET' ? 'price-up' : selectedSignal.outcome === 'HIT_STOP' ? 'price-down' : 'price-neutral'}>{selectedSignal.outcome}</span></div>
                      <div className="flex justify-between"><span className="text-text-secondary">Exit Price:</span> <span className="font-mono">{selectedSignal.exit_price ? formatPriceINR(selectedSignal.exit_price) : '-'}</span></div>
                      <div className="flex justify-between"><span className="text-text-secondary">P&L:</span> <span className={selectedSignal.profit_loss_pct && selectedSignal.profit_loss_pct > 0 ? 'price-up' : 'price-down'} font-mono>{selectedSignal.profit_loss_pct ? selectedSignal.profit_loss_pct.toFixed(2) + '%' : '-'}</span></div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {selectedSignal.supporting_indicators && selectedSignal.supporting_indicators.length > 0 && (
              <div>
                <h4 className="font-medium text-text-primary mb-2">Supporting Indicators</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedSignal.supporting_indicators.map((indicator) => (
                    <Badge key={indicator} variant="info">{indicator}</Badge>
                  ))}
                </div>
              </div>
            )}

            {selectedSignal.news_impact && (
              <div>
                <h4 className="font-medium text-text-primary mb-2">News Impact</h4>
                <pre className="text-xs bg-surface-secondary p-3 rounded overflow-auto">{JSON.stringify(selectedSignal.news_impact, null, 2)}</pre>
              </div>
            )}
          </div>
        </Modal>
      )}
    </MainLayout>
  );
}