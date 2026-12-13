import { renderHook, act } from '@testing-library/react';
import { useDebounce } from '../hooks/useDebounce';

describe('useDebounce', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('returns initial value immediately and updates only after delay', () => {
    const { result, rerender } = renderHook(
      ({ value, delay }) => useDebounce(value, delay),
      { initialProps: { value: 'Elante', delay: 300 } }
    );

    expect(result.current).toBe('Elante');

    rerender({ value: 'CP67', delay: 300 });
    expect(result.current).toBe('Elante');

    act(() => {
      jest.advanceTimersByTime(299);
    });
    expect(result.current).toBe('Elante');

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current).toBe('CP67');
  });
});
