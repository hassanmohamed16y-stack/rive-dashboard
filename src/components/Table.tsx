import React from "react";
import { ChevronRight, ChevronLeft } from "lucide-react";
import { formatTextDisplay } from "../utils/userUtils";
import { tr } from "../i18n/tr";

export interface Column<T> {
  key: string;
  header: string;
  render?: (item: T, index: number) => React.ReactNode;
}

interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  currentPage?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  isLoading?: boolean;
  emptyMessage?: string;
  selectable?: boolean;
  selectedIds?: string[];
  getItemId?: (item: T) => string;
  onSelectAll?: () => void;
  onSelectRow?: (id: string) => void;
}

export function Table<T>({
  columns,
  data,
  currentPage = 1,
  totalPages = 1,
  onPageChange,
  isLoading = false,
  emptyMessage = tr("auto.f70076e3"),
  selectable = false,
  selectedIds = [],
  getItemId = (item: T) => formatTextDisplay((item as Record<string, any>).id),
  onSelectAll,
  onSelectRow,
}: TableProps<T>) {
  const allSelected = data.length > 0 && data.every((item) => selectedIds.includes(getItemId(item)));
  const isSomeSelected = selectedIds.length > 0 && !allSelected;

  const totalColumnsCount = selectable ? columns.length + 1 : columns.length;

  return (
    <div className="w-full bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] shadow-[0_8px_30px_rgba(120,85,55,0.06)] border border-[#EFE5DC]/60 dark:border-slate-800/80 overflow-hidden transition-colors duration-200">
      <div className="overflow-x-auto" tabIndex={0}>
        <table className="w-full text-right text-sm border-collapse">
          <thead className="bg-[#F5EBE1]/60 dark:bg-[#2A221C] border-b border-[#EFE5DC] dark:border-slate-800 text-[#786556] dark:text-[#B3A294] font-semibold text-xs tracking-wide">
            <tr>
              {selectable && (
                <th className="px-4 py-4 w-10 text-center whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = isSomeSelected;
                    }}
                    onChange={() => onSelectAll && onSelectAll()}
                    className="w-4 h-4 text-[#5A3E2B] bg-[#FFF8F2] border-[#EFE5DC] rounded-md focus:ring-[#C9A27E] accent-[#C9A27E] cursor-pointer"
                    title={tr("auto.a75700f5")}
                    aria-label={tr("a11y.selectAll")}
                  />
                </th>
              )}
              {columns.map((col) => (
                <th key={col.key} className="px-6 py-4 font-semibold whitespace-nowrap">
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFE5DC]/40 dark:divide-slate-800/60 text-[#5A3E2B] dark:text-[#F3EDE7]">
            {isLoading ? (
              <tr>
                <td colSpan={totalColumnsCount} className="px-6 py-12 text-center text-[#786556] dark:text-[#B3A294]">
                  {tr("auto.6f699d72")}
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={totalColumnsCount} className="px-6 py-12 text-center text-[#786556] dark:text-[#B3A294]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((item, rowIndex) => {
                const itemId = getItemId(item) || `row-${rowIndex}`;
                const isSelected = selectedIds.includes(itemId);

                return (
                  <tr
                    key={itemId}
                    className={`transition-colors ${
                      isSelected ? "bg-[#F5EBE1] dark:bg-[#342B23]" : "hover:bg-[#F5EBE1]/40 dark:hover:bg-[#2E251F]"
                    }`}
                  >
                    {selectable && (
                      <td className="px-4 py-4 w-10 text-center whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onSelectRow && onSelectRow(itemId)}
                          className="w-4 h-4 text-[#5A3E2B] bg-[#FFF8F2] border-[#EFE5DC] rounded-md focus:ring-[#C9A27E] accent-[#C9A27E] cursor-pointer"
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td key={col.key} className="px-6 py-4 whitespace-nowrap text-xs font-medium">
                        {col.render
                          ? col.render(item, rowIndex)
                          : formatTextDisplay((item as Record<string, any>)[col.key])}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 border-t border-[#EFE5DC]/60 dark:border-slate-800 bg-[#F5EBE1]/30 dark:bg-[#2A221C]/50">
          <span className="text-xs text-[#786556] dark:text-[#B3A294]">
            {tr("auto.6d9919fa")} {currentPage} {tr("auto.aa7099e2")} {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onPageChange && onPageChange(currentPage - 1)}
              disabled={currentPage <= 1 || isLoading}
              className="flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-full border border-[#EFE5DC] dark:border-slate-700 bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#F5EBE1] dark:hover:bg-[#342B23] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
              {tr("auto.f533ebab")}
            </button>
            <button
              onClick={() => onPageChange && onPageChange(currentPage + 1)}
              disabled={currentPage >= totalPages || isLoading}
              className="flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-full border border-[#EFE5DC] dark:border-slate-700 bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#F5EBE1] dark:hover:bg-[#342B23] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {tr("auto.2fa61978")}
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Table;
