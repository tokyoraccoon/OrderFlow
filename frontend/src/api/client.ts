import axios from 'axios';
import { useToastStore } from '@/components/common/Toast';

const client = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

client.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('orderflow_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

client.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.message || error.message || 'An unexpected error occurred';
    const status = error.response?.status;

    if (status !== 401) {
      useToastStore.getState().addToast({
        type: 'error',
        title: 'Request Failed',
        message,
      });
    }

    return Promise.reject(error);
  },
);

export default client;
