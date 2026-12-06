'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid, StatCard } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardDescription, CardBody } from '@/components/ui';
import { Tabs, TabPanels, TabPanel, Table, Badge } from '@/components/ui';
import { formatPriceINR, formatPercentage, formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { TrendingUpIcon, BarChartIcon, PieChartIcon, ActivityIcon } from 'lucide-react';

interface PortfolioAnalytics {
  portfolio_id: string;
  period_start: string;
  period_end: string;
  total_return: number;
  annualized_return: number;
  volatility: number;
  sharpe_ratio: number;
  sortino_ratio: number;
  max_drawdown: number;
  max_drawdown_pct: number;
  calmar_ratio: number;
  beta: number;
  alpha: number;
  correlation: number;
  var_95: number;
  cvar_95: number;
  monthly_returns: Array<{ month: string; return: number }>;
  rolling_returns: Array<{ date: string; return: number }>;
  drawdown_series: Array<{ date: string; drawdown: number }>;
  trade_analysis: {
    total_trades: number;
    winning_trades: number;
    losing_trades: number;
    win_rate: number;
    avg_win: number;
    avg_loss: number;
    profit_factor: number;
    avg_holding_period: number;
    best_trade: any;
    worst_trade: any;
  };
  sector_allocation: Array<{ sector: string; allocation: number }>;
  risk_metrics: {
    var_95: number;
    cvar_95: number;
    skewness: number;
    kurtosis: number;
  };
}

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState<PortfolioAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPortfolio, setSelectedPortfolio] = useState<string>('');
  const [portfolios, setPortfolios] = useState<Array<{id: string; name: string}>>([]);
  const [period, setPeriod] = useState('30d');
  const [activeTab, setActiveTab] = useState('overview');
  const { isAuthenticated } = useAuthStore();

  const fetchPortfolios = async () => {
    try {
      const data = await api.getPortfolios();
      setPortfolios(data.map(p => ({ id: p.id, name: p.name })));
      if (data.length > 0) {
        setSelectedPortfolio(data[0].id);
      }
    } catch (err) {
      console.error('Failed to fetch portfolios:', err);
    }
  };

  const fetchAnalytics = async () => {
    if (!selectedPortfolio) return;
    setIsLoading(true);
    try {
      const data = await api.getPortfolioStats(selectedPortfolio, getPeriodDays(period));
      // Transform the data to match our interface
      setAnalytics({
        portfolio_id: selectedPortfolio,
        period_start: new Date(Date.now() - getPeriodDays(period) * 24 * 60 * 60 * 1000).toISOString(),
        period_end: new Date().toISOString(),
        total_return: data.total_pnl_pct / 100,
        annualized_return: (data.total_pnl_pct / 100) * (365 / getPeriodDays(period)),
        volatility: 0, // Would calculate from returns
        sharpe_ratio: data.sharpe_ratio || 0,
        sortino_ratio: 0,
        max_drawdown: data.max_drawdown,
        max_drawdown_pct: data.max_drawdown_pct,
        calmar_ratio: 0,
        beta: 1,
        alpha: 0,
        correlation: 0,
        var_95: 0,
        cvar_95: 0,
        monthly_returns: data.monthly_returns || [],
        rolling_returns: [],
        drawdown_series: [],
        trade_analysis: {
          total_trades: data.total_trades,
          winning_trades: data.winning_trades,
          losing_trades: data.losing_trades,
          win_rate: data.win_rate,
          avg_win: data.avg_win,
          avg_loss: data.avg_loss,
          profit_factor: data.profit_factor,
          avg_holding_period: 0,
          best_trade: data.best_trade,
          worst_trade: data.worst_trade,
        },
        sector_allocation: [],
        risk_metrics: {
          var_95: 0,
          cvar_95: 0,
          skewness: 0,
          kurtosis: 0,
        },
      });
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const getPeriodDays = (period: string) => {
    switch (period) {
      case '7d': return 7;
      case '30d': return 30;
      case '90d': return 90;
      case '1y': return 365;
      case 'all': return 365 * 5;
      default: return 30;
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchPortfolios();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (selectedPortfolio) {
      fetchAnalytics();
    }
  }, [selectedPortfolio, period]);

  if (isLoading) {
    return (
      <MainLayout>
        <PageHeader
          title="Portfolio Analytics"
          description="Deep dive into your trading performance and risk metrics"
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
        title="Portfolio Analytics"
        description="Deep dive into your trading performance and risk metrics"
        actions={
          <div className="flex items-center gap-4">
            <select
              value={selectedPortfolio}
              onChange={(e) => setSelectedPortfolio(e.target.value)}
              className="input w-auto"
            >
              {portfolios.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="input w-auto"
            >
              <option value="7d">7 Days</option>
              <option value="30d">30 Days</option>
              <option value="90d">90 Days</option>
              <option value="1y">1 Year</option>
              <option value="all">All Time</option>
            </select>
          </div>
        }
      />

      {analytics && (
        <>
          {/* Overview Tab */}
          <Tabs
            tabs={[
              { id: 'overview', label: 'Overview', icon: <BarChartIcon className="w-4 h-4" /> },
              { id: 'returns', label: 'Returns', icon: <TrendingUpIcon className="w-4 h-4" /> },
              { id: 'risk', label: 'Risk', icon: <ActivityIcon className="w-4 h-4" /> },
              { id: 'trades', label: 'Trade Analysis', icon: <PieChartIcon className="w-4 h-4" /> },
            ]}
            activeTab={activeTab}
            onChange={setActiveTab}
            variant="pills"
          />
          <TabPanels className="mt-4">
            <TabPanel id="overview" active={activeTab === 'overview'}>
              <CardGrid columns={4} className="mb-6">
                <StatCard
                  label="Total Return"
                  value={formatPercentage(analytics.total_return * 100)}
                  trend={analytics.total_return >= 0 ? 'up' : 'down'}
                  icon={<TrendingUpIcon className="w-6 h-6" />}
                />
                <StatCard
                  label="Annualized Return"
                  value={formatPercentage(analytics.annualized_return * 100)}
                  trend={analytics.annualized_return >= 0 ? 'up' : 'down'}
                  icon={<TrendingUpIcon className="w-6 h-6" />}
                />
                <StatCard
                  label="Sharpe Ratio"
                  value={analytics.sharpe_ratio.toFixed(2)}
                  trend={analytics.sharpe_ratio > 1 ? 'up' : analytics.sharpe_ratio > 0 ? 'neutral' : 'down'}
                  icon={<BarChartIcon className="w-6 h-6" />}
                />
                <StatCard
                  label="Max Drawdown"
                  value={formatPercentage(analytics.max_drawdown_pct)}
                  trend="down"
                  icon={<ActivityIcon className="w-6 h-6" />}
                />
              </CardGrid>

              <CardGrid columns={4} className="mb-6">
                <StatCard
                  label="Volatility"
                  value={formatPercentage(analytics.volatility * 100)}
                />
                <StatCard
                  label="Sortino Ratio"
                  value={analytics.sortino_ratio.toFixed(2)}
                />
                <StatCard
                  label="Calmar Ratio"
                  value={analytics.calmar_ratio.toFixed(2)}
                />
                <StatCard
                  label="Beta"
                  value={analytics.beta.toFixed(2)}
                />
              </CardGrid>

              <CardGrid columns={2} className="mb-6">
                <Section title="Monthly Returns">
                  <div className="space-y-2">
                    {analytics.monthly_returns.map((month, i) => (
                      <div key={i} className="flex justify-between text-sm">
                        <span className="text-text-secondary">{month.month}</span>
                        <span className="font-mono {month.return >= 0 ? 'price-up' : 'price-down'}">
                          {month.return >= 0 ? '+' : ''}{formatPercentage(month.return * 100)}
                        </span>
                      </div>
                    ))}
                  </div>
                </Section>

                <Section title="Key Ratios">
                  <div className="space-y-3">
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Alpha</span>
                      <span className="font-mono {analytics.alpha >= 0 ? 'price-up' : 'price-down'}">{formatPercentage(analytics.alpha * 100)}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Correlation to Benchmark</span>
                      <span className="font-mono">{analytics.correlation.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">VaR (95%)</span>
                      <span className="font-mono price-down">{formatPercentage(analytics.var_95 * 100)}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">CVaR (95%)</span>
                      <span className="font-mono price-down">{formatPercentage(analytics.cvar_95 * 100)}</span>
                    </div>
                  </div>
                </Section>
              </CardGrid>
            </TabPanel>

            <TabPanel id="returns" active={activeTab === 'returns'}>
              <CardGrid columns={2} className="mb-6">
                <Section title="Rolling Returns (30-Day)">
                  <div className="h-64 flex items-end justify-around p-4">
                    <div className="flex gap-2 h-full items-end">
                      {analytics.rolling_returns.slice(-20).map((point, i) => (
                        <div key={i} className="flex flex-col items-center flex-1">
                          <div className={`${point.return >= 0 ? 'bg-bullish-500' : 'bg-bearish-500'} rounded-t w-full max-h-[200px] transition-all`} style={{ height: `${Math.min(Math.abs(point.return) * 1000 + 20, 200)}px` }} />
                          <span className="text-xs text-text-muted mt-1">{point.date.split('T')[0]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </Section>

                <Section title="Drawdown Series">
                  <div className="h-64 flex items-end justify-around p-4">
                    <div className="flex gap-2 h-full items-end">
                      {analytics.drawdown_series.slice(-20).map((point, i) => (
                        <div key={i} className="flex flex-col items-center flex-1">
                          <div className="bg-bearish-500 rounded-t w-full max-h-[200px] transition-all" style={{ height: `${Math.abs(point.drawdown) * 1000 + 10}px` }} />
                          <span className="text-xs text-text-muted mt-1">{point.date.split('T')[0]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </Section>
              </CardGrid>

              <Section title="Monthly Returns Heatmap">
                <Card>
                  <CardBody>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-border-primary">
                            <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Year</th>
                            {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(m => (
                              <th key={m} className="px-2 py-3 text-center text-sm font-semibold text-text-secondary">{m}</th>
                            ))}
                            <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">YTD</th>
                          </tr>
                        </thead>
                        <tbody>
                          {/* Would populate with monthly returns data */}
                          <tr>
                            <td className="px-4 py-3 font-mono">2024</td>
                            {analytics.monthly_returns.slice(0, 12).map((m, i) => (
                              <td key={i} className="px-2 py-3 text-center font-mono text-sm {m.return >= 0 ? 'price-up' : 'price-down'}">
                                {m.return >= 0 ? '+' : ''}{formatPercentage(m.return * 100)}
                              </td>
                            ))}
                            <td className="px-4 py-3 text-right font-mono">{formatPercentage(analytics.total_return * 100)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </CardBody>
                </Card>
              </Section>
            </TabPanel>

            <TabPanel id="risk" active={activeTab === 'risk'}>
              <CardGrid columns={4} className="mb-6">
                <StatCard label="VaR (95%)" value={formatPercentage(analytics.risk_metrics.var_95 * 100)} trend="down" />
                <StatCard label="CVaR (95%)" value={formatPercentage(analytics.risk_metrics.cvar_95 * 100)} trend="down" />
                <StatCard label="Skewness" value={analytics.risk_metrics.skewness.toFixed(2)} />
                <StatCard label="Kurtosis" value={analytics.risk_metrics.kurtosis.toFixed(2)} />
              </CardGrid>

              <Section title="Risk Analysis">
                <CardGrid columns={2}>
                  <Section title="Downside Risk">
                    <div className="space-y-3">
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Maximum Drawdown</span>
                        <span className="font-mono price-down">{formatPercentage(analytics.max_drawdown_pct)}</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Average Drawdown</span>
                        <span className="font-mono price-down">-</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Drawdown Duration (Avg)</span>
                        <span className="font-mono">-</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Recovery Time (Avg)</span>
                        <span className="font-mono">-</span>
                      </div>
                    </div>
                  </Section>

                  <Section title="Tail Risk">
                    <div className="space-y-3">
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Worst Day</span>
                        <span className="font-mono price-down">-</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Worst Week</span>
                        <span className="font-mono price-down">-</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Worst Month</span>
                        <span className="font-mono price-down">-</span>
                      </div>
                      <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                        <span className="text-text-secondary">Ulcer Index</span>
                        <span className="font-mono">-</span>
                      </div>
                    </div>
                  </Section>
                </CardGrid>
              </Section>
            </TabPanel>

            <TabPanel id="trades" active={activeTab === 'trades'}>
              <CardGrid columns={4} className="mb-6">
                <StatCard label="Total Trades" value={analytics.trade_analysis.total_trades} icon={<ActivityIcon className="w-6 h-6" />} />
                <StatCard label="Win Rate" value={formatPercentage(analytics.trade_analysis.win_rate)} trend={analytics.trade_analysis.win_rate > 50 ? 'up' : 'down'} />
                <StatCard label="Profit Factor" value={analytics.trade_analysis.profit_factor.toFixed(2)} trend={analytics.trade_analysis.profit_factor > 1 ? 'up' : 'down'} />
                <StatCard label="Avg Holding Period" value={`${analytics.trade_analysis.avg_holding_period}d`} />
              </CardGrid>

              <CardGrid columns={2} className="mb-6">
                <Section title="Win/Loss Analysis">
                  <div className="space-y-3">
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Winning Trades</span>
                      <span className="font-mono price-up">{analytics.trade_analysis.winning_trades}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Losing Trades</span>
                      <span className="font-mono price-down">{analytics.trade_analysis.losing_trades}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Average Win</span>
                      <span className="font-mono price-up">{formatPriceINR(analytics.trade_analysis.avg_win)}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Average Loss</span>
                      <span className="font-mono price-down">{formatPriceINR(analytics.trade_analysis.avg_loss)}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Largest Win</span>
                      <span className="font-mono price-up">{analytics.trade_analysis.best_trade ? formatPriceINR(analytics.trade_analysis.best_trade.net_pnl || 0) : '-'}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Largest Loss</span>
                      <span className="font-mono price-down">{analytics.trade_analysis.worst_trade ? formatPriceINR(analytics.trade_analysis.worst_trade.net_pnl || 0) : '-'}</span>
                    </div>
                  </div>
                </Section>

                <Section title="Best & Worst Trades">
                  {analytics.trade_analysis.best_trade && (
                    <div className="p-4 rounded-lg bg-bullish-50 dark:bg-bullish-900/20 border border-bullish-200 dark:border-bullish-800 mb-4">
                      <div className="font-medium text-bullish-700 dark:text-bullish-300">Best Trade</div>
                      <div className="text-sm text-text-secondary mt-1">{analytics.trade_analysis.best_trade.instrument?.name} ({analytics.trade_analysis.best_trade.instrument?.symbol})</div>
                      <div className="text-sm text-text-secondary">{analytics.trade_analysis.best_trade.trade_type} • {formatRelativeTime(analytics.trade_analysis.best_trade.filled_at || analytics.trade_analysis.best_trade.ordered_at)}</div>
                      <div className="font-mono text-bullish-600 dark:text-bullish-400 mt-2">+{formatPriceINR(analytics.trade_analysis.best_trade.net_pnl || 0)}</div>
                    </div>
                  )}
                  {analytics.trade_analysis.worst_trade && (
                    <div className="p-4 rounded-lg bg-bearish-50 dark:bg-bearish-900/20 border border-bearish-200 dark:border-bearish-800">
                      <div className="font-medium text-bearish-700 dark:text-bearish-300">Worst Trade</div>
                      <div className="text-sm text-text-secondary mt-1">{analytics.trade_analysis.worst_trade.instrument?.name} ({analytics.trade_analysis.worst_trade.instrument?.symbol})</div>
                      <div className="text-sm text-text-secondary">{analytics.trade_analysis.worst_trade.trade_type} • {formatRelativeTime(analytics.trade_analysis.worst_trade.filled_at || analytics.trade_analysis.worst_trade.ordered_at)}</div>
                      <div className="font-mono text-bearish-600 dark:text-bearish-400 mt-2">{formatPriceINR(analytics.trade_analysis.worst_trade.net_pnl || 0)}</div>
                    </div>
                  )}
                </Section>
              </CardGrid>

              <Section title="Trade Distribution">
                <Card>
                  <CardBody>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="p-4 rounded-lg bg-surface-secondary">
                        <div className="text-2xl font-bold text-text-primary">{analytics.trade_analysis.total_trades}</div>
                        <div className="text-sm text-text-muted">Total Trades</div>
                      </div>
                      <div className="p-4 rounded-lg bg-surface-secondary">
                        <div className="text-2xl font-bold price-up">{analytics.trade_analysis.winning_trades}</div>
                        <div className="text-sm text-text-muted">Wins</div>
                      </div>
                      <div className="p-4 rounded-lg bg-surface-secondary">
                        <div className="text-2xl font-bold price-down">{analytics.trade_analysis.losing_trades}</div>
                        <div className="text-sm text-text-muted">Losses</div>
                      </div>
                      <div className="p-4 rounded-lg bg-surface-secondary">
                        <div className="text-2xl font-bold text-text-primary">{analytics.trade_analysis.win_rate.toFixed(1)}%</div>
                        <div className="text-sm text-text-muted">Win Rate</div>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              </Section>
            </TabPanel>
          </TabPanels>
        </>
      )}
    </MainLayout>
  );
}