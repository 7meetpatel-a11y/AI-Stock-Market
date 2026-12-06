'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardDescription, CardBody } from '@/components/ui';
import { Button, Input, Modal, ConfirmDialog } from '@/components/ui';
import { Table, formatPriceColumn, formatPercentageColumn, formatVolumeColumn } from '@/components/ui';
import { Badge } from '@/components/ui';
import { formatPriceINR, formatPercentage, formatVolume, formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api';
import { useSocketStore } from '@/lib/socket';
import { useAuthStore } from '@/lib/auth';
import { WatchlistResponse, WatchlistWithItemsResponse, WatchlistItemResponse, InstrumentResponse } from '@/lib/api';
import { PlusIcon, TrashIcon, EditIcon, SearchIcon } from 'lucide-react';

export default function WatchlistsPage() {
  const [watchlists, setWatchlists] = useState<WatchlistWithItemsResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedWatchlist, setSelectedWatchlist] = useState<WatchlistWithItemsResponse | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [watchlistToDelete, setWatchlistToDelete] = useState<string | null>(null);
  const [newWatchlistName, setNewWatchlistName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<InstrumentResponse[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const { subscribePrices, onPriceUpdate, isConnected } = useSocketStore();
  const { isAuthenticated } = useAuthStore();

  const fetchWatchlists = async () => {
    try {
      const data = await api.getWatchlists();
      // Fetch items for each watchlist
      const watchlistsWithItems = await Promise.all(
        data.map(async (wl) => {
          const items = await api.getWatchlist(wl.id);
          return items;
        })
      );
      setWatchlists(watchlistsWithItems);
      if (watchlistsWithItems.length > 0 && !selectedWatchlist) {
        setSelectedWatchlist(watchlistsWithItems[0]);
      }
    } catch (err) {
      console.error('Failed to fetch watchlists:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateWatchlist = async () => {
    if (!newWatchlistName.trim()) return;
    try {
      const watchlist = await api.createWatchlist({ name: newWatchlistName.trim() });
      const fullWatchlist = await api.getWatchlist(watchlist.id);
      setWatchlists(prev => [...prev, fullWatchlist]);
      setSelectedWatchlist(fullWatchlist);
      setShowCreateModal(false);
      setNewWatchlistName('');
    } catch (err) {
      console.error('Failed to create watchlist:', err);
    }
  };

  const handleDeleteWatchlist = async () => {
    if (!watchlistToDelete) return;
    try {
      await api.deleteWatchlist(watchlistToDelete);
      setWatchlists(prev => prev.filter(w => w.id !== watchlistToDelete));
      if (selectedWatchlist?.id === watchlistToDelete) {
        setSelectedWatchlist(watchlists.find(w => w.id !== watchlistToDelete) || null);
      }
      setShowDeleteModal(false);
      setWatchlistToDelete(null);
    } catch (err) {
      console.error('Failed to delete watchlist:', err);
    }
  };

  const handleAddInstrument = async (instrument: InstrumentResponse) => {
    if (!selectedWatchlist) return;
    try {
      await api.addWatchlistItem(selectedWatchlist.id, { instrument_id: instrument.id });
      const updated = await api.getWatchlist(selectedWatchlist.id);
      setWatchlists(prev => prev.map(w => w.id === selectedWatchlist.id ? updated : w));
      setSelectedWatchlist(updated);
      setSearchQuery('');
      setSearchResults([]);
    } catch (err) {
      console.error('Failed to add instrument:', err);
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    if (!selectedWatchlist) return;
    try {
      await api.deleteWatchlistItem(selectedWatchlist.id, itemId);
      const updated = await api.getWatchlist(selectedWatchlist.id);
      setWatchlists(prev => prev.map(w => w.id === selectedWatchlist.id ? updated : w));
      setSelectedWatchlist(updated);
    } catch (err) {
      console.error('Failed to remove item:', err);
    }
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const results = await api.searchInstruments(query);
      // Filter out already added instruments
      const existingIds = new Set(selectedWatchlist?.items.map(i => i.instrument_id) || []);
      setSearchResults(results.filter(r => !existingIds.has(r.id)));
    } catch (err) {
      console.error('Search failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  // Subscribe to price updates for watchlist items
  useEffect(() => {
    if (isConnected && selectedWatchlist) {
      const symbols = selectedWatchlist.items.map(item => `NSE:${item.instrument.symbol}`);
      subscribePrices(symbols);
    }
  }, [isConnected, selectedWatchlist, subscribePrices]);

  // Handle real-time price updates
  useEffect(() => {
    if (!selectedWatchlist) return;
    const symbols = selectedWatchlist.items.map(item => item.instrument.symbol);
    const unsubscribers = symbols.map(symbol =>
      onPriceUpdate(symbol, (update) => {
        setSelectedWatchlist(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            items: prev.items.map(item => {
              if (item.instrument.symbol === update.symbol || item.instrument.symbol === `NSE:${update.symbol}`) {
                return {
                  ...item,
                  instrument: {
                    ...item.instrument,
                    last_price: update.price,
                    change: update.change,
                    change_percent: update.change_percent,
                    volume: update.volume,
                    timestamp: update.timestamp,
                  },
                };
              }
              return item;
            }),
          };
        });
      })
    );
    return () => unsubscribers.forEach(unsub => unsub());
  }, [selectedWatchlist, onPriceUpdate]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchWatchlists();
    }
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <MainLayout>
        <PageHeader
          title="Watchlists"
          description="Manage your custom watchlists and track favorite instruments"
          actions={
            <Button variant="primary" disabled>
              <PlusIcon className="w-4 h-4" /> New Watchlist
            </Button>
          }
        />
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-1 card p-6 animate-pulse space-y-4">
            <div className="h-4 w-1/4 bg-surface-tertiary rounded" />
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 bg-surface-tertiary rounded" />
            ))}
          </div>
          <div className="lg:col-span-3 card p-6 animate-pulse">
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
        title="Watchlists"
        description="Manage your custom watchlists and track favorite instruments"
        actions={
          <Button variant="primary" onClick={() => setShowCreateModal(true)}>
            <PlusIcon className="w-4 h-4" /> New Watchlist
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Watchlist Sidebar */}
        <Section title="Your Watchlists" className="lg:col-span-1 h-fit">
          <div className="space-y-2">
            {watchlists.map((wl) => (
              <button
                key={wl.id}
                onClick={() => setSelectedWatchlist(wl)}
                className={`w-full text-left p-3 rounded-lg transition-colors ${
                  selectedWatchlist?.id === wl.id
                    ? 'bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800'
                    : 'hover:bg-surface-secondary'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-text-primary truncate">{wl.name}</span>
                  {wl.is_default && (
                    <Badge variant="info" size="sm">Default</Badge>
                  )}
                </div>
                <div className="text-sm text-text-muted mt-1">{wl.item_count} instruments</div>
              </button>
            ))}
            {watchlists.length === 0 && (
              <div className="text-center py-8 text-text-muted">
                <p className="mb-2">No watchlists yet</p>
                <Button variant="primary" size="sm" onClick={() => setShowCreateModal(true)}>
                  Create Your First Watchlist
                </Button>
              </div>
            )}
          </div>
        </Section>

        {/* Watchlist Content */}
        <div className="lg:col-span-3 space-y-6">
          {selectedWatchlist ? (
            <>
              {/* Search and Add Instruments */}
              <Section title="Add Instruments" description="Search and add stocks to your watchlist">
                <div className="relative max-w-md">
                  <Input
                    label="Search Instruments"
                    placeholder="Search by symbol or name (e.g., RELIANCE, TCS)..."
                    value={searchQuery}
                    onChange={(e) => handleSearch(e.target.value)}
                    leftIcon={<SearchIcon className="w-4 h-4" />}
                  />
                  {searchResults.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-surface-primary border border-border-primary rounded-lg shadow-lg max-h-60 overflow-y-auto z-50">
                      {searchResults.map((instrument) => (
                        <button
                          key={instrument.id}
                          onClick={() => handleAddInstrument(instrument)}
                          className="w-full px-4 py-3 text-left hover:bg-surface-secondary transition-colors flex items-center justify-between"
                        >
                          <div>
                            <div className="font-medium text-text-primary">{instrument.name}</div>
                            <div className="text-sm text-text-muted">{instrument.symbol} • {instrument.exchange}</div>
                          </div>
                          <PlusIcon className="w-4 h-4 text-text-muted" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </Section>

              {/* Watchlist Items Table */}
              <Section title={selectedWatchlist.name} description={`${selectedWatchlist.item_count} instruments`}>
                <Card>
                  <CardBody className="p-0">
                    {selectedWatchlist.items.length === 0 ? (
                      <div className="p-8 text-center text-text-muted">
                        <p className="mb-4">This watchlist is empty</p>
                        <p className="text-sm">Search and add instruments above to get started</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="border-b border-border-primary">
                              <th className="px-4 py-3 text-left text-sm font-semibold text-text-secondary">Instrument</th>
                              <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Last Price</th>
                              <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Change</th>
                              <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">% Change</th>
                              <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">Volume</th>
                              <th className="px-4 py-3 text-right text-sm font-semibold text-text-secondary">High / Low</th>
                              <th className="px-4 py-3 text-center text-sm font-semibold text-text-secondary">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedWatchlist.items.map((item, i) => (
                              <tr key={item.id} className={i % 2 === 1 ? 'bg-surface-secondary/50' : ''}>
                                <td className="px-4 py-3">
                                  <div className="font-medium text-text-primary">{item.instrument.name}</div>
                                  <div className="text-xs text-text-muted">{item.instrument.symbol} • {item.instrument.exchange}</div>
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                                  {formatPriceINR(item.instrument.last_price)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums">
                                  <span className={item.instrument.change >= 0 ? 'price-up' : 'price-down'}>
                                    {item.instrument.change >= 0 ? '+' : ''}{formatPriceINR(item.instrument.change)}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums">
                                  <span className={item.instrument.change_percent >= 0 ? 'price-up' : 'price-down'}>
                                    {item.instrument.change_percent >= 0 ? '+' : ''}{item.instrument.change_percent.toFixed(2)}%
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-text-muted">
                                  {formatVolume(item.instrument.volume)}
                                </td>
                                <td className="px-4 py-3 text-right text-sm text-text-muted">
                                  {formatPriceINR(item.instrument.high)} / {formatPriceINR(item.instrument.low)}
                                </td>
                                <td className="px-4 py-3 text-center">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemoveItem(item.id)}
                                  >
                                    <TrashIcon className="w-4 h-4" />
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
            </>
          ) : (
            <div className="card p-8 text-center">
              <p className="text-text-muted">Select a watchlist or create a new one to get started</p>
            </div>
          )}
        </div>
      </div>

      {/* Create Watchlist Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create New Watchlist"
        description="Enter a name for your new watchlist"
      >
        <div className="space-y-4">
          <Input
            label="Watchlist Name"
            placeholder="My Watchlist"
            value={newWatchlistName}
            onChange={(e) => setNewWatchlistName(e.target.value)}
            autoFocus
          />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowCreateModal(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleCreateWatchlist} disabled={!newWatchlistName.trim()}>
              Create
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Watchlist Modal */}
      <ConfirmDialog
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteWatchlist}
        title="Delete Watchlist"
        message="Are you sure you want to delete this watchlist? This action cannot be undone."
        confirmText="Delete"
        variant="danger"
      />
    </MainLayout>
  );
}