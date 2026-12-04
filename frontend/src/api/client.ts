import { SalonApi } from '../types';
import { createHttpAdapter } from './httpAdapter';
import { createLocalAdapter } from './localAdapter';

const apiUrl = (import.meta.env.VITE_API_URL || '').trim();

export const api: SalonApi = apiUrl ? createHttpAdapter(apiUrl) : createLocalAdapter();
