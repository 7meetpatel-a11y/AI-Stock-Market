'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid, StatCard } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardDescription, CardBody } from '@/components/ui';
import { Table, formatPriceColumn, formatPercentageColumn, formatVolumeColumn } from '@/components/ui';
import { Button, Input, Tabs, TabPanels, TabPanel, Badge } from '@/components/ui';
import { formatPriceINR, formatPercentage, formatVolume, formatNumber } from '@/lib/utils';
import { api } from '@/lib/api';
import { InstrumentResponse } from '@/lib/api';
import { FilterIcon, SearchIcon, DownloadIcon, SlidersHorizontalIcon } from 'lucide-react';

const SCREENER_PRESETS = [
  { id: 'top_gainers', name: 'Top Gainers', description: 'Biggest % gainers today' },
  { id: 'top_losers', name: 'Top Losers', description: 'Biggest % losers today' },
  { id: 'most_active', name: 'Most Active', description: 'Highest volume stocks' },
  { id: 'new_highs', name: '52-Week Highs', description: 'Stocks near 52-week highs' },
  { id: 'new_lows', name: '52-Week Lows', description: 'Stocks near 52-week lows' },
  { id: 'oversold', name: 'Oversold (RSI)', description: 'RSI < 30' },
  { id: 'overbought', name: 'Overbought (RSI)', description: 'RSI > 70' },
  { id: 'breakout', name: 'Breakout Stocks', description: 'Price > 20 SMA with volume' },
  { id: 'golden_cross', name: 'Golden Cross', description: '50 SMA crosses 200 SMA' },
  { id: 'high_momentum', name: 'High Momentum', description: 'Strong price momentum' },
];

const EXCHANGES = ['NSE', 'BSE'];
const INSTRUMENT_TYPES = ['EQUITY', 'ETF', 'REIT', 'INVIT'];

