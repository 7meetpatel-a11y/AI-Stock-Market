'use client';

import { useEffect, useState } from 'react';
import { MainLayout, PageHeader, Section, CardGrid } from '@/components/layout';
import { Card, CardHeader, CardTitle, CardDescription, CardBody } from '@/components/ui';
import { Tabs, TabPanels, TabPanel, Button, Input, Badge } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { useThemeStore } from '@/lib/theme';
import { UserResponse, NotificationPreferenceResponse } from '@/lib/api';
import { UserIcon, BellIcon, ShieldIcon, PaletteIcon, GlobeIcon, KeyIcon, DatabaseIcon, TrashIcon } from 'lucide-react';

const TIMEZONES = [
  'Asia/Kolkata', 'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
  'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Tokyo', 'Asia/Singapore', 'Asia/Dubai',
  'Australia/Sydney', 'Pacific/Auckland'
];

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ta', name: 'Tamil' },
  { code: 'te', name: 'Telugu' },
  { code: 'bn', name: 'Bengali' },
  { code: 'mr', name: 'Marathi' },
  { code: 'gu', name: 'Gujarati' },
];

const THEMES = [
  { value: 'light', label: 'Light', icon: '☀️' },
  { value: 'dark', label: 'Dark', icon: '🌙' },
  { value: 'system', label: 'System', icon: '💻' },
];

