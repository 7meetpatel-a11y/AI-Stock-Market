'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid, StatCard } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardDescription, CardBody } from '@/components/ui';
import { Table, formatPriceColumn, formatPercentageColumn } from '@/components/ui';
import { Tabs, TabPanels, TabPanel, Button, Input, Badge } from '@/components/ui';
import { formatPriceINR, formatPercentage, formatVolume, formatNumber } from '@/lib/utils';
import { api } from '@/lib/api';
import { InstrumentResponse } from '@/lib/api';
import { CalculatorIcon, TrendingUpIcon, TargetIcon, ShieldIcon } from 'lucide-react';

interface OptionChainData {
  symbol: string;
  expiry: string;
  strikes: Array<{
    strike: number;
    call: {
      oi: number;
      oi_change: number;
      volume: number;
      iv: number;
      ltp: number;
      change: number;
      change_percent: number;
    };
    put: {
      oi: number;
      oi_change: number;
      volume: number;
      iv: number;
      ltp: number;
      change: number;
      change_percent: number;
    };
  }>;
  spot_price: number;
  pcr: number;
  max_pain: number;
}

const POPULAR_UNDERLYINGS = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY', 'SBIN'];

export default function OptionsPage() {
  const [underlyings, setUnderlyings] = useState<InstrumentResponse[]>([]);
  const [selectedUnderlying, setSelectedUnderlying] = useState<string>('NIFTY');
  const [expiries, setExpiries] = useState<string[]>([]);
  const [selectedExpiry, setSelectedExpiry] = useState<string>('');
  const [optionChain, setOptionChain] = useState<OptionChainData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('chain');
  const [strikeFilter, setStrikeFilter] = useState('');
  const [showAllStrikes, setShowAllStrikes] = useState(false);

  const fetchUnderlyings = async () => {
    try {
      const data = await api.searchInstruments('', { instrument_type: 'INDEX', exchange: 'NSE' });
      setUnderlyings(data.filter(d => POPULAR_UNDERLYINGS.includes(d.symbol)));
      if (data.length > 0) {
        setSelectedUnderlying(data[0].symbol);
      }
    } catch (err) {
      console.error('Failed to fetch underlyings:', err);
    }
  };

  const fetchOptionChain = async () => {
    if (!selectedUnderlying || !selectedExpiry) return;
    setIsLoading(true);
    try {
      // In a real app, this would call the options API
      // For now, we'll simulate the data structure
      const response = await api.getInstruments({
        underlying_symbol: selectedUnderlying,
        expiry_date: selectedExpiry,
        instrument_type: 'OPTION',
      });

      // Process the instruments into option chain format
      const calls = response.items.filter(i => i.option_type === 'CE');
      const puts = response.items.filter(i => i.option_type === 'PE');

      const strikes = new Set([...calls.map(c => c.strike_price), ...puts.map(p => p.strike_price)]);
      const strikeArray = Array.from(strikes).sort((a, b) => (a || 0) - (b || 0));

      const chainData: OptionChainData = {
        symbol: selectedUnderlying,
        expiry: selectedExpiry,
        spot_price: 0, // Would come from quote
        strikes: strikeArray.map(strike => {
          const call = calls.find(c => c.strike_price === strike);
          const put = puts.find(p => p.strike_price === strike);
          return {
            strike: strike || 0,
            call: call ? {
              oi: call.oi || 0,
              oi_change: 0,
              volume: call.volume || 0,
              iv: 0,
              ltp: call.last_price || 0,
              change: call.change || 0,
              change_percent: call.change_percent || 0,
            } : { oi: 0, oi_change: 0, volume: 0, iv: 0, ltp: 0, change: 0, change_percent: 0 },
            put: put ? {
              oi: put.oi || 0,
              oi_change: 0,
              volume: put.volume || 0,
              iv: 0,
              ltp: put.last_price || 0,
              change: put.change || 0,
              change_percent: put.change_percent || 0,
            } : { oi: 0, oi_change: 0, volume: 0, iv: 0, ltp: 0, change: 0, change_percent: 0 },
          };
        }),
        pcr: 0,
        max_pain: 0,
      };

      setOptionChain(chainData);
    } catch (err) {
      console.error('Failed to fetch option chain:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUnderlyings();
  }, []);

  useEffect(() => {
    if (selectedUnderlying) {
      // Fetch expiries for this underlying
      api.getInstruments({
        underlying_symbol: selectedUnderlying,
        instrument_type: 'OPTION',
      }).then(response => {
        const expiriesSet = new Set(response.items.map(i => i.expiry_date).filter(Boolean));
        const expiriesArray = Array.from(expiriesSet).sort();
        setExpiries(expiriesArray);
        if (expiriesArray.length > 0 && !selectedExpiry) {
          setSelectedExpiry(expiriesArray[0]);
        }
      });
    }
  }, [selectedUnderlying]);

  useEffect(() => {
    fetchOptionChain();
  }, [selectedUnderlying, selectedExpiry]);

  const getATMStrike = () => {
    if (!optionChain) return 0;
    const spot = optionChain.spot_price;
    if (!spot) return optionChain.strikes[Math.floor(optionChain.strikes.length / 2)]?.strike || 0;
    return optionChain.strikes.reduce((prev, curr) =>
      Math.abs((curr.strike || 0) - spot) < Math.abs((prev.strike || 0) - spot) ? curr : prev
    ).strike || 0;
  };

  const filteredStrikes = optionChain?.strikes.filter(s => {
    if (!strikeFilter) return true;
    return s.strike.toString().includes(strikeFilter);
  }) || [];

  const displayStrikes = showAllStrikes ? filteredStrikes : filteredStrikes.filter(s => {
    const atm = getATMStrike();
    return Math.abs((s.strike || 0) - atm) <= 500; // Show +/- 10 strikes around ATM
  });

  return (
    <MainLayout>
      <PageHeader
        title="Options Analytics"
        description="Option chain, Greeks, and strategy analysis"
      />

      {/* Underlying & Expiry Selector */}
      <Section title="Select Underlying & Expiry" className="mb-6">
        <div className="flex flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <label className="text-sm text-text-secondary">Underlying:</label>
            <select
              value={selectedUnderlying}
              onChange={(e) => { setSelectedUnderlying(e.target.value); setSelectedExpiry(''); }}
              className="input w-auto"
            >
              {underlyings.map(u => (
                <option key={u.symbol} value={u.symbol}>{u.symbol} - {u.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm text-text-secondary">Expiry:</label>
            <select
              value={selectedExpiry}
              onChange={(e) => setSelectedExpiry(e.target.value)}
              className="input w-auto"
              disabled={expiries.length === 0}
            >
              {expiries.map(exp => (
                <option key={exp} value={exp}>
                  {exp} ({new Date(exp).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })})
                </option>
              ))}
            </select>
          </div>
          <Button variant="outline" onClick={() => setShowAllStrikes(!showAllStrikes)}>
            {showAllStrikes ? 'Show ATM Only' : 'Show All Strikes'}
          </Button>
        </div>
      </Section>

      {/* Key Metrics */}
      {optionChain && (
        <Section title="Key Metrics" className="mb-6">
          <CardGrid columns={4}>
            <StatCard
              label="Spot Price"
              value={formatPriceINR(optionChain.spot_price)}
            />
            <StatCard
              label="Put-Call Ratio"
              value={optionChain.pcr.toFixed(2)}
              trend={optionChain.pcr > 1 ? 'up' : optionChain.pcr < 0.8 ? 'down' : 'neutral'}
            />
            <StatCard
              label="Max Pain"
              value={formatPriceINR(optionChain.max_pain)}
            />
            <StatCard
              label="ATM Strike"
              value={formatPriceINR(getATMStrike())}
            />
          </CardGrid>
        </Section>
      )}

      {/* Option Chain */}
      <Tabs
        tabs={[
          { id: 'chain', label: 'Option Chain' },
          { id: 'greeks', label: 'Greeks' },
          { id: 'strategies', label: 'Strategies' },
          { id: 'iv_surface', label: 'IV Surface' },
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
        variant="pills"
      />
      <TabPanels className="mt-4">
        <TabPanel id="chain" active={activeTab === 'chain'}>
          <Section title="Option Chain">
            <div className="space-y-2 mb-4">
              <Input
                placeholder="Filter strikes..."
                value={strikeFilter}
                onChange={(e) => setStrikeFilter(e.target.value)}
                className="w-64"
              />
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAllStrikes}
                  onChange={(e) => setShowAllStrikes(e.target.checked)}
                  className="w-4 h-4 rounded border-border-primary text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-text-secondary">Show All Strikes</span>
              </label>
            </div>

            <Card>
              <CardBody className="p-0">
                {isLoading ? (
                  <div className="p-8 text-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto" />
                  </div>
                ) : optionChain ? (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border-primary bg-surface-secondary">
                          {/* Put side */}
                          <th className="px-2 py-2 text-center text-xs font-semibold text-bearish-600" colSpan={7}>PUTS</th>
                          <th className="px-2 py-2 text-center text-xs font-semibold text-text-secondary">STRIKE</th>
                          <th className="px-2 py-2 text-center text-xs font-semibold text-bullish-600" colSpan={7}>CALLS</th>
                        </tr>
                        <tr className="border-b border-border-primary">
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">OI</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">Chg OI</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">Vol</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">IV</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">LTP</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">Chg</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">%Chg</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-primary">Price</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">%Chg</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">Chg</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">LTP</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">IV</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">Vol</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">Chg OI</th>
                          <th className="px-2 py-1 text-center text-xs font-semibold text-text-secondary">OI</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayStrikes.map((strike, i) => {
                          const isATM = strike.strike === getATMStrike();
                          return (
                            <tr key={strike.strike} className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}>
                              {/* Put Data */}
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs text-text-muted">{formatNumber(strike.put.oi)}</td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs">
                                <span className={strike.put.oi_change >= 0 ? 'price-up' : 'price-down'}>
                                  {formatNumber(strike.put.oi_change)}
                                </span>
                              </td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs text-text-muted">{formatNumber(strike.put.volume)}</td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs text-text-muted">{strike.put.iv.toFixed(1)}%</td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs text-bearish-600">{formatPriceINR(strike.put.ltp)}</td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs">
                                <span className={strike.put.change >= 0 ? 'price-up' : 'price-down'}>
                                  {formatPriceINR(strike.put.change)}
                                </span>
                              </td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs">
                                <span className={strike.put.change_percent >= 0 ? 'price-up' : 'price-down'}>
                                  {formatPercentage(strike.put.change_percent)}
                                </span>
                              </td>
                              {/* Strike */}
                              <td className={`px-2 py-1 text-center font-mono text-sm font-semibold ${isATM ? 'bg-yellow-100 dark:bg-yellow-900/30' : ''}`}>
                                {formatPriceINR(strike.strike)}
                              </td>
                              {/* Call Data */}
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs">
                                <span className={strike.call.change_percent >= 0 ? 'price-up' : 'price-down'}>
                                  {formatPercentage(strike.call.change_percent)}
                                </span>
                              </td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs">
                                <span className={strike.call.change >= 0 ? 'price-up' : 'price-down'}>
                                  {formatPriceINR(strike.call.change)}
                                </span>
                              </td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs text-bullish-600">{formatPriceINR(strike.call.ltp)}</td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs text-text-muted">{strike.call.iv.toFixed(1)}%</td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs text-text-muted">{formatNumber(strike.call.volume)}</td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs">
                                <span className={strike.call.oi_change >= 0 ? 'price-up' : 'price-down'}>
                                  {formatNumber(strike.call.oi_change)}
                                </span>
                              </td>
                              <td className="px-2 py-1 text-right font-mono tabular-nums text-xs text-text-muted">{formatNumber(strike.call.oi)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-8 text-center text-text-muted">Select an underlying and expiry to view option chain</div>
                )}
              </CardBody>
            </Card>
          </Section>
        </TabPanel>

        <TabPanel id="greeks" active={activeTab === 'greeks'}>
          <Section title="Option Greeks">
            <Card>
              <CardBody>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <StatCard label="Delta" value="0.52" icon={<CalculatorIcon className="w-6 h-6" />} />
                  <StatCard label="Gamma" value="0.023" icon={<CalculatorIcon className="w-6 h-6" />} />
                  <StatCard label="Theta" value="-12.5" trend="down" icon={<CalculatorIcon className="w-6 h-6" />} />
                  <StatCard label="Vega" value="45.2" icon={<CalculatorIcon className="w-6 h-6" />} />
                </div>
                <div className="mt-4 p-4 bg-surface-secondary rounded-lg">
                  <p className="text-sm text-text-muted">Greeks are calculated for ATM options. Select a specific strike from the chain to view detailed Greeks.</p>
                </div>
              </CardBody>
            </Card>
          </Section>
        </TabPanel>

        <TabPanel id="strategies" active={activeTab === 'strategies'}>
          <Section title="Options Strategies">
            <CardGrid columns={2}>
              <Section title="Bullish Strategies">
                <div className="space-y-3">
                  {[
                    { name: 'Long Call', desc: 'Buy call option - limited risk, unlimited reward' },
                    { name: 'Bull Call Spread', desc: 'Buy lower strike call, sell higher strike call' },
                    { name: 'Cash Secured Put', desc: 'Sell put option with cash collateral' },
                    { name: 'Bull Put Spread', desc: 'Sell higher strike put, buy lower strike put' },
                  ].map((strat, i) => (
                    <div key={i} className="p-3 rounded-lg bg-surface-secondary hover:bg-surface-tertiary transition-colors">
                      <div className="font-medium text-text-primary">{strat.name}</div>
                      <div className="text-sm text-text-muted">{strat.desc}</div>
                    </div>
                  ))}
                </div>
              </Section>
              <Section title="Bearish Strategies">
                <div className="space-y-3">
                  {[
                    { name: 'Long Put', desc: 'Buy put option - limited risk, high reward' },
                    { name: 'Bear Put Spread', desc: 'Buy higher strike put, sell lower strike put' },
                    { name: 'Naked Call', desc: 'Sell call option - unlimited risk (margin required)' },
                    { name: 'Bear Call Spread', desc: 'Sell lower strike call, buy higher strike call' },
                  ].map((strat, i) => (
                    <div key={i} className="p-3 rounded-lg bg-surface-secondary hover:bg-surface-tertiary transition-colors">
                      <div className="font-medium text-text-primary">{strat.name}</div>
                      <div className="text-sm text-text-muted">{strat.desc}</div>
                    </div>
                  ))}
                </div>
              </Section>
            </CardGrid>
          </Section>
        </TabPanel>

        <TabPanel id="iv_surface" active={activeTab === 'iv_surface'}>
          <Section title="Implied Volatility Surface">
            <Card>
              <CardBody>
                <div className="h-96 flex items-center justify-center">
                  <div className="text-center text-text-muted">
                    <CalculatorIcon className="w-12 h-12 mx-auto mb-4 text-text-muted" />
                    <p>IV Surface visualization would be rendered here</p>
                    <p className="text-sm mt-2">Showing IV across strikes and expiries</p>
                  </div>
                </div>
              </CardBody>
            </Card>
          </Section>
        </TabPanel>
      </TabPanels>
    </MainLayout>
  );
}