import React from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from '../Button/Button';
import { cn } from '../../../utils/helpers/classnames';

export interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (newPage: number) => void;
  onLimitChange?: (newLimit: number) => void;
  pageSizeOptions?: number[];
  className?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  totalPages,
  total,
  limit,
  onPageChange,
  onLimitChange,
  pageSizeOptions = [5, 10, 20, 50, 100],
  className
}) => {
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);
  const totalPagesCount = Math.max(1, totalPages);

  return (
    <div className={cn('pagination-bar', className)}>
      {/* Left side: Page Size Selector & Records Count */}
      <div className="pagination-left">
        {onLimitChange && (
          <div className="pagination-limit-group">
            <label htmlFor="pagination-page-size" className="pagination-limit-label">
              Rows per page:
            </label>
            <select
              id="pagination-page-size"
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              className="pagination-limit-select"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}

        <span className="pagination-info">
          Showing <strong>{start}</strong>–<strong>{end}</strong> of <strong>{total}</strong> records
        </span>
      </div>

      {/* Right side: Page Navigation Controls */}
      <div className="pagination-actions">
        {/* First Page */}
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
          className="pagination-nav-btn"
          title="First page"
          aria-label="First page"
        >
          <ChevronsLeft size={16} />
        </button>

        {/* Previous Page */}
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          icon={<ChevronLeft size={15} />}
          className="pagination-btn-nav-text"
        >
          <span className="pagination-btn-label">Previous</span>
        </Button>

        {/* Page Indicator Badge */}
        <span className="pagination-page-pill">
          Page <strong>{page}</strong> of <strong>{totalPagesCount}</strong>
        </span>

        {/* Next Page */}
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPagesCount}
          onClick={() => onPageChange(page + 1)}
          className="pagination-btn-nav-text"
        >
          <span className="pagination-btn-label">Next</span>
          <ChevronRight size={15} style={{ marginLeft: '4px' }} />
        </Button>

        {/* Last Page */}
        <button
          type="button"
          disabled={page >= totalPagesCount}
          onClick={() => onPageChange(totalPagesCount)}
          className="pagination-nav-btn"
          title="Last page"
          aria-label="Last page"
        >
          <ChevronsRight size={16} />
        </button>
      </div>
    </div>
  );
};
