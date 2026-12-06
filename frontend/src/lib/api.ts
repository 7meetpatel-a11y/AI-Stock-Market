import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { getToken, removeToken, setToken } from './auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

class ApiClient {
  private client: AxiosInstance;
  private refreshPromise: Promise<string> | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    // Request interceptor - add auth token
    this.client.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        const token = getToken();
        if (token && config.headers) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor - handle token refresh
    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;

          try {
            const newToken = await this.refreshAccessToken();
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
            }
            return this.client(originalRequest);
          } catch (refreshError) {
            // Refresh failed, redirect to login
            removeToken();
            if (typeof window !== 'undefined') {
              window.location.href = '/login';
            }
            return Promise.reject(refreshError);
          }
        }

        return Promise.reject(error);
      }
    );
  }

  private async refreshAccessToken(): Promise<string> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      const refreshToken = getToken(); // In production, store refresh token separately
      const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
        refresh_token: refreshToken,
      });
      const { access_token } = response.data;
      setToken(access_token);
      return access_token;
    })();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  // Generic request methods
  async get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
    const response = await this.client.get<T>(url, { params });
    return response.data;
  }

  async post<T>(url: string, data?: unknown): Promise<T> {
    const response = await this.client.post<T>(url, data);
    return response.data;
  }

  async put<T>(url: string, data?: unknown): Promise<T> {
    const response = await this.client.put<T>(url, data);
    return response.data;
  }

  async patch<T>(url: string, data?: unknown): Promise<T> {
    const response = await this.client.patch<T>(url, data);
    return response.data;
  }

  async delete<T>(url: string): Promise<T> {
    const response = await this.client.delete<T>(url);
    return response.data;
  }

  // Market data endpoints
  async getQuote(symbol: string) {
    return this.get<QuoteResponse>(`/market/quote/${symbol}`);
  }

  async getQuotes(symbols: string[]) {
    return this.get<QuoteResponse[]>(`/market/quotes`, { params: { symbols: symbols.join(',') } });
  }

  async getMarketData(symbol: string, interval: string, limit?: number, fromDate?: string, toDate?: string) {
    return this.get<MarketDataResponse>(`/market/market-data/${symbol}`, {
      params: { interval, limit, from_date: fromDate, to_date: toDate },
    });
  }

  async getTechnicalIndicators(symbol: string, interval: string, limit?: number) {
    return this.get<TechnicalIndicatorResponse>(`/market/technical-indicators/${symbol}`, {
      params: { interval, limit },
    });
  }

  async getMarketOverview() {
    return this.get<MarketOverviewResponse>(`/market/overview`);
  }

  async getMarketStatus() {
    return this.get<MarketStatusResponse[]>(`/market/status`);
  }

  async searchInstruments(query: string, filters?: InstrumentSearchFilters) {
    return this.get<InstrumentResponse[]>(`/market/instruments/search`, {
      params: { q: query, ...filters },
    });
  }

  async getInstruments(filters?: InstrumentSearchFilters, page?: number, pageSize?: number) {
    return this.get<PaginatedResponse<InstrumentResponse>>(`/market/instruments`, {
      params: { ...filters, page, page_size: pageSize },
    });
  }

  // Predictions
  async getLatestPredictions(symbol: string) {
    return this.get<LatestPredictionResponse>(`/predictions/${symbol}/latest`);
  }

  async getPredictionHistory(symbol: string, horizon?: string, limit?: number) {
    return this.get<PredictionResponse[]>(`/predictions/${symbol}/history`, {
      params: { horizon, limit },
    });
  }

  async getPredictionExplanation(symbol: string, predictionId: string) {
    return this.get<PredictionExplanation>(`/predictions/${symbol}/explanation/${predictionId}`);
  }

  async getModelPerformance(horizon?: string) {
    return this.get<ModelPerformanceSummary[]>(`/predictions/performance/summary`, {
      params: { horizon },
    });
  }

  // Signals
  async getSignals(filters?: SignalFilters) {
    return this.get<PaginatedResponse<SignalResponse>>('/signals', { params: filters });
  }

  async getActiveSignals() {
    return this.get<SignalSummary[]>('/signals/active');
  }

  async getSignal(signalId: string) {
    return this.get<SignalResponse>(`/signals/${signalId}`);
  }

  // News
  async getNews(filters?: NewsFilters) {
    return this.get<NewsArticleListResponse>('/news', { params: filters });
  }

  async getLatestNews(limit?: number) {
    return this.get<NewsArticleResponse[]>('/news/latest', { params: { limit } });
  }

  async getBreakingNews(limit?: number) {
    return this.get<NewsArticleResponse[]>('/news/breaking', { params: { limit } });
  }

  async getNewsForSymbol(symbol: string, days?: number, page?: number, pageSize?: number) {
    return this.get<NewsArticleListResponse>(`/news/symbol/${symbol}`, {
      params: { days, page, page_size: pageSize },
    });
  }

  async getNewsSentiment(symbol: string, interval?: string, days?: number) {
    return this.get<NewsSentimentResponse>(`/news/sentiment/${symbol}`, {
      params: { interval, days },
    });
  }

  // Watchlists
  async getWatchlists() {
    return this.get<WatchlistResponse[]>('/watchlists');
  }

  async getWatchlist(watchlistId: string) {
    return this.get<WatchlistWithItemsResponse>(`/watchlists/${watchlistId}`);
  }

  async createWatchlist(data: WatchlistCreate) {
    return this.post<WatchlistResponse>('/watchlists', data);
  }

  async updateWatchlist(watchlistId: string, data: WatchlistUpdate) {
    return this.patch<WatchlistResponse>(`/watchlists/${watchlistId}`, data);
  }

  async deleteWatchlist(watchlistId: string) {
    return this.delete(`/watchlists/${watchlistId}`);
  }

  async addWatchlistItem(watchlistId: string, data: WatchlistItemCreate) {
    return this.post<WatchlistItemResponse>(`/watchlists/${watchlistId}/items`, data);
  }

  async bulkAddWatchlistItems(watchlistId: string, instrumentIds: string[]) {
    return this.post<WatchlistItemResponse[]>(`/watchlists/${watchlistId}/items/bulk`, { instrument_ids: instrumentIds });
  }

  async updateWatchlistItem(watchlistId: string, itemId: string, data: WatchlistItemUpdate) {
    return this.patch<WatchlistItemResponse>(`/watchlists/${watchlistId}/items/${itemId}`, data);
  }

  async deleteWatchlistItem(watchlistId: string, itemId: string) {
    return this.delete(`/watchlists/${watchlistId}/items/${itemId}`);
  }

  async reorderWatchlistItems(watchlistId: string, itemOrders: { id: string; sort_order: number }[]) {
    return this.post<WatchlistItemResponse[]>(`/watchlists/${watchlistId}/reorder`, { item_orders: itemOrders });
  }

  // Paper Trading
  async getPortfolios() {
    return this.get<PaperPortfolioResponse[]>('/paper-trading/portfolios');
  }

  async getPortfolio(portfolioId: string) {
    return this.get<PaperPortfolioResponse>(`/paper-trading/portfolios/${portfolioId}`);
  }

  async createPortfolio(data: PaperPortfolioCreate) {
    return this.post<PaperPortfolioResponse>('/paper-trading/portfolios', data);
  }

  async getTrades(portfolioId: string, filters?: TradeFilters) {
    return this.get<PaperTradeListResponse>(`/paper-trading/portfolios/${portfolioId}/trades`, { params: filters });
  }

  async createTrade(portfolioId: string, data: PaperTradeCreate) {
    return this.post<PaperTradeResponse>(`/paper-trading/portfolios/${portfolioId}/trades`, data);
  }

  async updateTrade(portfolioId: string, tradeId: string, data: PaperTradeUpdate) {
    return this.patch<PaperTradeResponse>(`/paper-trading/portfolios/${portfolioId}/trades/${tradeId}`, data);
  }

  async closeTrade(portfolioId: string, tradeId: string, exitPrice: number) {
    return this.post<PaperTradeResponse>(`/paper-trading/portfolios/${portfolioId}/trades/${tradeId}/close`, null, {
      params: { exit_price: exitPrice },
    });
  }

  async getPositions(portfolioId: string) {
    return this.get<PaperPositionResponse[]>(`/paper-trading/portfolios/${portfolioId}/positions`);
  }

  async getPortfolioStats(portfolioId: string, days?: number) {
    return this.get<PaperTradingStats>(`/paper-trading/portfolios/${portfolioId}/stats`, { params: { days } });
  }

  // Notifications
  async getNotifications(filters?: NotificationFilters) {
    return this.get<NotificationListResponse>('/notifications', { params: filters });
  }

  async getNotificationStats() {
    return this.get<NotificationStats>('/notifications/stats');
  }

  async markNotificationRead(notificationId: string) {
    return this.patch<NotificationResponse>(`/notifications/${notificationId}/read`);
  }

  async markNotificationsRead(notificationIds?: string[]) {
    return this.post<{ marked_read: number }>('/notifications/read', { notification_ids: notificationIds });
  }

  async deleteNotification(notificationId: string) {
    return this.delete(`/notifications/${notificationId}`);
  }

  async getNotificationPreferences() {
    return this.get<NotificationPreferenceResponse>('/notifications/preferences');
  }

  async updateNotificationPreferences(data: NotificationPreferenceUpdate) {
    return this.patch<NotificationPreferenceResponse>('/notifications/preferences', data);
  }

  async subscribePush(subscription: PushSubscriptionCreate) {
    return this.post<PushSubscriptionResponse>('/notifications/push/subscribe', subscription);
  }

  async unsubscribePush(endpoint: string) {
    return this.delete('/notifications/push/unsubscribe', { params: { endpoint } });
  }

  async getPushSubscriptions() {
    return this.get<PushSubscriptionResponse[]>('/notifications/push/subscriptions');
  }

  // Auth
  async login(email: string, password: string, rememberMe: boolean = false) {
    const formData = new FormData();
    formData.append('username', email);
    formData.append('password', password);

    const response = await this.client.post<TokenResponse>('/auth/login', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }

  async register(data: UserCreate) {
    return this.post<UserResponse>('/auth/register', data);
  }

  async logout() {
    return this.post<MessageResponse>('/auth/logout');
  }

  async getCurrentUser() {
    return this.get<UserResponse>('/users/me');
  }

  async updateProfile(data: UserUpdate) {
    return this.patch<UserResponse>('/users/me', data);
  }

  async changePassword(data: ChangePasswordRequest) {
    return this.post<MessageResponse>('/auth/change-password', data);
  }

  async requestEmailVerification(email: string) {
    return this.post<MessageResponse>('/auth/verify-email/request', { email });
  }

  async confirmEmailVerification(token: string) {
    return this.post<MessageResponse>('/auth/verify-email/confirm', { token });
  }

  async requestPasswordReset(email: string) {
    return this.post<MessageResponse>('/auth/forgot-password', { email });
  }

  async resetPassword(token: string, password: string, confirmPassword: string) {
    return this.post<MessageResponse>('/auth/reset-password', { token, password, confirm_password });
  }

  async getSessions() {
    return this.get<UserSessionResponse[]>('/auth/sessions');
  }

  async revokeSession(sessionId: string) {
    return this.delete(`/auth/sessions/${sessionId}`);
  }

  async revokeAllSessions() {
    return this.post<MessageResponse>('/auth/logout-all');
  }
}

