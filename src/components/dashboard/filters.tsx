import Link from "next/link";
import { href } from "@/lib/dashboard/query";
import { label } from "@/lib/dashboard/format";
import type { ReactNode } from "react";

export function SearchForm({ path, q, children }: {
  path: string; q: string; children?: ReactNode;
}) {
  return (
    <form action={path} method="get" className="wi-filters">
      <label>Search
        <input name="q" defaultValue={q} maxLength={80}
          placeholder="ID, name or keyword" />
      </label>
      {children}
      <button className="wi-button" type="submit">Apply</button>
      <Link href={path} className="wi-link">Reset</Link>
    </form>
  );
}

export function SelectFilter({ name, title, options, value }: {
  name: string; title: string;
  options: readonly string[]; value: string;
}) {
  return (
    <label>{title}
      <select name={name} defaultValue={value}>
        {options.map((v) => (
          <option key={v} value={v}>{label(v)}</option>
        ))}
      </select>
    </label>
  );
}

export function Pagination({ path, filters, page, pageCount, total }: {
  path: string; filters: Record<string, string>;
  page: number; pageCount: number; total: number;
}) {
  return (
    <div className="wi-pagination">
      <span>{total} records — Page {page} of {pageCount}</span>
      <div className="wi-actions">
        {page > 1 && <Link className="wi-link"
          href={href(path, { ...filters, page: page - 1 })}>Previous</Link>}
        {page < pageCount && <Link className="wi-link"
          href={href(path, { ...filters, page: page + 1 })}>Next</Link>}
      </div>
    </div>
  );
}