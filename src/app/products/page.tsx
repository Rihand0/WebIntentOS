'use client';

import { useEffect, useState } from 'react';
import { CheckSquare, Columns3, Search, Square, X } from 'lucide-react';
import { useIntentStore } from '@/store/useIntentStore';
import type { Product } from '@/lib/types';

function formatMoney(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export default function ProductsPage() {
  const {
    filters,
    setPageFilter,
    selectedProductIds,
    toggleProductSelection,
    setSelectedProductIds,
    comparisonProducts,
    setComparisonProducts,
    dataVersion,
  } = useIntentStore();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const { q, category } = filters.products;

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'all') params.set('category', category);

    fetch(`/api/products?${params.toString()}`)
      .then((res) => res.json())
      .then((data: { products?: Product[] }) => {
        if (active && data.products) {
          setProducts(data.products);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, category, dataVersion]);

  async function handleManualCompare() {
    if (selectedProductIds.length < 2) return;
    const res = await fetch(`/api/products?ids=${encodeURIComponent(selectedProductIds.join(','))}`);
    const data = (await res.json()) as { products?: Product[] };
    if (data.products) {
      setComparisonProducts(data.products);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Products Catalog</h1>
          <p className="text-sm text-slate-500">
            Select two or more products manually or ask the intent bar to compare them.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedProductIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedProductIds([]);
                setComparisonProducts(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Clear ({selectedProductIds.length})
            </button>
          )}
          <button
            type="button"
            disabled={selectedProductIds.length < 2}
            onClick={() => void handleManualCompare()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Columns3 className="h-4 w-4" />
            Compare Selected ({selectedProductIds.length})
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setPageFilter('products', { q: e.target.value })}
            placeholder="Search products by name, SKU, or description..."
            className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setPageFilter('products', { category: e.target.value })}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">All Categories</option>
          <option value="Payment Gateway">Payment Gateway</option>
          <option value="POS Hardware">POS Hardware</option>
          <option value="Risk & Compliance">Risk & Compliance</option>
          <option value="Treasury & Payouts">Treasury & Payouts</option>
        </select>
      </div>

      {/* Side-by-side Comparison Matrix */}
      {comparisonProducts && comparisonProducts.length >= 2 && (
        <section className="rounded-xl border border-indigo-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-indigo-100 bg-indigo-50/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <Columns3 className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-indigo-950">
                Side-by-Side Comparison ({comparisonProducts.length} products)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setComparisonProducts(null)}
              className="rounded p-1 text-indigo-700 hover:bg-indigo-100"
              aria-label="Close comparison"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="px-4 py-2.5 text-xs font-semibold uppercase text-slate-500">
                    Attribute
                  </th>
                  {comparisonProducts.map((p) => (
                    <th key={p.id} className="px-4 py-2.5 font-semibold text-slate-900">
                      <div>{p.name}</div>
                      <div className="font-mono text-xs font-normal text-slate-500">
                        {p.id} · {p.sku}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-2 font-medium text-slate-600">Category</td>
                  {comparisonProducts.map((p) => (
                    <td key={p.id} className="px-4 py-2 text-slate-900">
                      {p.category}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-slate-600">Monthly / Unit Price</td>
                  {comparisonProducts.map((p) => (
                    <td key={p.id} className="px-4 py-2 font-semibold text-slate-900">
                      {formatMoney(p.price_cents)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-slate-600">Transaction Fee</td>
                  {comparisonProducts.map((p) => (
                    <td key={p.id} className="px-4 py-2 text-slate-900">
                      {(p.fee_rate_bps / 100).toFixed(2)}% ({p.fee_rate_bps} bps)
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-slate-600">Settlement Speed</td>
                  {comparisonProducts.map((p) => (
                    <td key={p.id} className="px-4 py-2 text-slate-900">
                      {p.settlement_hours}h
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-slate-600">Uptime SLA</td>
                  {comparisonProducts.map((p) => (
                    <td key={p.id} className="px-4 py-2 text-emerald-700 font-medium">
                      {p.uptime_sla}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-slate-600">Currencies</td>
                  {comparisonProducts.map((p) => (
                    <td key={p.id} className="px-4 py-2 text-slate-700">
                      {p.supported_currencies}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-slate-600">Fraud Protection</td>
                  {comparisonProducts.map((p) => (
                    <td key={p.id} className="px-4 py-2 text-slate-700">
                      {p.fraud_protection_tier}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Product List */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading products...
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => {
            const selected = selectedProductIds.includes(product.id);
            return (
              <div
                key={product.id}
                onClick={() => toggleProductSelection(product.id)}
                className={`cursor-pointer rounded-xl border p-4 transition ${
                  selected
                    ? 'border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-slate-500">
                      {product.id} · {product.sku}
                    </span>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                      {product.name}
                    </h3>
                  </div>
                  {selected ? (
                    <CheckSquare className="h-5 w-5 shrink-0 text-indigo-600" />
                  ) : (
                    <Square className="h-5 w-5 shrink-0 text-slate-300" />
                  )}
                </div>

                <p className="mt-2 text-xs text-slate-600">{product.description}</p>

                <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                  <div>
                    <dt className="text-slate-400">Price</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatMoney(product.price_cents)}/mo
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Fee Rate</dt>
                    <dd className="font-semibold text-slate-900">
                      {(product.fee_rate_bps / 100).toFixed(2)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Settlement</dt>
                    <dd className="font-medium text-slate-700">{product.settlement_hours}h</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Uptime SLA</dt>
                    <dd className="font-medium text-emerald-700">{product.uptime_sla}</dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
