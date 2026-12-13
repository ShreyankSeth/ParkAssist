import { fetchWithRetry, httpClient } from '../utils/apiClient';

describe('apiClient fetchWithRetry', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('retries failed 500 responses and succeeds on subsequent attempt', async () => {
    const getSpy = jest
      .spyOn(httpClient, 'get')
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce({ data: { display_name: 'Elante Mall, Chandigarh' } });

    const onRetry = jest.fn();
    const data = await fetchWithRetry('https://example.com/geo', {}, {
      retries: 2,
      backoffMs: 10,
      onRetry
    });

    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(data).toEqual({ display_name: 'Elante Mall, Chandigarh' });
  });

  test('does not retry on 404 client error', async () => {
    const err404 = { response: { status: 404 } };
    const getSpy = jest.spyOn(httpClient, 'get').mockRejectedValue(err404);

    await expect(
      fetchWithRetry('https://example.com/missing', {}, { retries: 2, backoffMs: 10 })
    ).rejects.toEqual(err404);

    expect(getSpy).toHaveBeenCalledTimes(1);
  });
});