// Types (inline for now, would be in types/index.ts)
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface InstrumentResponse {
  id: string;
  symbol: string;
  name: string;
  exchange: string;
  instrument_type: string;
  isin?: string;
  sector?: string;
  industry?: string;
  lot_size: number;
  tick_size: number;
  is_fno: boolean;
  is_active: boolean;
  market_cap?: number;
  face_value?: number;
  expiry_date?: string;
  strike_price?: number;
  option_type?: string;
  underlying_symbol?: string;
  description?: string;
  logo_url?: string;
  created_at: string;
  updated_at: string;
}

export interface QuoteResponse {
  symbol: string;
  name: string;
  exchange: string;
  last_price: number;
  change: number;
  change_percent: number;
  open: number;
  high: number;
  low: number;
  prev_close: number;
  volume: number;
  vwap?: number;
  timestamp: string;
  is_market_open: boolean;
}

export interface MarketDataResponse {
  instrument_id: string;
  instrument_symbol: string;
  interval: string;
  data: MarketDataPoint[];
  count: number;
  latest_timestamp?: string;
}

export interface MarketDataPoint {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  vwap?: number;
  oi?: number;
  change?: number;
  change_percent?: number;
}

export interface TechnicalIndicatorResponse {
  instrument_id: string;
  instrument_symbol: string;
  interval: string;
  data: TechnicalIndicatorPoint[];
  count: number;
  latest_timestamp?: string;
}