export default function ScreenerPage() {
  const [results, setResults] = useState<InstrumentResponse[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    exchange: '',
    instrument_type: '',
    sector: '',
    min_price: '',
    max_price: '',
    min_volume: '',
    max_volume: '',
    min_market_cap: '',
    max_market_cap: '',
    rsi_min: '',
    rsi_max: '',
    sma_50_above: false,
    sma_200_above: false,
    is_fno: false,
  });
  const [sortBy, setSortBy] = useState('change_percent');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const runScreener = async (presetId?: string) => {
    setIsLoading(true);
    try {
      let response;
      if (presetId) {
        // Use preset
        setActivePreset(presetId);
        response = await api.getInstruments({
          ...filters,
          page,
          page_size: 50
        });
      } else {
        // Use custom filters
        setActivePreset(null);
        response = await api.getInstruments({
          ...filters,
          page,
          page_size: 50
        });
      }
      setResults(response.items);
      setTotalPages(response.total_pages);
      setTotalCount(response.total);
    } catch (err) {
      console.error('Screener failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('desc');
    }
  };

  const exportResults = () => {
    // Create CSV
    const headers = ['Symbol', 'Name', 'Exchange', 'Last Price', 'Change %', 'Volume', 'Market Cap', 'Sector'];
    const rows = results.map(r => [
      r.symbol,
      r.name,
      r.exchange,
      r.last_price?.toFixed(2) || '',
      r.change_percent?.toFixed(2) || '',
      r.volume || '',
      r.market_cap || '',
      r.sector || '',
    ]);
    const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `screener_results_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    runScreener();
  }, []);

  const sortedResults = [...results].sort((a, b) => {
    const aVal = (a as Record<string, unknown>)[sortBy];
    const bVal = (b as Record<string, unknown>)[sortBy];
    if (aVal === undefined || aVal === null) return 1;
    if (bVal === undefined || bVal === null) return -1;
    const comparison = aVal > bVal ? 1 : -1;
    return sortOrder === 'asc' ? comparison : -comparison;
  });

  return (
    <MainLayout>
      <PageHeader
        title="Stock Screener"
        description="Filter and screen stocks based on technical and fundamental criteria"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportResults}>
              <DownloadIcon className="w-4 h-4" /> Export CSV
            </Button>
            <Button variant="primary" onClick={() => runScreener()}>
              <SearchIcon className="w-4 h-4" /> Run Screen
            </Button>
          </div>
        }
      />

      {/* Preset Screens */}
      <Section title="Quick Screens" className="mb-6">
        <div className="flex flex-wrap gap-2">
          {SCREENER_PRESETS.map(preset => (
            <Button
              key={preset.id}
              variant={activePreset === preset.id ? 'primary' : 'outline'}
              size="sm"
              onClick={() => runScreener(preset.id)}
              disabled={isLoading}
            >
              {preset.name}
            </Button>
          ))}
        </div>
      </Section>

      {/* Custom Filters */}
      <Section title="Custom Filters" className="mb-6">
        <Card>
          <CardBody>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Input
                label="Exchange"
                placeholder="All"
                value={filters.exchange}
                onChange={(e) => setFilters(prev => ({ ...prev, exchange: e.target.value }))}
              />
              <Input
                label="Instrument Type"
                placeholder="All"
                value={filters.instrument_type}
                onChange={(e) => setFilters(prev => ({ ...prev, instrument_type: e.target.value }))}
              />
              <Input
                label="Sector"
                placeholder="All sectors"
                value={filters.sector}
                onChange={(e) => setFilters(prev => ({ ...prev, sector: e.target.value }))}
              />
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.is_fno}
                  onChange={(e) => setFilters(prev => ({ ...prev, is_fno: e.target.checked }))}
                  className="w-4 h-4 rounded border-border-primary text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-text-secondary">F&O Only</span>
              </label>

              <Input
                label="Min Price (₹)"
                type="number"
                step="0.05"
                placeholder="0"
                value={filters.min_price}
                onChange={(e) => setFilters(prev => ({ ...prev, min_price: e.target.value }))}
              />
              <Input
                label="Max Price (₹)"
                type="number"
                step="0.05"
                placeholder="No limit"
                value={filters.max_price}
                onChange={(e) => setFilters(prev => ({ ...prev, max_price: e.target.value }))}
              />
              <Input
                label="Min Volume"
                type="number"
                placeholder="0"
                value={filters.min_volume}
                onChange={(e) => setFilters(prev => ({ ...prev, min_volume: e.target.value }))}
              />
              <Input
                label="Max Volume"
                type="number"
                placeholder="No limit"
                value={filters.max_volume}
                onChange={(e) => setFilters(prev => ({ ...prev, max_volume: e.target.value }))}
              />

              <Input
                label="Min Market Cap (Cr)"
                type="number"
                placeholder="0"
                value={filters.min_market_cap}
                onChange={(e) => setFilters(prev => ({ ...prev, min_market_cap: e.target.value }))}
              />
              <Input
                label="Max Market Cap (Cr)"
                type="number"
                placeholder="No limit"
                value={filters.max_market_cap}
                onChange={(e) => setFilters(prev => ({ ...prev, max_market_cap: e.target.value }))}
              />
              <Input
                label="RSI Min"
                type="number"
                min="0"
                max="100"
                placeholder="0"
                value={filters.rsi_min}
                onChange={(e) => setFilters(prev => ({ ...prev, rsi_min: e.target.value }))}
              />
              <Input
                label="RSI Max"
                type="number"
                min="0"
                max="100"
                placeholder="100"
                value={filters.rsi_max}
                onChange={(e) => setFilters(prev => ({ ...prev, rsi_max: e.target.value }))}
              />

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.sma_50_above}
                  onChange={(e) => setFilters(prev => ({ ...prev, sma_50_above: e.target.checked }))}
                  className="w-4 h-4 rounded border-border-primary text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-text-secondary">Price > SMA 50</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.sma_200_above}
                  onChange={(e) => setFilters(prev => ({ ...prev, sma_200_above: e.target.checked }))}
                  className="w-4 h-4 rounded border-border-primary text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-text-secondary">Price > SMA 200</span>
              </label>
            </div>
          </CardBody>
        </Card>
      </Section>

      {/* Results */}
      <Section title={`Results (${totalCount} stocks)`}>
        <Card>
          <CardBody className="p-0">
            {isLoading ? (
              <div className="p-8 text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto" />
                <p className="mt-4 text-text-muted">Screening stocks...</p>
              </div>
            ) : results.length === 0 ? (
              <div className="p-8 text-center text-text-muted">
                No stocks match your criteria. Try adjusting your filters.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border-primary">
                        {[
                          { key: 'symbol', label: 'Symbol' },
                          { key: 'name', label: 'Name' },
                          { key: 'exchange', label: 'Exchange' },
                          { key: 'last_price', label: 'Price', align: 'right' },
                          { key: 'change_percent', label: 'Change %', align: 'right' },
                          { key: 'volume', label: 'Volume', align: 'right' },
                          { key: 'market_cap', label: 'Market Cap', align: 'right' },
                          { key: 'sector', label: 'Sector' },
                        ].map(col => (
                          <th
                            key={col.key}
                            className={`px-4 py-3 text-sm font-semibold text-text-secondary ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                            onClick={() => handleSort(col.key)}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              {col.label}
                              {sortBy === col.key && (
                                <span>{sortOrder === 'asc' ? '↑' : '↓'}</span>
                              )}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sortedResults.map((stock, i) => (
                        <tr key={stock.id} className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}>
                          <td className="px-4 py-3 font-mono font-medium text-text-primary">{stock.symbol}</td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-text-primary truncate max-w-xs">{stock.name}</div>
                          </td>
                          <td className="px-4 py-3 text-sm text-text-muted">{stock.exchange}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                            {stock.last_price ? formatPriceINR(stock.last_price) : '-'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            <span className={stock.change_percent && stock.change_percent >= 0 ? 'price-up' : stock.change_percent && stock.change_percent < 0 ? 'price-down' : 'price-neutral'}>
                              {stock.change_percent ? (stock.change_percent >= 0 ? '+' : '') + stock.change_percent.toFixed(2) + '%' : '-'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">
                            {stock.volume ? formatVolume(stock.volume) : '-'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">
                            {stock.market_cap ? formatNumber(stock.market_cap / 1e7, 1) + ' Cr' : '-'}
                          </td>
                          <td className="px-4 py-3 text-sm text-text-muted">{stock.sector || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="px-4 py-3 border-t border-border-primary flex items-center justify-between">
                    <span className="text-sm text-text-muted">
                      Page {page} of {totalPages} ({totalCount} results)
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { if (page > 1) { setPage(page - 1); runScreener(); } }}
                        disabled={page === 1}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { if (page < totalPages) { setPage(page + 1); runScreener(); } }}
                        disabled={page === totalPages}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </Section>
    </MainLayout>
  );
}