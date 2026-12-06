'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid, StatCard } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardDescription, CardBody } from '@/components/ui';
import { Tabs, TabPanels, TabPanel } from '@/components/ui';
import { Table, formatPriceColumn, formatPercentageColumn, formatVolumeColumn } from '@/components/ui';
import { Button, Input, Modal, ConfirmDialog } from '@/components/ui';
import { Badge } from '@/components/ui';
import { formatPriceINR, formatPercentage, formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api';
import { useSocketStore } from '@/lib/socket';
import { useAuthStore } from '@/lib/auth';
import { PaperPortfolioResponse, PaperTradeResponse, PaperPositionResponse, PaperTradingStats } from '@/lib/api';
import { PlusIcon, TrendingUpIcon, TrendingDownIcon, DollarSignIcon, ArrowUpRightIcon, ArrowDownRightIcon } from 'lucide-react';

const TRADE_TYPES = ['BUY', 'SELL'];
const ORDER_TYPES = ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'];

export default function PaperTradingPage() {
  const [portfolios, setPortfolios] = useState<PaperPortfolioResponse[]>([]);
  const [selectedPortfolio, setSelectedPortfolio] = useState<PaperPortfolioResponse | null>(null);
  const [trades, setTrades] = useState<PaperTradeResponse[]>([]);
  const [positions, setPositions] = useState<PaperPositionResponse[]>([]);
  const [stats, setStats] = useState<PaperTradingStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('portfolio');
  const [showCreatePortfolio, setShowCreatePortfolio] = useState(false);
  const [showTradeModal, setShowTradeModal] = useState(false);
  const [tradeForm, setTradeForm] = useState({
    instrument_id: '',
    trade_type: 'BUY' as 'BUY' | 'SELL',
    quantity: 1,
    order_price: 0,
    stop_loss: 0,
    target: 0,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{id: string; symbol: string; name: string; last_price: number}>>([]);
  const [isSearching, setIsSearching] = useState(false);
  const { subscribePortfolio, onPortfolioUpdate, isConnected } = useSocketStore();
  const { isAuthenticated } = useAuthStore();

  const fetchPortfolios = async () => {
    try {
      const data = await api.getPortfolios();
      setPortfolios(data);
      if (data.length > 0 && !selectedPortfolio) {
        setSelectedPortfolio(data[0]);
      }
    } catch (err) {
      console.error('Failed to fetch portfolios:', err);
    }
  };

  const fetchPortfolioData = async (portfolioId: string) => {
    try {
      const [portfolio, tradesData, positionsData, statsData] = await Promise.all([
        api.getPortfolio(portfolioId),
        api.getTrades(portfolioId, { page_size: 50 }),
        api.getPositions(portfolioId),
        api.getPortfolioStats(portfolioId, 30),
      ]);
      setSelectedPortfolio(portfolio);
      setTrades(tradesData.trades);
      setPositions(positionsData);
      setStats(statsData);
    } catch (err) {
      console.error('Failed to fetch portfolio data:', err);
    }
  };

  const handleCreatePortfolio = async (name: string, initialBalance: number) => {
    try {
      const portfolio = await api.createPortfolio({ name, initial_balance: initialBalance });
      setPortfolios(prev => [...prev, portfolio]);
      setSelectedPortfolio(portfolio);
      setShowCreatePortfolio(false);
    } catch (err) {
      console.error('Failed to create portfolio:', err);
    }
  };

  const handlePlaceTrade = async () => {
    if (!selectedPortfolio || !tradeForm.instrument_id) return;
    try {
      await api.createTrade(selectedPortfolio.id, tradeForm);
      setShowTradeModal(false);
      setTradeForm({ instrument_id: '', trade_type: 'BUY', quantity: 1, order_price: 0, stop_loss: 0, target: 0 });
      setSearchQuery('');
      setSearchResults([]);
      await fetchPortfolioData(selectedPortfolio.id);
    } catch (err) {
      console.error('Failed to place trade:', err);
    }
  };

  const handleClosePosition = async (position: PaperPositionResponse) => {
    if (!selectedPortfolio) return;
    // Find the trade for this position
    const trade = trades.find(t => t.instrument_id === position.instrument_id && t.status === 'FILLED');
    if (trade) {
      try {
        await api.closeTrade(selectedPortfolio.id, trade.id, position.current_price);
        await fetchPortfolioData(selectedPortfolio.id);
      } catch (err) {
        console.error('Failed to close position:', err);
      }
    }
  };

  const handleSearchInstruments = async (query: string) => {
    setSearchQuery(query);
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const results = await api.searchInstruments(query);
      setSearchResults(results.map(r => ({
        id: r.id,
        symbol: r.symbol,
        name: r.name,
        last_price: r.last_price || 0,
      })));
    } catch (err) {
      console.error('Search failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  // Subscribe to portfolio updates
  useEffect(() => {
    if (isConnected && selectedPortfolio) {
      subscribePortfolio(selectedPortfolio.id);
    }
  }, [isConnected, selectedPortfolio, subscribePortfolio]);

  // Handle real-time portfolio updates
  useEffect(() => {
    if (!selectedPortfolio) return;
    const unsubscribe = onPortfolioUpdate(selectedPortfolio.id, (update) => {
      setSelectedPortfolio(prev => prev ? { ...prev, ...update } : null);
      setPositions(update.positions);
    });
    return () => unsubscribe();
  }, [selectedPortfolio, onPortfolioUpdate]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchPortfolios();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (selectedPortfolio) {
      fetchPortfolioData(selectedPortfolio.id);
    }
  }, [selectedPortfolio]);

  if (isLoading) {
    return (
      <MainLayout>
        <PageHeader
          title="Paper Trading"
          description="Practice trading with virtual money - no real risk"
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
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <PageHeader
        title="Paper Trading"
        description="Practice trading with virtual money - no real risk"
        actions={
          <Button variant="primary" onClick={() => setShowCreatePortfolio(true)}>
            <PlusIcon className="w-4 h-4" /> New Portfolio
          </Button>
        }
      />

      {/* Portfolio Selector & Summary */}
      {selectedPortfolio && (
        <Section title="Portfolio Overview" className="mb-6">
          <CardGrid columns={4}>
            <StatCard
              label="Total Value"
              value={formatPriceINR(selectedPortfolio.current_balance + selectedPortfolio.unrealized_pnl)}
              change={selectedPortfolio.total_pnl_pct}
              changeLabel="Total P&L"
              trend={selectedPortfolio.total_pnl >= 0 ? 'up' : 'down'}
              icon={<DollarSignIcon className="w-6 h-6" />}
            />
            <StatCard
              label="Realized P&L"
              value={formatPriceINR(selectedPortfolio.realized_pnl)}
              trend={selectedPortfolio.realized_pnl >= 0 ? 'up' : 'down'}
              icon={<TrendingUpIcon className="w-6 h-6" />}
            />
            <StatCard
              label="Unrealized P&L"
              value={formatPriceINR(selectedPortfolio.unrealized_pnl)}
              trend={selectedPortfolio.unrealized_pnl >= 0 ? 'up' : 'down'}
              icon={<TrendingDownIcon className="w-6 h-6" />}
            />
            <StatCard
              label="Available Margin"
              value={formatPriceINR(selectedPortfolio.available_margin)}
              icon={<DollarSignIcon className="w-6 h-6" />}
            />
          </CardGrid>

          <div className="mt-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <select
                value={selectedPortfolio.id}
                onChange={(e) => {
                  const portfolio = portfolios.find(p => p.id === e.target.value);
                  if (portfolio) setSelectedPortfolio(portfolio);
                }}
                className="input w-auto"
              >
                {portfolios.map(p => (
                  <option key={p.id} value={p.id}>{p.name} ({formatPriceINR(p.current_balance)})</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <Button variant="primary" onClick={() => setShowTradeModal(true)}>
                <PlusIcon className="w-4 h-4" /> New Trade
              </Button>
              <Button variant="secondary" onClick={() => setShowCreatePortfolio(true)}>
                <PlusIcon className="w-4 h-4" /> New Portfolio
              </Button>
            </div>
          </div>
        </Section>
      )}

      {/* Tabs */}
      <Tabs
        tabs={[
          { id: 'portfolio', label: 'Portfolio' },
          { id: 'positions', label: 'Positions' },
          { id: 'trades', label: 'Trade History' },
          { id: 'analytics', label: 'Analytics' },
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
        variant="pills"
      />
      <TabPanels className="mt-4">
        {/* Portfolio Tab */}
        <TabPanel id="portfolio" active={activeTab === 'portfolio'}>
          <CardGrid columns={2} className="mb-6">
            <Section title="Quick Stats">
              <div className="space-y-3">
                {stats && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Win Rate</span>
                      <span className="font-mono {stats.win_rate > 50 ? 'price-up' : 'price-down'}">{stats.win_rate.toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Profit Factor</span>
                      <span className="font-mono">{stats.profit_factor.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Sharpe Ratio</span>
                      <span className="font-mono">{stats.sharpe_ratio?.toFixed(2) || 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Max Drawdown</span>
                      <span className="font-mono price-down">{stats.max_drawdown_pct.toFixed(2)}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Avg Win</span>
                      <span className="font-mono price-up">{formatPriceINR(stats.avg_win)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Avg Loss</span>
                      <span className="font-mono price-down">{formatPriceINR(stats.avg_loss)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Total Trades</span>
                      <span className="font-mono">{stats.total_trades}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Winning / Losing</span>
                      <span className="font-mono">{stats.winning_trades} / {stats.losing_trades}</span>
                    </div>
                  </>
                )}
              </div>
            </Section>

            <Section title="Monthly Returns">
              <div className="space-y-2">
                {stats?.monthly_returns.map((month, i) => (
                  <div key={i} className="flex justify-between text-sm">
                    <span className="text-text-secondary">{month.month}</span>
                    <span className="font-mono {month.return >= 0 ? 'price-up' : 'price-down'}">
                      {month.return >= 0 ? '+' : ''}{month.return.toFixed(2)}%
                    </span>
                  </div>
                ))}
              </div>
            </Section>
          </CardGrid>

          <Section title="Best & Worst Trades">
            <CardGrid columns={2}>
              <Section title="Best Trade">
                {stats?.best_trade && (
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span>{stats.best_trade.instrument.name}</span>
                      <span className="font-mono price-up">{formatPercentage(stats.best_trade.gross_pnl / stats.best_trade.quantity / stats.best_trade.order_price * 100)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">P&L</span>
                      <span className="font-mono price-up">{formatPriceINR(stats.best_trade.net_pnl || 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Type</span>
                      <span>{stats.best_trade.trade_type}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Date</span>
                      <span>{formatRelativeTime(stats.best_trade.filled_at || stats.best_trade.ordered_at)}</span>
                    </div>
                  </div>
                )}
              </Section>
              <Section title="Worst Trade">
                {stats?.worst_trade && (
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span>{stats.worst_trade.instrument.name}</span>
                      <span className="font-mono price-down">{formatPercentage(stats.worst_trade.gross_pnl / stats.worst_trade.quantity / stats.worst_trade.order_price * 100)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">P&L</span>
                      <span className="font-mono price-down">{formatPriceINR(stats.worst_trade.net_pnl || 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Type</span>
                      <span>{stats.worst_trade.trade_type}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-secondary">Date</span>
                      <span>{formatRelativeTime(stats.worst_trade.filled_at || stats.worst_trade.ordered_at)}</span>
                    </div>
                  </div>
                )}
              </Section>
            </CardGrid>
          </Section>
        </TabPanel>

        {/* Positions Tab */}
        <TabPanel id="positions" active={activeTab === 'positions'}>
          <Section title="Open Positions">
            <Card>
              <CardBody className="p-0">
                {positions.length === 0 ? (
                  <div className="p-8 text-center text-text-muted">
                    No open positions. Place a trade to get started.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border-primary">
                          <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Instrument</th>
                          <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Type</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Quantity</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Avg Entry</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Current</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Unrealized P&L</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">P&L %</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Stop Loss</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Target</th>
                          <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {positions.map((pos, i) => (
                          <tr key={pos.id} className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}>
                            <td className="px-4 py-3">
                              <div className="font-medium text-text-primary">{pos.instrument.name}</div>
                              <div className="text-xs text-text-muted">{pos.instrument.symbol}</div>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <Badge variant={pos.trade_type === 'BUY' ? 'bullish' : 'bearish'}>{pos.trade_type}</Badge>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">{pos.quantity}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">{formatPriceINR(pos.avg_entry_price)}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">{formatPriceINR(pos.current_price)}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              <span className={pos.unrealized_pnl >= 0 ? 'price-up' : 'price-down'}>
                                {pos.unrealized_pnl >= 0 ? '+' : ''}{formatPriceINR(pos.unrealized_pnl)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              <span className={pos.unrealized_pnl_pct >= 0 ? 'price-up' : 'price-down'}>
                                {pos.unrealized_pnl_pct >= 0 ? '+' : ''}{pos.unrealized_pnl_pct.toFixed(2)}%
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">
                              {pos.stop_loss ? formatPriceINR(pos.stop_loss) : '-'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">
                              {pos.target ? formatPriceINR(pos.target) : '-'}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <Button variant="ghost" size="sm" onClick={() => handleClosePosition(pos)}>
                                Close
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardBody>
            </Card>
          </Section>
        </TabPanel>

        {/* Trades Tab */}
        <TabPanel id="trades" active={activeTab === 'trades'}>
          <Section title="Trade History">
            <Card>
              <CardBody className="p-0">
                {trades.length === 0 ? (
                  <div className="p-8 text-center text-text-muted">
                    No trades yet. Place your first trade to get started.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border-primary">
                          <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Time</th>
                          <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Instrument</th>
                          <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Type</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Qty</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Order Price</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Filled Price</th>
                          <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Status</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">P&L</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Fees</th>
                        </tr>
                      </thead>
                      <tbody>
                        {trades.map((trade, i) => (
                          <tr key={trade.id} className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}>
                            <td className="px-4 py-3 text-sm text-text-muted">{formatRelativeTime(trade.ordered_at)}</td>
                            <td className="px-4 py-3">
                              <div className="font-medium text-text-primary">{trade.instrument.name}</div>
                              <div className="text-xs text-text-muted">{trade.instrument.symbol}</div>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <Badge variant={trade.trade_type === 'BUY' ? 'bullish' : 'bearish'}>{trade.trade_type}</Badge>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">{trade.quantity}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">{formatPriceINR(trade.order_price)}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                              {trade.filled_price ? formatPriceINR(trade.filled_price) : '-'}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <Badge
                                variant={
                                  trade.status === 'FILLED' ? 'bullish' :
                                  trade.status === 'PENDING' ? 'warning' :
                                  trade.status === 'CANCELLED' ? 'neutral' : 'danger'
                                }
                              >
                                {trade.status}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {trade.net_pnl !== undefined
                                ? <span className={trade.net_pnl >= 0 ? 'price-up' : 'price-down'}>{trade.net_pnl >= 0 ? '+' : ''}{formatPriceINR(trade.net_pnl)}</span>
                                : '-'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">
                              {formatPriceINR((trade.commission || 0) + (trade.taxes || 0))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardBody>
            </Card>
          </Section>
        </TabPanel>

        {/* Analytics Tab */}
        <TabPanel id="analytics" active={activeTab === 'analytics'}>
          <Section title="Performance Analytics">
            <CardGrid columns={2}>
              <Section title="P&L Distribution">
                <div className="h-64 flex items-end justify-around p-4">
                  {/* Simple bar chart placeholder */}
                  <div className="flex gap-4 h-full items-end">
                    {stats && [
                      { label: 'Wins', value: stats.winning_trades, color: 'bg-bullish-500' },
                      { label: 'Losses', value: stats.losing_trades, color: 'bg-bearish-500' },
                    ].map((item, i) => (
                      <div key={i} className="flex flex-col items-center flex-1">
                        <div className={`${item.color} rounded-t w-full max-h-[200px] transition-all`} style={{ height: `${Math.max(item.value / Math.max(stats.total_trades, 1) * 200, 20)}px` }} />
                        <span className="text-xs text-text-muted mt-2">{item.label}</span>
                        <span className="text-sm font-mono">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </Section>

              <Section title="Risk Metrics">
                <div className="space-y-3">
                  {stats && (
                    <>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Max Drawdown</span>
                        <span className="font-mono price-down">{stats.max_drawdown_pct.toFixed(2)}%</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Sharpe Ratio</span>
                        <span className="font-mono">{stats.sharpe_ratio?.toFixed(2) || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Profit Factor</span>
                        <span className="font-mono">{stats.profit_factor.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Win Rate</span>
                        <span className="font-mono {stats.win_rate > 50 ? 'price-up' : 'price-down'}">{stats.win_rate.toFixed(1)}%</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Avg Win</span>
                        <span className="font-mono price-up">{formatPriceINR(stats.avg_win)}</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Avg Loss</span>
                        <span className="font-mono price-down">{formatPriceINR(stats.avg_loss)}</span>
                      </div>
                    </>
                  )}
                </div>
              </Section>
            </CardGrid>
          </Section>
        </TabPanel>
      </TabPanels>

      {/* Create Portfolio Modal */}
      <Modal
        isOpen={showCreatePortfolio}
        onClose={() => setShowCreatePortfolio(false)}
        title="Create New Portfolio"
      >
        <div className="space-y-4">
          <Input
            label="Portfolio Name"
            placeholder="My Trading Portfolio"
            value={''}
            onChange={() => {}}
            autoFocus
          />
          <Input
            label="Initial Balance (₹)"
            type="number"
            placeholder="100000"
            value={''}
            onChange={() => {}}
          />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowCreatePortfolio(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => handleCreatePortfolio('My Portfolio', 100000)}>Create</Button>
          </div>
        </div>
      </Modal>

      {/* Trade Modal */}
      <Modal
        isOpen={showTradeModal}
        onClose={() => setShowTradeModal(false)}
        title="Place New Trade"
        size="lg"
      >
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Input
              label="Search Instrument"
              placeholder="Search by symbol or name (e.g., RELIANCE, TCS)..."
              value={searchQuery}
              onChange={(e) => handleSearchInstruments(e.target.value)}
            />
            {searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-surface-primary border border-border-primary rounded-lg shadow-lg max-h-60 overflow-y-auto z-50">
                {searchResults.map((instrument) => (
                  <button
                    key={instrument.id}
                    onClick={() => {
                      setTradeForm(prev => ({ ...prev, instrument_id: instrument.id, order_price: instrument.last_price }));
                      setSearchQuery(instrument.symbol);
                      setSearchResults([]);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-surface-secondary transition-colors flex items-center justify-between"
                  >
                    <div>
                      <div className="font-medium text-text-primary">{instrument.name}</div>
                      <div className="text-sm text-text-muted">{instrument.symbol}</div>
                    </div>
                    <div className="font-mono text-text-primary">{formatPriceINR(instrument.last_price)}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <select
              value={tradeForm.trade_type}
              onChange={(e) => setTradeForm(prev => ({ ...prev, trade_type: e.target.value as 'BUY' | 'SELL' }))}
              className="input"
            >
              {TRADE_TYPES.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
            <Input
              label="Quantity"
              type="number"
              min="1"
              value={tradeForm.quantity}
              onChange={(e) => setTradeForm(prev => ({ ...prev, quantity: parseInt(e.target.value) || 1 }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Order Price (₹)"
              type="number"
              step="0.05"
              value={tradeForm.order_price}
              onChange={(e) => setTradeForm(prev => ({ ...prev, order_price: parseFloat(e.target.value) || 0 }))}
            />
            <select
              value={''}
              onChange={() => {}}
              className="input"
            >
              {ORDER_TYPES.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Stop Loss (₹)"
              type="number"
              step="0.05"
              value={tradeForm.stop_loss}
              onChange={(e) => setTradeForm(prev => ({ ...prev, stop_loss: parseFloat(e.target.value) || 0 }))}
              hint="Optional"
            />
            <Input
              label="Target (₹)"
              type="number"
              step="0.05"
              value={tradeForm.target}
              onChange={(e) => setTradeForm(prev => ({ ...prev, target: parseFloat(e.target.value) || 0 }))}
              hint="Optional"
            />
          </div>

          {tradeForm.instrument_id && tradeForm.order_price > 0 && (
            <div className="p-3 rounded-lg bg-surface-secondary">
              <div className="text-sm text-text-secondary">Estimated Value: <span className="font-mono text-text-primary">{formatPriceINR(tradeForm.order_price * tradeForm.quantity)}</span></div>
              <div className="text-sm text-text-secondary">Est. Commission: <span className="font-mono text-text-primary">{formatPriceINR(tradeForm.order_price * tradeForm.quantity * 0.0003)}</span></div>
              <div className="text-sm text-text-secondary">Est. Taxes: <span className="font-mono text-text-primary">{formatPriceINR(tradeForm.order_price * tradeForm.quantity * 0.001)}</span></div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="secondary" onClick={() => setShowTradeModal(false)}>Cancel</Button>
            <Button variant="primary" onClick={handlePlaceTrade} disabled={!tradeForm.instrument_id || tradeForm.order_price <= 0}>
              Place Trade
            </Button>
          </div>
        </div>
      </Modal>
    </MainLayout>
  );
}