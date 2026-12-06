'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid, StatCard } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui';
import { Tabs, TabPanels, TabPanel } from '@/components/ui';
import { Table, formatPriceColumn, formatPercentageColumn, formatVolumeColumn } from '@/components/ui';
import { Badge, SentimentBadge, ImpactBadge } from '@/components/ui';
import { formatPriceINR, formatPercentage, formatVolume, formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api';
import { useSocketStore } from '@/lib/socket';
import { QuoteResponse, MarketStatusResponse } from '@/lib/api';

interface MarketData {
  indices: QuoteResponse[];
  stocks: QuoteResponse[];
  marketStatus: MarketStatusResponse[];
}

const INDEX_SYMBOLS = ['^NSEI', '^NSEBANK', '^BSESN', '^CNXIT', '^CNXPHARMA', '^CNXAUTO', '^CNXFMCG', '^CNXMETAL', '^CNXREALTY', '^CNXENERGY'];
const SECTOR_SYMBOLS = {
  'NIFTY 50': ['RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY', 'HINDUNILVR', 'ITC', 'SBIN', 'BHARTIARTL', 'KOTAKBANK'],
  'NIFTY BANK': ['HDFCBANK', 'ICICIBANK', 'KOTAKBANK', 'AXISBANK', 'SBIN', 'INDUSINDBK', 'BANKBARODA', 'PNB', 'FEDERALBNK', 'IDFCFIRSTB'],
  'NIFTY IT': ['TCS', 'INFY', 'HCLTECH', 'WIPRO', 'TECHM', 'LTIM', 'MPHASIS', 'PERSISTENT', 'COFORGE', 'CYIENT'],
  'NIFTY PHARMA': ['SUNPHARMA', 'CIPLA', 'DRREDDY', 'DIVISLAB', 'BIOCON', 'LUPIN', 'TORNTPHARM', 'ALKEM', 'ZYDUSLIFE', 'GLENMARK'],
  'NIFTY AUTO': ['MARUTI', 'TATAMOTORS', 'M&M', 'BAJAJ-AUTO', 'EICHERMOT', 'HEROMOTOCO', 'TVSMOTOR', 'ASHOKLEY', 'BOSCHLTD', 'MOTHERSON'],
  'NIFTY FMCG': ['HINDUNILVR', 'ITC', 'NESTLEIND', 'BRITANNIA', 'GODREJCP', 'DABUR', 'MARICO', 'COLPAL', 'UBL', 'RADICO'],
  'NIFTY METAL': ['TATASTEEL', 'JSWSTEEL', 'HINDALCO', 'VEDL', 'SAIL', 'JINDALSTEL', 'NMDC', 'RATNAMANI', 'APLAPOLLO', 'WELCORP'],
};

export default function MarketPage() {
  const [data, setData] = useState<MarketData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeSector, setActiveSector] = useState('NIFTY 50');
  const [sectorStocks, setSectorStocks] = useState<QuoteResponse[]>([]);
  const [sectorLoading, setSectorLoading] = useState(false);
  const { subscribePrices, onPriceUpdate, isConnected } = useSocketStore();

  const fetchMarketData = async () => {
    try {
      setIsLoading(true);
      const [indices, stocks, marketStatus] = await Promise.all([
        api.getQuotes(INDEX_SYMBOLS),
        api.getQuotes(SECTOR_SYMBOLS['NIFTY 50']),
        api.getMarketStatus(),
      ]);

      setData({
        indices,
        stocks,
        marketStatus,
      });
    } catch (err) {
      console.error('Market fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSectorStocks = async (sector: string) => {
    setSectorLoading(true);
    try {
      const symbols = SECTOR_SYMBOLS[sector as keyof typeof SECTOR_SYMBOLS] || [];
      const stocks = await api.getQuotes(symbols);
      setSectorStocks(stocks);
    } catch (err) {
      console.error('Sector fetch error:', err);
    } finally {
      setSectorLoading(false);
    }
  };

  // Subscribe to real-time updates
  useEffect(() => {
    if (isConnected) {
      const allSymbols = [...INDEX_SYMBOLS, ...Object.values(SECTOR_SYMBOLS).flat()];
      subscribePrices(allSymbols.map(s => `NSE:${s}`));
    }
  }, [isConnected, subscribePrices]);

  // Handle real-time price updates
  useEffect(() => {
    const allSymbols = [...INDEX_SYMBOLS, ...Object.values(SECTOR_SYMBOLS).flat()];
    const unsubscribers = allSymbols.map(symbol =>
      onPriceUpdate(symbol, (update) => {
        setData(prev => {
          if (!prev) return prev;
          const updateItem = (item: QuoteResponse) => {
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
            stocks: prev.stocks.map(updateItem),
          };
        });

        // Also update sector stocks if they match
        setSectorStocks(prev =>
          prev.map(item => {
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
          })
        );
      })
    );

    return () => unsubscribers.forEach(unsub => unsub());
  }, [onPriceUpdate]);

  // Initial fetch
  useEffect(() => {
    fetchMarketData();
    fetchSectorStocks(activeSector);
  }, []);

  // Fetch sector stocks when active sector changes
  useEffect(() => {
    fetchSectorStocks(activeSector);
  }, [activeSector]);

  // Periodic refresh
  useEffect(() => {
    const interval = setInterval(fetchMarketData, 30000);
    return () => clearInterval(interval);
  }, []);

  const primaryMarketStatus = data?.marketStatus?.[0];
  const isMarketOpen = primaryMarketStatus?.is_open || false;
  const marketSession = primaryMarketStatus?.current_session || 'closed';

  const sectors = Object.keys(SECTOR_SYMBOLS);

  if (isLoading) {
    return (
      <MainLayout marketStatus={{ isOpen: isMarketOpen, session: marketSession }}>
        <PageHeader title="Market" description="Real-time market data and sector analysis" />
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
    <MainLayout marketStatus={{ isOpen: isMarketOpen, session: marketSession }}>
      <PageHeader
        title="Market"
        description="Real-time market data, indices, and sector analysis"
      />

      {/* Key Indices */}
      <Section title="Key Indices" className="mb-6">
        <CardGrid columns={4}>
          {data?.indices.slice(0, 4).map((index) => (
            <StatCard
              key={index.symbol}
              label={index.name}
              value={formatPriceINR(index.last_price)}
              change={index.change_percent}
              changeLabel="from prev close"
              trend={index.change_percent >= 0 ? 'up' : 'down'}
              icon={
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2z" />
                </svg>
              }
            />
          ))}
        </CardGrid>
      </Section>

      {/* All Indices Table */}
      <Section title="All Indices" className="mb-6">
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
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Open</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">High / Low</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Volume</th>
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
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">
                        {formatPriceINR(index.open)}
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-text-muted">
                        {formatPriceINR(index.high)} / {formatPriceINR(index.low)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">
                        {formatVolume(index.volume)}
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

      {/* Sector Analysis */}
      <Section title="Sector Analysis" className="mb-6">
        <Tabs
          tabs={sectors.map(s => ({ id: s, label: s }))}
          activeTab={activeSector}
          onChange={setActiveSector}
          variant="pills"
        />
        <TabPanels className="mt-4">
          {sectors.map(sector => (
            <TabPanel key={sector} id={sector} active={activeSector === sector}>
              <Card>
                <CardBody className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border-primary">
                          <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Stock</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Last Price</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Change</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">% Change</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Volume</th>
                          <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">High / Low</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sectorLoading ? (
                          Array.from({ length: 5 }).map((_, i) => (
                            <tr key={i}>
                              <td className="px-4 py-3"><div className="h-4 w-24 bg-surface-tertiary rounded animate-pulse" /></td>
                              <td className="px-4 py-3"><div className="h-4 w-20 bg-surface-tertiary rounded animate-pulse" /></td>
                              <td className="px-4 py-3"><div className="h-4 w-20 bg-surface-tertiary rounded animate-pulse" /></td>
                              <td className="px-4 py-3"><div className="h-4 w-20 bg-surface-tertiary rounded animate-pulse" /></td>
                              <td className="px-4 py-3"><div className="h-4 w-20 bg-surface-tertiary rounded animate-pulse" /></td>
                              <td className="px-4 py-3"><div className="h-4 w-28 bg-surface-tertiary rounded animate-pulse" /></td>
                            </tr>
                          ))
                        ) : (
                          sectorStocks.map((stock, i) => (
                            <tr key={stock.symbol} className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}>
                              <td className="px-4 py-3">
                                <div className="font-medium text-text-primary">{stock.name}</div>
                                <div className="text-xs text-text-muted">{stock.symbol}</div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                                {formatPriceINR(stock.last_price)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">
                                <span className={stock.change >= 0 ? 'price-up' : 'price-down'}>
                                  {stock.change >= 0 ? '+' : ''}{formatPriceINR(stock.change)}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">
                                <span className={stock.change_percent >= 0 ? 'price-up' : 'price-down'}>
                                  {stock.change_percent >= 0 ? '+' : ''}{stock.change_percent.toFixed(2)}%
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">
                                {formatVolume(stock.volume)}
                              </td>
                              <td className="px-4 py-3 text-right text-sm text-text-muted">
                                {formatPriceINR(stock.high)} / {formatPriceINR(stock.low)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardBody>
              </Card>
            </TabPanel>
          ))}
        </TabPanels>
      </Section>

      {/* Top Stocks */}
      <CardGrid columns={2} className="mb-6">
        <Section title="Top Gainers" description="Biggest percentage gainers in NIFTY 50">
          <div className="space-y-3">
            {data?.stocks
              .sort((a, b) => b.change_percent - a.change_percent)
              .slice(0, 5)
              .map((stock, i) => (
                <div key={stock.symbol} className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-secondary transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-text-primary truncate">{stock.name}</div>
                    <div className="text-sm text-text-muted">{stock.symbol}</div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="font-mono tabular-nums text-text-primary">{formatPriceINR(stock.last_price)}</div>
                    <div className="text-sm price-up">+{stock.change_percent.toFixed(2)}%</div>
                  </div>
                </div>
              ))}
          </div>
        </Section>

        <Section title="Top Losers" description="Biggest percentage losers in NIFTY 50">
          <div className="space-y-3">
            {data?.stocks
              .sort((a, b) => a.change_percent - b.change_percent)
              .slice(0, 5)
              .map((stock, i) => (
                <div key={stock.symbol} className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-secondary transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-text-primary truncate">{stock.name}</div>
                    <div className="text-sm text-text-muted">{stock.symbol}</div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="font-mono tabular-nums text-text-primary">{formatPriceINR(stock.last_price)}</div>
                    <div className="text-sm price-down">{stock.change_percent.toFixed(2)}%</div>
                  </div>
                </div>
              ))}
          </div>
        </Section>
      </CardGrid>

      <CardGrid columns={2} className="mb-6">
        <Section title="Most Active" description="Highest volume stocks in NIFTY 50">
          <div className="space-y-3">
            {data?.stocks
              .sort((a, b) => b.volume - a.volume)
              .slice(0, 5)
              .map((stock, i) => (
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

        <Section title="52-Week Highs" description="Stocks near 52-week highs">
          <div className="space-y-3">
            {data?.stocks
              .filter(s => s.high > 0 && s.last_price / s.high > 0.95)
              .sort((a, b) => b.last_price / b.high - a.last_price / a.high)
              .slice(0, 5)
              .map((stock, i) => (
                <div key={stock.symbol} className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-secondary transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-text-primary truncate">{stock.name}</div>
                    <div className="text-sm text-text-muted">{stock.symbol}</div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="font-mono tabular-nums text-text-primary">{formatPriceINR(stock.last_price)}</div>
                    <div className="text-sm text-text-muted">
                      {(stock.last_price / stock.high * 100).toFixed(1)}% of high
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </Section>
      </CardGrid>
    </MainLayout>
  );
}