export interface TechnicalIndicatorPoint {
  timestamp: string;
  ema_9?: number;
  ema_20?: number;
  ema_50?: number;
  sma_50?: number;
  sma_200?: number;
  supertrend?: number;
  supertrend_direction?: number;
  adx?: number;
  di_plus?: number;
  di_minus?: number;
  rsi?: number;
  stoch_rsi_k?: number;
  stoch_rsi_d?: number;
  macd?: number;
  macd_signal?: number;
  macd_histogram?: number;
  bb_upper?: number;
  bb_middle?: number;
  bb_lower?: number;
  bb_width?: number;
  atr?: number;
  obv?: number;
  vwap?: number;
  volume_sma_20?: number;
  relative_volume?: number;
  pivot_point?: number;
  resistance_1?: number;
  resistance_2?: number;
  support_1?: number;
  support_2?: number;
  fib_236?: number;
  fib_382?: number;
  fib_500?: number;
  fib_618?: number;
  fib_786?: number;
}

export interface MarketOverviewResponse {
  indices: QuoteResponse[];
  market_status: MarketStatusResponse;
  timestamp: string;
}

export interface MarketStatusResponse {
  exchange: string;
  is_open: boolean;
  current_session?: string;
  session_start?: string;
  session_end?: string;
  next_session_start?: string;
  last_updated: string;
  metadata?: Record<string, unknown>;
}

