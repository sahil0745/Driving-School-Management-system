import axios from 'axios';

export class ApiError extends Error {
  constructor({ message, code, details, status }) {
    super(message);
    Object.assign(this, { code, details, status });
  }
}

// The access token lives in memory only. The session cookie is httpOnly, so scripts cannot read it.
let accessToken = null;
let refreshing = null;
let onSessionEnd = () => {};
export const setToken = (t) => { accessToken = t; };
export const setSessionEndHandler = (fn) => { onSessionEnd = fn; };

export const api = axios.create({ baseURL: '/api', timeout: 60_000 });

/** Several requests may expire together; they share one refresh. */
export function refreshSession() {
  refreshing ??= axios.post('/api/auth/refresh').then(({ data }) => { accessToken = data.data.accessToken; return data.data.user; }).finally(() => { refreshing = null; });
  return refreshing;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (res) => (res.config.responseType === 'blob' ? res.data : { data: res.data.data, meta: res.data.meta }),
  async (error) => {
    const { response, config } = error;
    if (response?.status === 401 && config && !config.retried && accessToken) {
      try { await refreshSession(); } catch (e) {
        if (e.response?.status === 401) { accessToken = null; onSessionEnd(); }
        throw toApiError(e);
      }
      return api({ ...config, retried: true });
    }
    throw toApiError(error);
  },
);

function toApiError({ response, code }) {
  const body = response?.data?.error;
  if (body) return new ApiError({ ...body, status: response.status });
  if (response) return new ApiError({ message: 'The server had a problem. Try again in a moment.', code: 'SERVER', status: response.status });
  return new ApiError({ message: code === 'ECONNABORTED' ? 'That took too long. Check your connection and try again.' : 'Cannot reach DriveFlow. Check your connection and try again.', code: 'NETWORK' });
}
