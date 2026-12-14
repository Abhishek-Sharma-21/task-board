interface PaginationProps {
  page: number;
  totalPages: number;
  total?: number;
  pageSize?: number;
  disabled?: boolean;
  compact?: boolean;
  showWhenSinglePage?: boolean;
  onPageChange: (page: number) => void;
}

function getPageItems(page: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const sorted = Array.from(pages)
    .filter((p) => p >= 1 && p <= totalPages)
    .sort((a, b) => a - b);

  const items: Array<number | 'ellipsis'> = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      items.push('ellipsis');
    }
    items.push(sorted[i]);
  }
  return items;
}

/** Slices a list for client-side page-wise pagination and clamps the active page. */
export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): { items: T[]; page: number; totalPages: number; total: number } {
  const safeSize = Math.max(1, pageSize);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.max(1, Math.min(page, totalPages));
  return {
    items: items.slice((safePage - 1) * safeSize, safePage * safeSize),
    page: safePage,
    totalPages,
    total,
  };
}

/** Page-wise numbered pagination bar (Page 1, Page 2, ...) with Previous/Next controls. */
export function Pagination({
  page,
  totalPages,
  total,
  pageSize = 10,
  disabled = false,
  compact = false,
  showWhenSinglePage = false,
  onPageChange,
}: PaginationProps) {
  if (total !== undefined && total <= 0) return null;
  if (totalPages <= 1 && !showWhenSinglePage) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.max(1, Math.min(page, safeTotalPages));
  const items = getPageItems(safePage, safeTotalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = total !== undefined ? Math.min(total, safePage * pageSize) : safePage * pageSize;

  const btnMinHeight = compact ? 28 : 34;
  const btnPadding = compact ? '0 8px' : '0 10px';
  const fontSize = compact ? 12 : 13;

  return (
    <nav
      aria-label="Pagination"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: compact ? 'center' : 'space-between',
        gap: compact ? 6 : 12,
        flexWrap: 'wrap',
      }}
    >
      {!compact && (
        <div style={{ fontSize: 13, color: '#6A6E85' }}>
          {total !== undefined
            ? `Showing ${start}–${end} of ${total} (Page ${safePage} of ${safeTotalPages})`
            : `Page ${safePage} of ${safeTotalPages}`}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn-ghost"
          disabled={disabled || safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          style={{
            minHeight: btnMinHeight,
            padding: btnPadding,
            fontSize,
            opacity: disabled || safePage <= 1 ? 0.5 : 1,
          }}
        >
          {compact ? 'Prev' : 'Previous'}
        </button>

        {items.map((item, idx) =>
          item === 'ellipsis' ? (
            <span
              key={`ellipsis-${idx}`}
              style={{ padding: '0 4px', fontSize, color: '#6A6E85' }}
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-current={item === safePage ? 'page' : undefined}
              disabled={disabled}
              onClick={() => onPageChange(item)}
              style={{
                minWidth: btnMinHeight,
                minHeight: btnMinHeight,
                padding: compact ? '0 7px' : '0 10px',
                borderRadius: 8,
                border: item === safePage ? '1px solid #4F46E5' : '1px solid #DDDBD3',
                background: item === safePage ? '#4F46E5' : '#fff',
                color: item === safePage ? '#fff' : '#1B1D2A',
                fontSize,
                fontWeight: item === safePage ? 700 : 500,
                cursor: disabled ? 'not-allowed' : 'pointer',
              }}
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          className="btn-ghost"
          disabled={disabled || safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          style={{
            minHeight: btnMinHeight,
            padding: btnPadding,
            fontSize,
            opacity: disabled || safePage >= safeTotalPages ? 0.5 : 1,
          }}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
