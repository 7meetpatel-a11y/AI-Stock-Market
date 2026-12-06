'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid, EmptyState } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardDescription, CardBody } from '@/components/ui';
import { Tabs, TabPanels, TabPanel } from '@/components/ui';
import { Badge, SentimentBadge, ImpactBadge } from '@/components/ui';
import { formatRelativeTime, truncate } from '@/lib/utils';
import { api } from '@/lib/api';
import { useSocketStore } from '@/lib/socket';
import { NewsArticleResponse, NewsArticleListResponse, NewsSentimentResponse } from '@/lib/api';
import { NewspaperIcon, TrendingUpIcon, AlertTriangleIcon, FilterIcon } from 'lucide-react';

const CATEGORIES = ['earnings', 'macro', 'policy', 'corporate_action', 'analyst_rating', 'merger_acquisition', 'dividend', 'ipo', 'sector', 'global_market', 'commodity', 'currency', 'general'];
const SENTIMENTS = ['positive', 'negative', 'neutral'];
const IMPACTS = ['high', 'medium', 'low'];

export default function NewsPage() {
  const [news, setNews] = useState<NewsArticleResponse[]>([]);
  const [breakingNews, setBreakingNews] = useState<NewsArticleResponse[]>([]);
  const [sentiment, setSentiment] = useState<NewsSentimentResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('latest');
  const [filters, setFilters] = useState({
    category: '',
    sentiment: '',
    impact: '',
    symbol: '',
    page: 1,
    page_size: 20,
  });
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedArticle, setSelectedArticle] = useState<NewsArticleResponse | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const { subscribeNews, onNewsUpdate, isConnected } = useSocketStore();

  const fetchNews = async () => {
    try {
      setIsLoading(true);
      const [latest, breaking, sentimentData] = await Promise.all([
        api.getNews({ ...filters, page: filters.page, page_size: filters.page_size }),
        api.getBreakingNews(5),
        api.getNewsSentiment('overall', '1h', 1),
      ]);
      setNews(latest.articles);
      setBreakingNews(breaking);
      setSentiment(sentimentData);
      setTotalPages(latest.total_pages);
      setTotalCount(latest.total);
    } catch (err) {
      console.error('Failed to fetch news:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchMoreNews = async () => {
    if (filters.page >= totalPages) return;
    try {
      const response = await api.getNews({ ...filters, page: filters.page + 1 });
      setNews(prev => [...prev, ...response.articles]);
      setFilters(prev => ({ ...prev, page: prev.page + 1 }));
    } catch (err) {
      console.error('Failed to fetch more news:', err);
    }
  };

  useEffect(() => {
    fetchNews();
    const interval = setInterval(fetchNews, 60000);
    return () => clearInterval(interval);
  }, [filters.category, filters.sentiment, filters.impact, filters.symbol]);

  // Subscribe to real-time news updates
  useEffect(() => {
    if (isConnected) {
      subscribeNews();
    }
  }, [isConnected, subscribeNews]);

  // Handle real-time news updates
  useEffect(() => {
    const unsubscribe = onNewsUpdate((update) => {
      setNews(prev => {
        if (prev.find(a => a.id === update.id)) return prev;
        return [update, ...prev].slice(0, 100);
      });
      setBreakingNews(prev => {
        if (prev.find(a => a.id === update.id)) return prev;
        return [update, ...prev].slice(0, 10);
      });
    });
    return () => unsubscribe();
  }, [onNewsUpdate]);

  const tabs = [
    { id: 'latest', label: 'Latest News', icon: <NewspaperIcon className="w-4 h-4" /> },
    { id: 'breaking', label: 'Breaking', icon: <AlertTriangleIcon className="w-4 h-4" /> },
    { id: 'sentiment', label: 'Sentiment', icon: <TrendingUpIcon className="w-4 h-4" /> },
  ];

  if (isLoading) {
    return (
      <MainLayout>
        <PageHeader
          title="News & Sentiment"
          description="Real-time financial news with AI-powered sentiment analysis"
        />
        <div className="space-y-6">
          <div className="card p-6 animate-pulse space-y-4">
            <div className="h-4 w-1/4 bg-surface-tertiary rounded" />
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-20 bg-surface-tertiary rounded" />
            ))}
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <PageHeader
        title="News & Sentiment"
        description="Real-time financial news with AI-powered sentiment analysis"
      />

      {/* Sentiment Overview */}
      {sentiment && activeTab === 'sentiment' && (
        <Section title="Market Sentiment Overview" className="mb-6">
          <CardGrid columns={4}>
            <StatCard
              label="Overall Sentiment"
              value={sentiment.weighted_sentiment_score ? (sentiment.weighted_sentiment_score * 100).toFixed(1) : '0'}
              change={0}
              trend={sentiment.weighted_sentiment_score && sentiment.weighted_sentiment_score > 0 ? 'up' : sentiment.weighted_sentiment_score && sentiment.weighted_sentiment_score < 0 ? 'down' : 'neutral'}
              icon={<TrendingUpIcon className="w-6 h-6" />}
            />
            <StatCard
              label="Total Articles"
              value={sentiment.total_articles.toLocaleString()}
            />
            <StatCard
              label="Positive"
              value={sentiment.positive_count.toLocaleString()}
              trend="up"
              icon={<NewspaperIcon className="w-6 h-6" />}
            />
            <StatCard
              label="Negative"
              value={sentiment.negative_count.toLocaleString()}
              trend="down"
              icon={<AlertTriangleIcon className="w-6 h-6" />}
            />
          </CardGrid>

          <CardGrid columns={2} className="mt-4">
            <Section title="Sentiment Distribution">
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="price-up">Positive</span>
                    <span className="font-mono price-up">{(sentiment.positive_count / sentiment.total_articles * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                    <div className="h-full bg-bullish-500" style={{ width: `${sentiment.positive_count / sentiment.total_articles * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="price-neutral">Neutral</span>
                    <span className="font-mono price-neutral">{(sentiment.neutral_count / sentiment.total_articles * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                    <div className="h-full bg-neutral-500" style={{ width: `${sentiment.neutral_count / sentiment.total_articles * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="price-down">Negative</span>
                    <span className="font-mono price-down">{(sentiment.negative_count / sentiment.total_articles * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                    <div className="h-full bg-bearish-500" style={{ width: `${sentiment.negative_count / sentiment.total_articles * 100}%` }} />
                  </div>
                </div>
              </div>
            </Section>

            <Section title="Impact Distribution">
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-bearish-600">High Impact</span>
                    <span className="font-mono">{(sentiment.high_impact_count / sentiment.total_articles * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                    <div className="h-full bg-bearish-500" style={{ width: `${sentiment.high_impact_count / sentiment.total_articles * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-yellow-600">Medium Impact</span>
                    <span className="font-mono">{(sentiment.total_articles - sentiment.high_impact_count - (sentiment.neutral_count || 0)) / sentiment.total_articles * 100}%</span>
                  </div>
                  <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                    <div className="h-full bg-yellow-500" style={{ width: `${(sentiment.total_articles - sentiment.high_impact_count) / sentiment.total_articles * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-blue-600">Low Impact</span>
                    <span className="font-mono">{(sentiment.neutral_count || 0) / sentiment.total_articles * 100}%</span>
                  </div>
                  <div className="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500" style={{ width: `${(sentiment.neutral_count || 0) / sentiment.total_articles * 100}%` }} />
                  </div>
                </div>
              </div>
            </Section>
          </CardGrid>
        </Section>
      )}

      {/* Filters */}
      <Section title="Filters" className="mb-6">
        <div className="flex flex-wrap gap-4">
          <select
            value={filters.category}
            onChange={(e) => setFilters(prev => ({ ...prev, category: e.target.value, page: 1 }))}
            className="input w-auto"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map(cat => (
              <option key={cat} value={cat}>{cat.replace('_', ' ').toUpperCase()}</option>
            ))}
          </select>
          <select
            value={filters.sentiment}
            onChange={(e) => setFilters(prev => ({ ...prev, sentiment: e.target.value, page: 1 }))}
            className="input w-auto"
          >
            <option value="">All Sentiments</option>
            {SENTIMENTS.map(s => (
              <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
            ))}
          </select>
          <select
            value={filters.impact}
            onChange={(e) => setFilters(prev => ({ ...prev, impact: e.target.value, page: 1 }))}
            className="input w-auto"
          >
            <option value="">All Impact</option>
            {IMPACTS.map(i => (
              <option key={i} value={i}>{i.charAt(0).toUpperCase() + i.slice(1)}</option>
            ))}
          </select>
          <Input
            placeholder="Filter by symbol (e.g., RELIANCE)"
            value={filters.symbol}
            onChange={(e) => setFilters(prev => ({ ...prev, symbol: e.target.value.toUpperCase(), page: 1 }))}
            className="w-48"
            leftIcon={<FilterIcon className="w-4 h-4" />}
          />
        </div>
      </Section>

      {/* News Feed */}
      <Tabs
        tabs={tabs}
        activeTab={activeTab}
        onChange={(tab) => { setActiveTab(tab); setFilters(prev => ({ ...prev, page: 1 })); fetchNews(); }}
        variant="pills"
      />
      <TabPanels className="mt-4">
        {tabs.map(tab => (
          <TabPanel key={tab.id} id={tab.id} active={activeTab === tab.id}>
            {activeTab === 'latest' && (
              <>
                <Section title="Latest News" className="mb-6">
                  <div className="space-y-4">
                    {news.length === 0 ? (
                      <EmptyState
                        icon={<NewspaperIcon className="w-8 h-8" />}
                        title="No news articles found"
                        description="Try adjusting your filters or check back later"
                      />
                    ) : (
                      news.map((article, i) => (
                        <NewsCard
                          key={article.id}
                          article={article}
                          onClick={() => { setSelectedArticle(article); setShowDetail(true); }}
                        />
                      ))
                    )}
                  </div>
                  {filters.page < totalPages && (
                    <div className="text-center mt-6">
                      <button
                        onClick={fetchMoreNews}
                        className="btn btn-secondary"
                        disabled={isLoading}
                      >
                        Load More ({news.length} / {totalCount})
                      </button>
                    </div>
                  )}
                </Section>
              </>
            )}

            {activeTab === 'breaking' && (
              <>
                <Section title="Breaking News" className="mb-6">
                  <div className="space-y-4">
                    {breakingNews.length === 0 ? (
                      <EmptyState
                        icon={<AlertTriangleIcon className="w-8 h-8" />}
                        title="No breaking news"
                        description="Check back for urgent market updates"
                      />
                    ) : (
                      breakingNews.map((article, i) => (
                        <NewsCard
                          key={article.id}
                          article={article}
                          onClick={() => { setSelectedArticle(article); setShowDetail(true); }}
                          isBreaking
                        />
                      ))
                    )}
                  </div>
                </Section>
              </>
            )}

            {activeTab === 'sentiment' && sentiment && sentiment.top_articles && (
              <Section title="Top Sentiment Articles" className="mb-6">
                <div className="space-y-4">
                  {sentiment.top_articles.map((article, i) => (
                    <NewsCard
                      key={article.id}
                      article={article}
                      onClick={() => { setSelectedArticle(article); setShowDetail(true); }}
                    />
                  ))}
                </div>
              </Section>
            )}
          </TabPanel>
        ))}
      </TabPanels>

      {/* Article Detail Modal */}
      {showDetail && selectedArticle && (
        <Modal
          isOpen={showDetail}
          onClose={() => setShowDetail(false)}
          title={selectedArticle.title}
          size="xl"
        >
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2">
              <SentimentBadge sentiment={selectedArticle.sentiment} />
              <ImpactBadge impact={selectedArticle.impact} />
              <Badge variant="info">{selectedArticle.category.replace('_', ' ').toUpperCase()}</Badge>
              <Badge variant="neutral">{selectedArticle.source_name}</Badge>
            </div>

            <div className="text-sm text-text-muted">
              Published: {formatRelativeTime(selectedArticle.published_at)} • {selectedArticle.author || 'Unknown author'}
            </div>

            {selectedArticle.summary && (
              <div className="p-4 rounded-lg bg-surface-secondary">
                <h4 className="font-medium text-text-primary mb-2">Summary</h4>
                <p className="text-text-secondary">{selectedArticle.summary}</p>
              </div>
            )}

            {selectedArticle.explanation && (
              <div>
                <h4 className="font-medium text-text-primary mb-2">AI Analysis</h4>
                <p className="text-text-secondary">{selectedArticle.explanation}</p>
              </div>
            )}

            {selectedArticle.key_points && selectedArticle.key_points.length > 0 && (
              <div>
                <h4 className="font-medium text-text-primary mb-2">Key Points</h4>
                <ul className="list-disc list-inside space-y-1 text-text-secondary">
                  {selectedArticle.key_points.map((point, i) => (
                    <li key={i}>{point}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedArticle.entities && selectedArticle.entities.length > 0 && (
              <div>
                <h4 className="font-medium text-text-primary mb-2">Entities Mentioned</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedArticle.entities.map((entity, i) => (
                    <Badge key={i} variant="neutral">{entity}</Badge>
                  ))}
                </div>
              </div>
            )}

            {selectedArticle.related_symbols && selectedArticle.related_symbols.length > 0 && (
              <div>
                <h4 className="font-medium text-text-primary mb-2">Related Symbols</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedArticle.related_symbols.map((symbol, i) => (
                    <Badge key={i} variant="info">{symbol}</Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-border-primary">
              <a
                href={selectedArticle.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                Read Full Article
              </a>
            </div>
          </div>
        </Modal>
      )}
    </MainLayout>
  );
}

function NewsCard({ article, onClick, isBreaking = false }: { article: NewsArticleResponse; onClick: () => void; isBreaking?: boolean }) {
  return (
    <Card className="hover:shadow-card-hover transition-shadow cursor-pointer" onClick={onClick}>
      <CardBody className="p-4">
        <div className="flex items-start gap-4">
          <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-surface-secondary flex items-center justify-center">
            {isBreaking ? (
              <AlertTriangleIcon className="w-5 h-5 text-bearish-500" />
            ) : (
              <NewspaperIcon className="w-5 h-5 text-text-muted" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h4 className="font-medium text-text-primary line-clamp-1">{article.title}</h4>
              {isBreaking && (
                <Badge variant="danger" size="sm">BREAKING</Badge>
              )}
            </div>
            <div className="flex items-center gap-3 text-sm text-text-muted mb-2">
              <span>{article.source_name}</span>
              <span>•</span>
              <SentimentBadge sentiment={article.sentiment} />
              <span>•</span>
              <ImpactBadge impact={article.impact} />
              {article.primary_symbol && (
                <>
                  <span>•</span>
                  <Badge variant="info">{article.primary_symbol}</Badge>
                </>
              )}
            </div>
            {article.summary && (
              <p className="text-text-secondary line-clamp-2">{truncate(article.summary, 200)}</p>
            )}
            <div className="flex items-center justify-between mt-2">
              <span className="text-xs text-text-muted">{formatRelativeTime(article.published_at)}</span>
              {article.tags && article.tags.length > 0 && (
                <div className="flex gap-1">
                  {article.tags.slice(0, 3).map((tag, i) => (
                    <Badge key={i} variant="neutral" size="sm">{tag}</Badge>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}