export interface PredictionResponse {
  id: string;
  instrument_id: string;
  instrument_symbol: string;
  instrument_name: string;
  horizon: string;
  prediction_timestamp: string;
  current_price: number;
  current_volume?: number;
  direction: string;
  bullish_probability: number;
  bearish_probability: number;
  sideways_probability: number;
  confidence: number;
  target_price?: number;
  stop_loss?: number;
  entry_zone_low?: number;
  entry_zone_high?: number;
  model_type: string;
  model_version: string;
  contributing_factors?: Record<string, unknown>;
  expires_at: string;
  is_expired: boolean;
  actual_direction?: string;
  actual_price_at_expiry?: number;
  outcome_correct?: boolean;
  profit_loss_pct?: number;
  created_at: string;
  updated_at: string;
}

export interface LatestPredictionResponse {
  instrument_id: string;
  instrument_symbol: string;
  instrument_name: string;
  current_price: number;
  predictions: PredictionResponse[];
  generated_at: string;
}

export interface PredictionExplanation {
  prediction_id: string;
  instrument_symbol: string;
  horizon: string;
  direction: string;
  confidence: number;
  key_factors: FeatureImportance[];
  technical_summary: string;
  volume_analysis: string;
  news_impact?: string;
  risk_factors: string[];
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  description?: string;
}

export interface ModelPerformanceSummary {
  model_type: string;
  horizon: string;
  total_predictions: number;
  accuracy: number;
  directional_accuracy?: number;
  avg_return?: number;
  sharpe_ratio?: number;
  last_updated: string;
}

export interface SignalResponse {
  id: string;
  instrument_id: string;
  instrument_symbol: string;
  instrument_name: string;
  signal_type: string;
  status: string;
  current_price: number;
  entry_zone_low: number;
  entry_zone_high: number;
  target_zone_low?: number;
  target_zone_high?: number;
  stop_loss: number;
  risk_reward_ratio?: number;
  confidence: number;
  prediction_horizon: string;
  supporting_indicators?: string[];
  news_impact?: Record<string, unknown>;
  volume_confirmation?: boolean;
  generated_at: string;
  expires_at: string;
  closed_at?: string;
  outcome?: string;
  exit_price?: number;
  profit_loss_pct?: number;
  max_favorable_pct?: number;
  max_adverse_pct?: number;
  source: string;
  metadata?: Record<string, unknown>;
}

export interface SignalSummary {
  instrument_symbol: string;
  instrument_name: string;
  signal_type: string;
  confidence: number;
  current_price: number;
  entry_zone: string;
  target_zone?: string;
  stop_loss: number;
  risk_reward_ratio?: number;
  generated_at: string;
  expires_at: string;
  time_remaining_minutes: number;
}

