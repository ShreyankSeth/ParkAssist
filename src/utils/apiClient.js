/**
 * @file apiClient.js
 * @description REST API consumption utility built on Axios with automatic
 * exponential-backoff retry mechanism, timeout configuration, and error normalization.
 */

import axios from 'axios';
import { ENV } from './env';

const DEFAULT_TIMEOUT = parseInt(ENV.VITE_API_TIMEOUT_MS, 10) || 5000;

export const httpClient = axios.create({
  timeout: DEFAULT_TIMEOUT
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Performs an HTTP GET request using Axios with automatic retries on network/5xx errors.
 * @param {string} url - Endpoint URL
 * @param {object} config - Axios request config
 * @param {object} retryOptions - { retries, backoffMs, onRetry }
 */
export async function fetchWithRetry(url, config = {}, retryOptions = {}) {
  const { retries = 2, backoffMs = 400, onRetry } = retryOptions;
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await httpClient.get(url, config);
      return response.data;
    } catch (error) {
      lastError = error;
      const status = error?.response?.status;
      const isRetryable = !status || status >= 500 || status === 429;

      if (attempt < retries && isRetryable) {
        const delay = backoffMs * Math.pow(2, attempt);
        if (typeof onRetry === 'function') {
          onRetry(attempt + 1, delay, error);
        }
        await sleep(delay);
        continue;
      }
      break;
    }
  }

  throw lastError;
}
