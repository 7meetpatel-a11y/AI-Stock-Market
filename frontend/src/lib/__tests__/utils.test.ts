import {
  formatPrice,
  formatPercentage,
  formatVolume,
  formatTimestamp,
  formatRelativeTime,
  isMarketOpen,
  getMarketStatus,
  truncateAddress,
  classNames,
} from '../utils';

describe('Utility Functions', () => {
  describe('formatPrice', () => {
    it('formats price with Indian Rupee symbol', () => {
      expect(formatPrice(100)).toBe('₹100.00');
      expect(formatPrice(1234.56)).toBe('₹1,234.56');
      expect(formatPrice(0)).toBe('₹0.00');
    });

    it('handles large numbers with commas', () => {
      expect(formatPrice(1000000)).toBe('₹10,00,000.00');
      expect(formatPrice(10000000)).toBe('₹1,00,00,000.00');
    });

    it('handles negative prices', () => {
      expect(formatPrice(-100)).toBe('-₹100.00');
    });

    it('handles decimal precision', () => {
      expect(formatPrice(100.1)).toBe('₹100.10');
      expect(formatPrice(100.123)).toBe('₹100.12');
      expect(formatPrice(100.126)).toBe('₹100.13');
    });
  });

  describe('formatPercentage', () => {
    it('formats positive percentages with + sign', () => {
      expect(formatPercentage(5.5)).toBe('+5.50%');
      expect(formatPercentage(0.1)).toBe('+0.10%');
      expect(formatPercentage(100)).toBe('+100.00%');
    });

    it('formats negative percentages', () => {
      expect(formatPercentage(-5.5)).toBe('-5.50%');
      expect(formatPercentage(-0.1)).toBe('-0.10%');
      expect(formatPercentage(-100)).toBe('-100.00%');
    });

    it('formats zero', () => {
      expect(formatPercentage(0)).toBe('0.00%');
    });
  });

  describe('formatVolume', () => {
    it('formats volume in thousands', () => {
      expect(formatVolume(1500)).toBe('1.5K');
      expect(formatVolume(9999)).toBe('10.0K');
    });

    it('formats volume in lakhs', () => {
      expect(formatVolume(150000)).toBe('1.5L');
      expect(formatVolume(999999)).toBe('10.0L');
    });

    it('formats volume in crores', () => {
      expect(formatVolume(15000000)).toBe('1.5Cr');
      expect(formatVolume(99999999)).toBe('100.0Cr');
    });

    it('formats small volumes', () => {
      expect(formatVolume(500)).toBe('500');
      expect(formatVolume(0)).toBe('0');
    });
  });

  describe('formatTimestamp', () => {
    it('formats timestamp correctly', () => {
      const date = new Date('2024-01-15T10:30:00Z');
      const result = formatTimestamp(date);
      expect(result).toMatch(/Jan 15, 2024/);
      expect(result).toMatch(/10:30/);
    });

    it('handles string timestamps', () => {
      const result = formatTimestamp('2024-01-15T10:30:00Z');
      expect(result).toMatch(/Jan 15, 2024/);
    });
  });

  describe('formatRelativeTime', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2024-01-15T12:00:00Z'));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('shows "just now" for recent timestamps', () => {
      const recent = new Date('2024-01-15T11:59:30Z');
      expect(formatRelativeTime(recent)).toBe('just now');
    });

    it('shows minutes ago', () => {
      const minutesAgo = new Date('2024-01-15T11:50:00Z');
      expect(formatRelativeTime(minutesAgo)).toBe('10m ago');
    });

    it('shows hours ago', () => {
      const hoursAgo = new Date('2024-01-15T08:00:00Z');
      expect(formatRelativeTime(hoursAgo)).toBe('4h ago');
    });

    it('shows days ago', () => {
      const daysAgo = new Date('2024-01-10T12:00:00Z');
      expect(formatRelativeTime(daysAgo)).toBe('5d ago');
    });
  });

  describe('isMarketOpen', () => {
    it('returns true during market hours on weekdays', () => {
      // Monday 10:00 AM IST
      const monday = new Date('2024-01-15T04:30:00Z'); // 10:00 AM IST
      expect(isMarketOpen(monday)).toBe(true);
    });

    it('returns false before market opens', () => {
      // Monday 8:00 AM IST
      const monday = new Date('2024-01-15T02:30:00Z');
      expect(isMarketOpen(monday)).toBe(false);
    });

    it('returns false after market closes', () => {
      // Monday 4:00 PM IST
      const monday = new Date('2024-01-15T10:30:00Z');
      expect(isMarketOpen(monday)).toBe(false);
    });

    it('returns false on weekends', () => {
      // Saturday
      const saturday = new Date('2024-01-13T04:30:00Z');
      expect(isMarketOpen(saturday)).toBe(false);

      // Sunday
      const sunday = new Date('2024-01-14T04:30:00Z');
      expect(isMarketOpen(sunday)).toBe(false);
    });
  });

  describe('getMarketStatus', () => {
    it('returns open status during market hours', () => {
      const monday = new Date('2024-01-15T04:30:00Z');
      expect(getMarketStatus(monday)).toBe('open');
    });

    it('returns closed status outside market hours', () => {
      const monday = new Date('2024-01-15T02:30:00Z');
      expect(getMarketStatus(monday)).toBe('closed');
    });

    it('returns closed status on weekends', () => {
      const saturday = new Date('2024-01-13T04:30:00Z');
      expect(getMarketStatus(saturday)).toBe('closed');
    });
  });

  describe('truncateAddress', () => {
    it('truncates long strings', () => {
      expect(truncateAddress('0x1234567890abcdef1234567890abcdef12345678')).toBe('0x1234...5678');
      expect(truncateAddress('verylongaddress', 5, 3)).toBe('veryl...ess');
    });

    it('returns original string if shorter than limit', () => {
      expect(truncateAddress('short')).toBe('short');
    });
  });

  describe('classNames', () => {
    it('joins class names', () => {
      expect(classNames('a', 'b', 'c')).toBe('a b c');
    });

    it('handles conditional classes', () => {
      expect(classNames('base', true && 'conditional', false && 'hidden')).toBe('base conditional');
    });

    it('handles empty and falsy values', () => {
      expect(classNames('a', '', null, undefined, false, 'b')).toBe('a b');
    });
  });
});