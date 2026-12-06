'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid, StatCard, PageSkeleton } from '@/components/layout';
import { Card, CardBody } from '@/components/ui';
import { formatPriceINR, formatPercentage, formatVolume, formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api';
import { useSocketStore } from '@/lib/socket';
import { useAuthStore } from '@/lib/auth';
import { QuoteResponse, MarketOverviewResponse, MarketStatusResponse } from '@/lib/api';

// Types
interface IndexQuote {
  symbol: string;
  name: string;
  last_price: number;
  change: number;
  change_percent: number;
  open: number;
  high: number;
  low: number;
  prev_close: number;
  volume: number;
  timestamp: string;
}

interface DashboardData {
  indices: IndexQuote[];
  topGainers: IndexQuote[];
  topLosers: IndexQuote[];
  mostActive: IndexQuote[];
  marketStatus: MarketStatusResponse[];
  portfolioStats?: {
    total_value: number;
    total_pnl: number;
    total_pnl_pct: number;
    day_change: number;
    day_change_pct: number;
  };
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { isAuthenticated } = useAuthStore();
  const { subscribePrices, onPriceUpdate, isConnected } = useSocketStore();

  // Market indices to track
  const indexSymbols = ['NIFTY 50', 'NIFTY BANK', 'SENSEX', 'NIFTY IT', 'NIFTY PHARMA', 'NIFTY AUTO', 'NIFTY FMCG', 'NIFTY METAL'];
  const stockSymbols = ['RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY', 'HINDUNILVR', 'ITC', 'SBIN', 'BHARTIARTL', 'KOTAKBANK'];

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Fetch market overview
      const overview = await api.getMarketOverview();

      // Fetch quotes for indices
      const indices = await api.getQuotes(['^NSEI', '^NSEBANK', '^BSESN', '^CNXIT', '^CNXPHARMA', '^CNXAUTO', '^CNXFMCG', '^CNXMETAL']);

      // Fetch quotes for top stocks
      const stocks = await api.getQuotes(stockSymbols);

      // Sort for gainers/losers/active
      const sortedByChange = [...stocks].sort((a, b) => b.change_percent - a.change_percent);
      const sortedByVolume = [...stocks].sort((a, b) => b.volume - a.volume);

      setData({
        indices: indices.map(q => ({
          symbol: q.symbol,
          name: q.name,
          last_price: q.last_price,
          change: q.change,
          change_percent: q.change_percent,
          open: q.open,
          high: q.high,
          low: q.low,
          prev_close: q.prev_close,
          volume: q.volume,
          timestamp: q.timestamp,
        })),
        topGainers: sortedByChange.slice(0, 5).map(q => ({
          symbol: q.symbol,
          name: q.name,
          last_price: q.last_price,
          change: q.change,
          change_percent: q.change_percent,
          open: q.open,
          high: q.high,
          low: q.low,
          prev_close: q.prev_close,
          volume: q.volume,
          timestamp: q.timestamp,
        })),
        topLosers: sortedByChange.slice(-5).reverse().map(q => ({
          symbol: q.symbol,
          name: q.name,
          last_price: q.last_price,
          change: q.change,
          change_percent: q.change_percent,
          open: q.open,
          high: q.high,
          low: q.low,
          prev_close: q.prev_close,
          volume: q.volume,
          timestamp: q.timestamp,
        })),
        mostActive: sortedByVolume.slice(0, 5).map(q => ({
          symbol: q.symbol,
          name: q.name,
          last_price: q.last_price,
          change: q.change,
          change_percent: q.change_percent,
          open: q.open,
          high: q.high,
          low: q.low,
          prev_close: q.prev_close,
          volume: q.volume,
          timestamp: q.timestamp,
        })),
        marketStatus: overview.market_status,
      });
    } catch (err) {
      setError('Failed to load dashboard data. Please try again.');
      console.error('Dashboard fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Subscribe to real-time price updates
  useEffect(() => {
    if (isConnected) {
      subscribePrices([...indexSymbols.map(s => `NSE:${s}`), ...stockSymbols.map(s => `NSE:${s}`)]);
    }
    return () => {
      // Cleanup handled by socket store
    };
  }, [isConnected, subscribePrices]);

  // Handle real-time price updates
  useEffect(() => {
    const unsubscribers = indexSymbols.concat(stockSymbols).map(symbol =>
      onPriceUpdate(symbol, (update) => {
        setData(prev => {
          if (!prev) return prev;
          const updateItem = (item: IndexQuote) => {
            if (item.symbol === update.symbol || item.symbol === `NSE:${update.symbol}`) {
              return {
                ...item,
                last_price: update.price,
                change: update.change,
                change_percent: update.change_percent,
                volume: update.volume,
                timestamp: update.timestamp,
              };
            }
            return item;
          };
          return {
            ...prev,
            indices: prev.indices.map(updateItem),
            topGainers: prev.topGainers.map(updateItem),
            topLosers: prev.topLosers.map(updateItem),
            mostActive: prev.mostActive.map(updateItem),
          };
        });
      })
    );

    return () => unsubscribers.forEach(unsub => unsub());
  }, [onPriceUpdate]);

  // Initial fetch and periodic refresh
  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, []);

  // Determine market status
  const primaryMarketStatus = data?.marketStatus?.[0];
  const isMarketOpen = primaryMarketStatus?.is_open || false;
  const marketSession = primaryMarketStatus?.current_session || 'closed';

  if (isLoading) {
    return (
      <MainLayout marketStatus={{ isOpen: isMarketOpen, session: marketSession }}>
        <PageSkeleton sections={4} />
      </MainLayout>
    );
  }

  if (error) {
    return (
      <MainLayout marketStatus={{ isOpen: isMarketOpen, session: marketSession }}>
        <PageHeader title="Dashboard" description="Market overview and portfolio summary" />
        <div className="flex justify-center">
          <div className="w-full max-w-2xl">
            <ErrorState title="Failed to Load" message={error} onRetry={fetchDashboardData} />
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout marketStatus={{ isOpen: isMarketOpen, session: marketSession }}>
      <PageHeader
        title="Dashboard"
        description="Real-time market overview and your portfolio summary"
      />

      {/* Market Status & Key Stats */}
      <Section title="Market Overview" className="mb-6">
        <CardGrid columns={4}>
          <StatCard
            label="NIFTY 50"
            value={data?.indices.find(i => i.symbol.includes('NSEI'))?.last_price?.toFixed(2) || '-'}
            change={data?.indices.find(i => i.symbol.includes('NSEI'))?.change_percent || 0}
            changeLabel="from prev close"
            trend={data?.indices.find(i => i.symbol.includes('NSEI'))?.change_percent || 0 > 0 ? 'up' : 'down'}
            icon={
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2z" />
              </svg>
            }
          />
          <StatCard
            label="NIFTY BANK"
            value={data?.indices.find(i => i.symbol.includes('NSEBANK'))?.last_price?.toFixed(2) || '-'}
            change={data?.indices.find(i => i.symbol.includes('NSEBANK'))?.change_percent || 0}
            changeLabel="from prev close"
            trend={data?.indices.find(i => i.symbol.includes('NSEBANK'))?.change_percent || 0 > 0 ? 'up' : 'down'}
            icon={
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            }
          />
          <StatCard
            label="SENSEX"
            value={data?.indices.find(i => i.symbol.includes('BSESN'))?.last_price?.toFixed(2) || '-'}
            change={data?.indices.find(i => i.symbol.includes('BSESN'))?.change_percent || 0}
            changeLabel="from prev close"
            trend={data?.indices.find(i => i.symbol.includes('BSESN'))?.change_percent || 0 > 0 ? 'up' : 'down'}
            icon={
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
            }
          />
          <StatCard
            label="Market Status"
            value={isMarketOpen ? 'OPEN' : 'CLOSED'}
            change={0}
            trend={isMarketOpen ? 'up' : 'neutral'}
            icon={
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            }
          />
        </CardGrid>
      </Section>

      {/* Top Indices */}
      <Section title="Key Indices" className="mb-6">
        <Card>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border-primary">
                    <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Index</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Last Price</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Change</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">% Change</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">High / Low</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.indices.map((index, i) => (
                    <tr key={index.symbol} className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-text-primary">{index.name}</div>
                        <div className="text-xs text-text-muted">{index.symbol}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                        {formatPriceINR(index.last_price)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <span className={index.change >= 0 ? 'price-up' : 'price-down'}>
                          {index.change >= 0 ? '+' : ''}{formatPriceINR(index.change)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <span className={index.change_percent >= 0 ? 'price-up' : 'price-down'}>
                          {index.change_percent >= 0 ? '+' : ''}{index.change_percent.toFixed(2)}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-text-muted">
                        {formatPriceINR(index.high)} / {formatPriceINR(index.low)}
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-text-muted">
                        {formatRelativeTime(index.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      </Section>

      {/* Top Gainers, Losers, Most Active */}
      <CardGrid columns={3} className="mb-6">
        <Section title="Top Gainers" description="Biggest percentage gainers today">
          <div className="space-y-3">
            {data?.topGainers.map((stock, i) => (
              <div key={stock.symbol} className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-secondary transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-text-primary truncate">{stock.name}</div>
                  <div className="text-sm text-text-muted">{stock.symbol}</div>
                </div>
                <div className="text-right ml-4">
                  <div className="font-mono tabular-nums text-text-primary">{formatPriceINR(stock.last_price)}</div>
                  <div className="text-sm price-up">{stock.change_percent >= 0 ? '+' : ''}{stock.change_percent.toFixed(2)}%</div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Top Losers" description="Biggest percentage losers today">
          <div className="space-y-3">
            {data?.topLosers.map((stock, i) => (
              <div key={stock.symbol} className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-secondary transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-text-primary truncate">{stock.name}</div>
                  <div className="text-sm text-text-muted">{stock.symbol}</div>
                </div>
                <div className="text-right ml-4">
                  <div className="font-mono tabular-nums text-text-primary">{formatPriceINR(stock.last_price)}</div>
                  <div className="text-sm price-down">{stock.change_percent >= 0 ? '+' : ''}{stock.change_percent.toFixed(2)}%</div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Most Active" description="Highest volume stocks today">
          <div className="space-y-3">
            {data?.mostActive.map((stock, i) => (
              <div key={stock.symbol} className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-secondary transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-text-primary truncate">{stock.name}</div>
                  <div className="text-sm text-text-muted">{stock.symbol}</div>
                </div>
                <div className="text-right ml-4">
                  <div className="font-mono tabular-nums text-text-primary">{formatPriceINR(stock.last_price)}</div>
                  <div className="text-sm text-text-muted">{formatVolume(stock.volume)}</div>
                </div>
              </div>
            ))}
          </div>
        </Section>
      </CardGrid>

      {/* Quick Actions */}
      <Section title="Quick Actions">
        <div className="flex flex-wrap gap-3">
          <a href="/market" className="btn btn-primary">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2z" />
            </svg>
            View Full Market
          </a>
          <a href="/watchlists" className="btn btn-secondary">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
            Manage Watchlists
          </a>
          <a href="/predictions" className="btn btn-secondary">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
            AI Predictions
          </a>
          <a href="/signals" className="btn btn-secondary">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            Trading Signals
          </a>
          <a href="/paper-trading" className="btn btn-secondary">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            Paper Trading
          </a>
        </div>
      </Section>
    </MainLayout>
  );
}