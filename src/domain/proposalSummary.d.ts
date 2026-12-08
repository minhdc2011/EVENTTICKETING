import type {YeuToGia} from './priceInsight';

export function tomTatDeXuat(input: {
  giaHienHanh: number | null;
  giaDeXuat: number | null;
  yeuTo?: readonly YeuToGia[];
  r?: number | null;
  tocDoThucTe?: number | null;
  tRem?: number | null;
}): null | {huong: 'TANG' | 'GIAM'; tieuDe: string; lyDo: string[]};