export default function SettingsPage() {
  const [user, setUser] = useState<UserResponse | null>(null);
  const [preferences, setPreferences] = useState<NotificationPreferenceResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('profile');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const { user: authUser, updateProfile, changePassword } = useAuthStore();
  const { theme, setTheme } = useThemeStore();

  const fetchData = async () => {
    try {
      const [userData, prefData] = await Promise.all([
        api.getCurrentUser(),
        api.getNotificationPreferences(),
      ]);
      setUser(userData);
      setPreferences(prefData);
    } catch (err) {
      console.error('Failed to fetch settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveProfile = async (data: Partial<UserResponse>) => {
    setSaving(true);
    setSaveSuccess(null);
    try {
      const updated = await api.updateProfile(data);
      setUser(updated);
      setSaveSuccess('Profile updated successfully');
    } catch (err) {
      console.error('Failed to update profile:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePreferences = async (data: Partial<NotificationPreferenceResponse>) => {
    setSaving(true);
    setSaveSuccess(null);
    try {
      const updated = await api.updateNotificationPreferences(data);
      setPreferences(updated);
      setSaveSuccess('Preferences saved successfully');
    } catch (err) {
      console.error('Failed to save preferences:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (currentPassword: string, newPassword: string, confirmPassword: string) => {
    setSaving(true);
    setSaveSuccess(null);
    try {
      await api.changePassword({ current_password: currentPassword, new_password: newPassword, confirm_password: confirmPassword });
      setSaveSuccess('Password changed successfully');
    } catch (err) {
      console.error('Failed to change password:', err);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const currentUser = user || authUser;

  if (isLoading) {
    return (
      <MainLayout>
        <PageHeader title="Settings" description="Manage your account and preferences" />
        <div className="space-y-6">
          <div className="card p-6 animate-pulse space-y-4">
            <div className="h-4 w-1/4 bg-surface-tertiary rounded" />
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 bg-surface-tertiary rounded" />
            ))}
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <PageHeader title="Settings" description="Manage your account, preferences, and security" />

      <Tabs
        tabs={[
          { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" /> },
          { id: 'notifications', label: 'Notifications', icon: <BellIcon className="w-4 h-4" /> },
          { id: 'appearance', label: 'Appearance', icon: <PaletteIcon className="w-4 h-4" /> },
          { id: 'security', label: 'Security', icon: <ShieldIcon className="w-4 h-4" /> },
          { id: 'trading', label: 'Trading', icon: <DatabaseIcon className="w-4 h-4" /> },
          { id: 'danger', label: 'Danger Zone', icon: <TrashIcon className="w-4 h-4" /> },
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
        variant="pills"
      />
      <TabPanels className="mt-4">
        {/* Profile Tab */}
        <TabPanel id="profile" active={activeTab === 'profile'}>
          <CardGrid columns={2} className="mb-6">
            <Section title="Personal Information">
              <Card>
                <CardBody>
                  <form onSubmit={(e) => { e.preventDefault(); handleSaveProfile({ full_name: (e.target as HTMLFormElement).full_name.value, phone_number: (e.target as HTMLFormElement).phone_number.value }); }}>
                    <div className="space-y-4">
                      <Input label="Full Name" name="full_name" value={currentUser?.full_name} onChange={() => {}} />
                      <Input label="Email" type="email" name="email" value={currentUser?.email} disabled />
                      <Input label="Phone Number" type="tel" name="phone_number" value={currentUser?.phone_number || ''} onChange={() => {}} placeholder="+91 98765 43210" />
                      <div className="flex items-center gap-2">
                        <input type="checkbox" name="email_verified" checked={currentUser?.is_verified} disabled className="w-4 h-4 rounded border-border-primary text-blue-600 focus:ring-blue-500" />
                        <span className="text-sm text-text-secondary">Email verified</span>
                      </div>
                      <Button type="submit" className="w-full" isLoading={saving}>Save Changes</Button>
                    </div>
                  </form>
                  {saveSuccess && activeTab === 'profile' && (
                    <div className="mt-4 p-3 rounded-lg bg-bullish-50 dark:bg-bullish-900/20 border border-bullish-200 dark:border-bullish-800 text-sm text-bullish-700 dark:text-bullish-300">
                      {saveSuccess}
                    </div>
                  )}
                </CardBody>
              </Card>
            </Section>

            <Section title="Account Info">
              <Card>
                <CardBody>
                  <div className="space-y-3">
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">User ID</span>
                      <span className="font-mono text-text-primary">{currentUser?.id}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Role</span>
                      <Badge variant="info">{currentUser?.role}</Badge>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Member Since</span>
                      <span className="text-text-primary">{currentUser?.created_at ? new Date(currentUser.created_at).toLocaleDateString() : '-'}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Last Login</span>
                      <span className="text-text-primary">{currentUser?.last_login_at ? new Date(currentUser.last_login_at).toLocaleString() : 'Never'}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-surface-secondary">
                      <span className="text-text-secondary">Email Verified</span>
                      <span className="text-text-primary">{currentUser?.email_verified_at ? new Date(currentUser.email_verified_at).toLocaleString() : 'Not verified'}</span>
                    </div>
                  </div>
                </CardBody>
              </Card>
            </Section>
          </CardGrid>

          <Section title="Trading Preferences">
            <Card>
              <CardBody>
                <form onSubmit={(e) => { e.preventDefault(); handleSaveProfile({ timezone: (e.target as HTMLFormElement).timezone.value, language: (e.target as HTMLFormElement).language.value, theme: (e.target as HTMLFormElement).theme.value, default_chart_interval: (e.target as HTMLFormElement).default_chart_interval.value, default_prediction_horizon: (e.target as HTMLFormElement).default_prediction_horizon.value }); }}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <select name="timezone" className="input" defaultValue={currentUser?.timezone}>
                      {TIMEZONES.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                    </select>
                    <select name="language" className="input" defaultValue={currentUser?.language}>
                      {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
                    </select>
                    <select name="theme" className="input" defaultValue={currentUser?.theme} onChange={(e) => { setTheme(e.target.value as 'light' | 'dark' | 'system'); }}>
                      {THEMES.map(t => <option key={t.value} value={t.value}>{t.icon} {t.label}</option>)}
                    </select>
                    <select name="default_chart_interval" className="input" defaultValue={currentUser?.default_chart_interval}>
                      <option value="1m">1 Minute</option>
                      <option value="5m">5 Minutes</option>
                      <option value="15m">15 Minutes</option>
                      <option value="1h">1 Hour</option>
                      <option value="1d">1 Day</option>
                      <option value="1w">1 Week</option>
                    </select>
                    <select name="default_prediction_horizon" className="input" defaultValue={currentUser?.default_prediction_horizon}>
                      <option value="intraday">Intraday</option>
                      <option value="swing_1d">Swing 1 Day</option>
                      <option value="swing_1w">Swing 1 Week</option>
                      <option value="position_1m">Position 1 Month</option>
                    </select>
                  </div>
                  <div className="mt-4">
                    <Button type="submit" isLoading={saving}>Save Preferences</Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          </Section>
        </TabPanel>

        {/* Notifications Tab */}
        <TabPanel id="notifications" active={activeTab === 'notifications'}>
          <CardGrid columns={2} className="mb-6">
            <Section title="Notification Channels">
              <Card>
                <CardBody>
                  <form onSubmit={(e) => { e.preventDefault(); handleSavePreferences({ email_enabled: (e.target as HTMLFormElement).email_enabled.checked, push_enabled: (e.target as HTMLFormElement).push_enabled.checked, telegram_enabled: (e.target as HTMLFormElement).telegram_enabled.checked, in_app_enabled: (e.target as HTMLFormElement).in_app_enabled.checked }); }}>
                    <div className="space-y-3">
                      <label className="flex items-center gap-3 p-3 rounded-lg bg-surface-secondary hover:bg-surface-tertiary transition-colors cursor-pointer">
                        <input type="checkbox" name="email_enabled" defaultChecked={preferences?.email_enabled} className="w-5 h-5 rounded border-border-primary text-blue-600 focus:ring-blue-500" />
                        <div className="flex-1">
                          <div className="font-medium text-text-primary">Email Notifications</div>
                          <div className="text-sm text-text-muted">Receive notifications via email</div>
                        </div>
                      </label>
                      <label className="flex items-center gap-3 p-3 rounded-lg bg-surface-secondary hover:bg-surface-tertiary transition-colors cursor-pointer">
                        <input type="checkbox" name="push_enabled" defaultChecked={preferences?.push_enabled} className="w-5 h-5 rounded border-border-primary text-blue-600 focus:ring-blue-500" />
                        <div className="flex-1">
                          <div className="font-medium text-text-primary">Push Notifications</div>
                          <div className="text-sm text-text-muted">Browser push notifications</div>
                        </div>
                      </label>
                      <label className="flex items-center gap-3 p-3 rounded-lg bg-surface-secondary hover:bg-surface-tertiary transition-colors cursor-pointer">
                        <input type="checkbox" name="telegram_enabled" defaultChecked={preferences?.telegram_enabled} className="w-5 h-5 rounded border-border-primary text-blue-600 focus:ring-blue-500" />
                        <div className="flex-1">
                          <div className="font-medium text-text-primary">Telegram</div>
                          <div className="text-sm text-text-muted">Receive notifications via Telegram bot</div>
                        </div>
                      </label>
                      <label className="flex items-center gap-3 p-3 rounded-lg bg-surface-secondary hover:bg-surface-tertiary transition-colors cursor-pointer">
                        <input type="checkbox" name="in_app_enabled" defaultChecked={preferences?.in_app_enabled} className="w-5 h-5 rounded border-border-primary text-blue-600 focus:ring-blue-500" />
                        <div className="flex-1">
                          <div className="font-medium text-text-primary">In-App Notifications</div>
                          <div className="text-sm text-text-muted">Show notifications in the app</div>
                        </div>
                      </label>
                    </div>
                    <Button type="submit" className="mt-4" isLoading={saving}>Save Channels</Button>
                  </form>
                </CardBody>
              </Card>
            </Section>

            <Section title="Timing & Frequency">
              <Card>
                <CardBody>
                  <form onSubmit={(e) => { e.preventDefault(); handleSavePreferences({ quiet_hours_start: (e.target as HTMLFormElement).quiet_hours_start.value, quiet_hours_end: (e.target as HTMLFormElement).quiet_hours_end.value, quiet_hours_timezone: (e.target as HTMLFormElement).quiet_hours_timezone.value, max_notifications_per_hour: parseInt((e.target as HTMLFormElement).max_notifications_per_hour.value), max_notifications_per_day: parseInt((e.target as HTMLFormElement).max_notifications_per_day.value), market_hours_only: (e.target as HTMLFormElement).market_hours_only.checked }); }}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input label="Quiet Hours Start" type="time" name="quiet_hours_start" defaultValue={preferences?.quiet_hours_start} />
                      <Input label="Quiet Hours End" type="time" name="quiet_hours_end" defaultValue={preferences?.quiet_hours_end} />
                      <select name="quiet_hours_timezone" className="input" defaultValue={preferences?.quiet_hours_timezone}>
                        {TIMEZONES.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                      </select>
                      <Input label="Max Notifications/Hour" type="number" name="max_notifications_per_hour" min="1" max="100" defaultValue={preferences?.max_notifications_per_hour} />
                      <Input label="Max Notifications/Day" type="number" name="max_notifications_per_day" min="1" max="500" defaultValue={preferences?.max_notifications_per_day} />
                    </div>
                    <label className="flex items-center gap-3 p-3 rounded-lg bg-surface-secondary mt-4 cursor-pointer">
                      <input type="checkbox" name="market_hours_only" defaultChecked={preferences?.market_hours_only} className="w-5 h-5 rounded border-border-primary text-blue-600 focus:ring-blue-500" />
                      <div>
                        <div className="font-medium text-text-primary">Market Hours Only</div>
                        <div className="text-sm text-text-muted">Only send notifications during market hours (9:15 AM - 3:30 PM IST)</div>
                      </div>
                    </label>
                    <Button type="submit" className="mt-4" isLoading={saving}>Save Timing</Button>
                  </form>
                </CardBody>
              </Card>
            </Section>
          </CardGrid>

          <Section title="Notification Types">
            <Card>
              <CardBody>
                <p className="text-sm text-text-muted mb-4">Configure which types of notifications you want to receive</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    { key: 'price_alert', label: 'Price Alerts', desc: 'When a stock hits your target price' },
                    { key: 'signal', label: 'Trading Signals', desc: 'New buy/sell signals generated' },
                    { key: 'prediction', label: 'AI Predictions', desc: 'New predictions for watched stocks' },
                    { key: 'news', label: 'Breaking News', desc: 'Important news for your watchlist' },
                    { key: 'earnings', label: 'Earnings', desc: 'Earnings announcements for holdings' },
                    { key: 'portfolio', label: 'Portfolio Updates', desc: 'Daily P&L and position changes' },
                  ].map(type => (
                    <label key={type.key} className="flex items-center gap-3 p-3 rounded-lg bg-surface-secondary hover:bg-surface-tertiary transition-colors cursor-pointer">
                      <input type="checkbox" defaultChecked={true} className="w-5 h-5 rounded border-border-primary text-blue-600 focus:ring-blue-500" />
                      <div>
                        <div className="font-medium text-text-primary">{type.label}</div>
                        <div className="text-sm text-text-muted">{type.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </CardBody>
            </Card>
          </Section>
        </TabPanel>

        {/* Appearance Tab */}
        <TabPanel id="appearance" active={activeTab === 'appearance'}>
          <Section title="Theme">
            <Card>
              <CardBody>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {THEMES.map(t => (
                    <label key={t.value} className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${theme === t.value ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-border-primary hover:border-blue-200 dark:hover:border-blue-800'}`}>
                      <input type="radio" name="theme" value={t.value} checked={theme === t.value} onChange={(e) => setTheme(e.target.value as 'light' | 'dark' | 'system')} className="sr-only" />
                      <div className="text-center">
                        <div className="text-4xl mb-2">{t.icon}</div>
                        <div className="font-medium text-text-primary">{t.label}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </CardBody>
            </Card>
          </Section>

          <Section title="Chart Settings">
            <Card>
              <CardBody>
                <form onSubmit={(e) => { e.preventDefault(); handleSaveProfile({ default_chart_interval: (e.target as HTMLFormElement).default_chart_interval.value, default_prediction_horizon: (e.target as HTMLFormElement).default_prediction_horizon.value }); }}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <select name="default_chart_interval" className="input" defaultValue={currentUser?.default_chart_interval}>
                      <option value="1m">1 Minute</option>
                      <option value="5m">5 Minutes</option>
                      <option value="15m">15 Minutes</option>
                      <option value="30m">30 Minutes</option>
                      <option value="1h">1 Hour</option>
                      <option value="4h">4 Hours</option>
                      <option value="1d">1 Day</option>
                      <option value="1w">1 Week</option>
                      <option value="1M">1 Month</option>
                    </select>
                    <select name="default_prediction_horizon" className="input" defaultValue={currentUser?.default_prediction_horizon}>
                      <option value="intraday">Intraday</option>
                      <option value="swing_1d">Swing 1 Day</option>
                      <option value="swing_1w">Swing 1 Week</option>
                      <option value="position_1m">Position 1 Month</option>
                    </select>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Button type="submit" isLoading={saving}>Save Chart Settings</Button>
                    <Button type="button" variant="outline" onClick={() => handleSaveProfile({ default_chart_interval: '15m', default_prediction_horizon: 'intraday' })}>Reset to Defaults</Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          </Section>
        </TabPanel>

        {/* Security Tab */}
        <TabPanel id="security" active={activeTab === 'security'}>
          <Section title="Change Password">
            <Card>
              <CardBody>
                <form onSubmit={(e) => { e.preventDefault(); const form = e.target as HTMLFormElement; handleChangePassword(form.current_password.value, form.new_password.value, form.confirm_password.value); form.reset(); }}>
                  <div className="space-y-4 max-w-md">
                    <Input label="Current Password" name="current_password" type="password" required />
                    <Input label="New Password" name="new_password" type="password" required hint="At least 8 characters" />
                    <Input label="Confirm New Password" name="confirm_password" type="password" required />
                    <Button type="submit" isLoading={saving}>Change Password</Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          </Section>

          <Section title="Active Sessions">
            <Card>
              <CardBody>
                <p className="text-sm text-text-muted mb-4">Manage your active login sessions</p>
                <div className="space-y-3">
                  {[
                    { device: 'Chrome on Windows', ip: '192.168.1.100', lastActive: 'Just now', current: true },
                    { device: 'Safari on iPhone', ip: '192.168.1.100', lastActive: '2 hours ago', current: false },
                    { device: 'Firefox on Mac', ip: '192.168.1.100', lastActive: '1 day ago', current: false },
                  ].map((session, i) => (
                    <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-surface-secondary">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                          <UserIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div>
                          <div className="font-medium text-text-primary">{session.device}</div>
                          <div className="text-sm text-text-muted">{session.ip} • {session.lastActive} {session.current && <Badge variant="info" size="sm" className="ml-2">Current</Badge>}</div>
                        </div>
                      </div>
                      {!session.current && (
                        <Button variant="ghost" size="sm" onClick={() => {}}>Revoke</Button>
                      )}
                    </div>
                  ))}
                  <div className="pt-4 border-t border-border-primary">
                    <Button variant="outline" onClick={() => api.revokeAllSessions()}>Revoke All Other Sessions</Button>
                  </div>
                </div>
              </CardBody>
            </Card>
          </Section>

          <Section title="Two-Factor Authentication">
            <Card>
              <CardBody>
                <div className="flex items-center justify-between p-3 rounded-lg bg-surface-secondary">
                  <div>
                    <div className="font-medium text-text-primary">Two-Factor Authentication</div>
                    <div className="text-sm text-text-muted">Add an extra layer of security to your account</div>
                  </div>
                  <Button variant="primary">Enable 2FA</Button>
                </div>
              </CardBody>
            </Card>
          </Section>
        </TabPanel>

        {/* Trading Tab */}
        <TabPanel id="trading" active={activeTab === 'trading'}>
          <Section title="Default Trading Settings">
            <Card>
              <CardBody>
                <form onSubmit={(e) => { e.preventDefault(); handleSaveProfile({ default_chart_interval: (e.target as HTMLFormElement).default_chart_interval.value, default_prediction_horizon: (e.target as HTMLFormElement).default_prediction_horizon.value }); }}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <select name="default_chart_interval" className="input" defaultValue={currentUser?.default_chart_interval}>
                      <option value="1m">1 Minute</option>
                      <option value="5m">5 Minutes</option>
                      <option value="15m">15 Minutes</option>
                      <option value="30m">30 Minutes</option>
                      <option value="1h">1 Hour</option>
                      <option value="1d">1 Day</option>
                    </select>
                    <select name="default_prediction_horizon" className="input" defaultValue={currentUser?.default_prediction_horizon}>
                      <option value="intraday">Intraday</option>
                      <option value="swing_1d">Swing 1 Day</option>
                      <option value="swing_1w">Swing 1 Week</option>
                      <option value="position_1m">Position 1 Month</option>
                    </select>
                  </div>
                  <Button type="submit" className="mt-4" isLoading={saving}>Save Trading Settings</Button>
                </form>
              </CardBody>
            </Card>
          </Section>

          <Section title="Risk Management Defaults">
            <Card>
              <CardBody>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input label="Default Stop Loss %" type="number" step="0.1" min="0" max="50" placeholder="2.0" />
                  <Input label="Default Target %" type="number" step="0.1" min="0" max="100" placeholder="4.0" />
                  <Input label="Max Position Size %" type="number" step="1" min="1" max="100" placeholder="10" />
                </div>
                <p className="text-sm text-text-muted mt-4">These defaults will be pre-filled when placing new trades</p>
              </CardBody>
            </Card>
          </Section>
        </TabPanel>

        {/* Danger Zone Tab */}
        <TabPanel id="danger" active={activeTab === 'danger'}>
          <Section title="Danger Zone" className="mb-6">
            <Card className="border-bearish-200 dark:border-bearish-800">
              <CardHeader>
                <CardTitle className="text-bearish-600 dark:text-bearish-400 flex items-center gap-2">
                  <TrashIcon className="w-5 h-5" />
                  Dangerous Actions
                </CardTitle>
                <CardDescription>These actions are irreversible. Please proceed with caution.</CardDescription>
              </CardHeader>
              <CardBody>
                <div className="space-y-6">
                  <div className="p-4 rounded-lg border border-bearish-200 dark:border-bearish-800">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-bearish-600 dark:text-bearish-400">Delete All Paper Trading Data</div>
                        <div className="text-sm text-text-muted">Permanently delete all portfolios, trades, and positions. This cannot be undone.</div>
                      </div>
                      <Button variant="danger" onClick={() => { if (confirm('Are you absolutely sure? This will delete ALL your paper trading data!')) { api.delete(`/paper-trading/portfolios/all`); } }}>
                        Delete All Data
                      </Button>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg border border-bearish-200 dark:border-bearish-800">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-bearish-600 dark:text-bearish-400">Delete Account</div>
                        <div className="text-sm text-text-muted">Permanently delete your account and all associated data. This action is irreversible.</div>
                      </div>
                      <Button variant="danger" onClick={() => { if (confirm('Are you absolutely sure? This will PERMANENTLY DELETE your account!')) { api.delete('/auth/account'); } }}>
                        Delete Account
                      </Button>
                    </div>
                  </div>
                </div>
              </CardBody>
            </Card>
          </Section>

          <Section title="Data Export">
            <Card>
              <CardBody>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg border border-border-primary">
                    <div className="font-medium text-text-primary">Export Your Data</div>
                    <div className="text-sm text-text-muted mt-1">Download a copy of all your data in JSON format</div>
                    <Button variant="outline" className="mt-3" onClick={() => { /* Export logic */ }}>Export Data</Button>
                  </div>
                  <div className="p-4 rounded-lg border border-border-primary">
                    <div className="font-medium text-text-primary">Request Data Deletion</div>
                    <div className="text-sm text-text-muted mt-1">Request permanent deletion of your personal data</div>
                    <Button variant="outline" className="mt-3" onClick={() => { /* Deletion request */ }}>Request Deletion</Button>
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