export interface NewsArticleResponse {
  id: string;
  title: string;
  summary?: string;
  url: string;
  source_name: string;
  published_at: string;
  category: string;
  sentiment: string;
  sentiment_score?: number;
  impact: string;
  impact_score?: number;
  primary_symbol?: string;
  related_symbols?: string[];
  content?: string;
  author?: string;
  fetched_at: string;
  tags?: string[];
  explanation?: string;
  key_points?: string[];
  entities?: string[];
  language: string;
  is_duplicate: boolean;
  is_processed: boolean;
  created_at: string;
}

export interface NewsArticleListResponse {
  articles: NewsArticleResponse[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface NewsSentimentResponse {
  instrument_id?: string;
  instrument_symbol?: string;
  period_start: string;
  period_end: string;
  interval: string;
  total_articles: number;
  positive_count: number;
  negative_count: number;
  neutral_count: number;
  avg_sentiment_score?: number;
  weighted_sentiment_score?: number;
  high_impact_count: number;
  avg_impact_score?: number;
  top_categories?: Array<{ category: string; count: number }>;
  top_articles?: NewsArticleResponse[];
}

export interface WatchlistResponse {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  is_default: boolean;
  is_public: boolean;
  sort_order: number;
  item_count: number;
  created_at: string;
  updated_at: string;
}

export interface WatchlistWithItemsResponse extends WatchlistResponse {
  items: WatchlistItemResponse[];
}

export interface WatchlistItemResponse {
  id: string;
  watchlist_id: string;
  instrument_id: string;
  instrument: InstrumentResponse;
  sort_order: number;
  notes?: string;
  alert_enabled: boolean;
  alert_conditions?: string;
  created_at: string;
}

export interface PaperPortfolioResponse {
  id: string;
  user_id: string;
  name: string;
  initial_balance: number;
  current_balance: number;
  available_margin: number;
  used_margin: number;
  total_pnl: number;
  realized_pnl: number;
  unrealized_pnl: number;
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  max_drawdown: number;
  sharpe_ratio?: number;
  win_rate?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PaperTradeResponse {
  id: string;
  portfolio_id: string;
  instrument_id: string;
  trade_type: string;
  status: string;
  quantity: number;
  order_price: number;
  filled_price?: number;
  filled_quantity: number;
  stop_loss?: number;
  target?: number;
  trailing_stop?: number;
  ordered_at: string;
  filled_at?: string;
  closed_at?: string;
  gross_pnl?: number;
  net_pnl?: number;
  commission: number;
  taxes: number;
  source_signal_id?: string;
  notes?: string;
  instrument: InstrumentResponse;
}

export interface PaperTradeListResponse {
  trades: PaperTradeResponse[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface PaperPositionResponse {
  id: string;
  portfolio_id: string;
  instrument_id: string;
  trade_type: string;
  quantity: number;
  avg_entry_price: number;
  current_price: number;
  stop_loss?: number;
  target?: number;
  trailing_stop?: number;
  unrealized_pnl: number;
  realized_pnl: number;
  unrealized_pnl_pct: number;
  opened_at: string;
  updated_at: string;
  instrument: InstrumentResponse;
}

export interface PaperTradingStats {
  portfolio_id: string;
  period_start: string;
  period_end: string;
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  win_rate: number;
  total_pnl: number;
  total_pnl_pct: number;
  avg_win: number;
  avg_loss: number;
  profit_factor: number;
  sharpe_ratio?: number;
  max_drawdown: number;
  max_drawdown_pct: number;
  best_trade?: PaperTradeResponse;
  worst_trade?: PaperTradeResponse;
  monthly_returns: Array<{ month: string; return: number }>;
}

export interface NotificationResponse {
  id: string;
  user_id: string;
  type: string;
  priority: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  instrument_id?: string;
  instrument_symbol?: string;
  signal_id?: string;
  news_id?: string;
  channels: string[];
  delivered_channels?: string[];
  failed_channels?: string[];
  delivery_attempts: number;
  last_delivery_attempt?: string;
  is_read: boolean;
  read_at?: string;
  scheduled_for?: string;
  expires_at?: string;
  created_at: string;
}

export interface NotificationListResponse {
  notifications: NotificationResponse[];
  total: number;
  unread_count: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface NotificationStats {
  total: number;
  unread: number;
  by_type: Record<string, number>;
  by_priority: Record<string, number>;
  delivery_success_rate: number;
}

export interface NotificationPreferenceResponse {
  id: string;
  user_id: string;
  email_enabled: boolean;
  push_enabled: boolean;
  telegram_enabled: boolean;
  in_app_enabled: boolean;
  type_preferences?: Record<string, unknown>;
  quiet_hours_start?: string;
  quiet_hours_end?: string;
  quiet_hours_timezone: string;
  max_notifications_per_hour: number;
  max_notifications_per_day: number;
  market_hours_only: boolean;
  created_at: string;
  updated_at: string;
}

export interface PushSubscriptionResponse {
  id: string;
  endpoint: string;
  created_at: string;
  last_used_at?: string;
}

export interface UserResponse {
  id: string;
  email: string;
  full_name: string;
  phone_number?: string;
  role: string;
  is_active: boolean;
  is_verified: boolean;
  is_superuser: boolean;
  avatar_url?: string;
  timezone: string;
  language: string;
  theme: string;
  default_chart_interval: string;
  default_prediction_horizon: string;
  created_at: string;
  updated_at: string;
  last_login_at?: string;
  email_verified_at?: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface MessageResponse {
  message: string;
}

export interface UserCreate {
  email: string;
  full_name: string;
  phone_number?: string;
  password: string;
  confirm_password: string;
}

export interface UserUpdate {
  full_name?: string;
  phone_number?: string;
  avatar_url?: string;
  timezone?: string;
  language?: string;
  theme?: string;
  default_chart_interval?: string;
  default_prediction_horizon?: string;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
  confirm_password: string;
}

export interface UserSessionResponse {
  id: string;
  user_agent?: string;
  ip_address?: string;
  device_info?: string;
  expires_at: string;
  created_at: string;
  last_used_at: string;
  is_current: boolean;
}

export interface PushSubscriptionCreate {
  endpoint: string;
  p256dh_key: string;
  auth_key: string;
  user_agent?: string;
}

export interface WatchlistCreate {
  name: string;
  description?: string;
  is_public?: boolean;
}

export interface WatchlistUpdate {
  name?: string;
  description?: string;
  is_public?: boolean;
  sort_order?: number;
}

export interface WatchlistItemCreate {
  instrument_id: string;
  sort_order?: number;
  notes?: string;
  alert_enabled?: boolean;
  alert_conditions?: string;
}

export interface WatchlistItemUpdate {
  sort_order?: number;
  notes?: string;
  alert_enabled?: boolean;
  alert_conditions?: string;
}

export interface PaperPortfolioCreate {
  name?: string;
  initial_balance?: number;
}

export interface PaperTradeCreate {
  instrument_id: string;
  trade_type: 'BUY' | 'SELL';
  quantity: number;
  order_price: number;
  stop_loss?: number;
  target?: number;
  trailing_stop?: number;
}

export interface PaperTradeUpdate {
  stop_loss?: number;
  target?: number;
  trailing_stop?: number;
  status?: string;
}

export interface NotificationPreferenceUpdate {
  email_enabled?: boolean;
  push_enabled?: boolean;
  telegram_enabled?: boolean;
  in_app_enabled?: boolean;
  type_preferences?: Record<string, unknown>;
  quiet_hours_start?: string;
  quiet_hours_end?: string;
  quiet_hours_timezone?: string;
  max_notifications_per_hour?: number;
  max_notifications_per_day?: number;
  market_hours_only?: boolean;
}

// Export singleton instance
export const api = new ApiClient();

export interface InstrumentSearchFilters {
  exchange?: string;
  instrument_type?: string;
  sector?: string;
  is_fno?: boolean;
  is_active?: boolean;
}

export interface SignalFilters {
  symbol?: string;
  signal_type?: string;
  status?: string;
  horizon?: string;
  min_confidence?: number;
  active_only?: boolean;
  page?: number;
  page_size?: number;
}

export interface NewsFilters {
  category?: string;
  sentiment?: string;
  impact?: string;
  symbol?: string;
  source_id?: string;
  start_date?: string;
  end_date?: string;
  page?: number;
  page_size?: number;
}

export interface TradeFilters {
  status?: string;
  instrument_id?: string;
  page?: number;
  page_size?: number;
}

export interface NotificationFilters {
  unread_only?: boolean;
  type?: string;
  page?: number;
  page_size?: number;
}