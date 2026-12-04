import { useStore } from '../app/store';
import type { QuotaInfo } from '../contract';
export function useQuota(): QuotaInfo { return useStore().quota; }
