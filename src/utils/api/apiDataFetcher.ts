import axios from "axios";

// The combined forecast is ~80 KB uncompressed; over a throttled 3G link
// (400 kbps, 400 ms RTT) it routinely needs 15-20 s including retries. A 10 s
// cutoff aborted requests that would have succeeded.
const apiClient = axios.create({
  timeout: 25_000,
});

apiClient.interceptors.response.use(
  (res) => res,
  (error) => {
    if (axios.isAxiosError(error)) {
      if (error.code === "ECONNABORTED") {
        return Promise.reject(new Error("Request timed out. Please check your connection and retry."));
      }
      const status = error.response?.status;
      if (status === 429) {
        return Promise.reject(new Error("Too many requests. Please wait a moment and retry."));
      }
      if (status && status >= 500) {
        return Promise.reject(new Error("Server error. Please retry in a few seconds."));
      }
      const msg = (error.response?.data as { reason?: string })?.reason || error.message;
      return Promise.reject(new Error(msg || "Network error"));
    }
    return Promise.reject(error);
  },
);

export const fetcher = async (url: string) => {
  const response = await apiClient.get(url);
  return response.data;
};
