import { getServerSession, unauthenticated } from '@/lib/auth/session';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import type { Product } from '@/lib/types';

export async function GET(request: NextRequest) {
  if (!(await getServerSession())) return unauthenticated();
  const db = getDb();
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim().toLowerCase() || '';
  const category = searchParams.get('category')?.trim() || '';
  const idsParam = searchParams.get('ids')?.trim() || '';

  const conditions: string[] = [];
  const params: Record<string, string> = {};

  if (query) {
    conditions.push('(LOWER(name) LIKE @q OR LOWER(sku) LIKE @q OR LOWER(description) LIKE @q)');
    params.q = `%${query}%`;
  }
  if (category && category !== 'all') {
    conditions.push('category = @category');
    params.category = category;
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  let products = await db.all(`SELECT * FROM products ${where} ORDER BY id ASC`, params) as Product[];

  if (idsParam) {
    const idSet = new Set(idsParam.split(',').map((s) => s.trim().toUpperCase()));
    products = products.filter((p) => idSet.has(p.id.toUpperCase()));
  }

  return NextResponse.json({ products });
}
