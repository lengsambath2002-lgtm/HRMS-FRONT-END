'use client';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { tx } from '@/lib/i18n/tableKm';

import React from 'react';
import { ChevronDownIconbold } from '../tables/table/ChevronDownIcon';

interface PaginationProps {
  page: number;
  pages: number;
  rowsPerPage: number;
  totalRecords: number;
  setPage: (page: number) => void;
  onRowsPerPageChange: (rows: number) => void;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  pages,
  rowsPerPage,
  totalRecords,
  setPage,
  onRowsPerPageChange
}) => {
  const { t } = useI18n();
  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const dropdownRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dropdownOpen]);

  /* ---------- handlers ---------- */

  const handlePrevious = () => {
    setPage(Math.max(page - 1, 1));
  };

  const handleNext = () => {
    setPage(Math.min(page + 1, pages));
  };

  const handlePageClick = (pageNumber: number) => {
    setPage(pageNumber);
  };

  const getPagination = () => {
    if (pages <= 5) {
      return Array.from({ length: pages }, (_, i) => i + 1);
    }

    if (page <= 4) {
      return [1, 2, 3, 4, 5, '...', pages];
    }

    if (page >= pages - 3) {
      return [1, '...', pages - 4, pages - 3, pages - 2, pages - 1, pages];
    }

    return [1, '...', page - 1, page, page + 1, '...', pages];
  };

  /* ---------- UI ---------- */

  return (
    // <div className="flex w-full items-center justify-between gap-4 px-2 py-2">
    //   {/* Left info */}
    //   <p className="text-sm text-gray-600">
    //     Total {totalRecords} records
    //   </p>

    //   {/* Pagination */}
    //   <nav className="flex items-center">
    //     <ul className="flex h-9 items-center rounded-xl bg-[#F4F4F5] shadow-sm dark:bg-[#222222]">
    //       {/* Prev */}
    //       <li>
    //         <button
    //           onClick={handlePrevious}
    //           disabled={page === 1}
    //           className="w-9 disabled:opacity-30"
    //         >
    //           ‹
    //         </button>
    //       </li>

    //       {/* Pages */}
    //       {getPagination().map((item, index) => (
    //         <li key={index}>
    //           {item === '...' ? (
    //             <span className="w-9 text-center">…</span>
    //           ) : (
    //             <button
    //               onClick={() => handlePageClick(item as number)}
    //               className={`w-9 rounded-md ${
    //                 page === item
    //                   ? 'bg-gray-300 dark:bg-[#3b3a3a]'
    //                   : 'hover:bg-gray-200 dark:hover:bg-accent'
    //               }`}
    //             >
    //               {item}
    //             </button>
    //           )}
    //         </li>
    //       ))}

    //       {/* Next */}
    //       <li>
    //         <button
    //           onClick={handleNext}
    //           disabled={page === pages}
    //           className="w-9 disabled:opacity-30"
    //         >
    //           ›
    //         </button>
    //       </li>
    //     </ul>
    //   </nav>

    //   {/* Rows per page */}
    //   <div className="relative">
    //     <button
    //       className="flex items-center gap-2 rounded-md bg-white px-3 py-1 text-sm dark:bg-[#222222]"
    //       onClick={() => setDropdownOpen(!dropdownOpen)}
    //     >
    //       {rowsPerPage} / page
    //     </button>

    //     {dropdownOpen && (
    //       <ul className="absolute right-0 mt-1 w-full rounded-md bg-white shadow-lg dark:bg-[#222222]">
    //         {[10, 25, 50, 100].map((num) => (
    //           <li
    //             key={num}
    //             onClick={() => {
    //               onRowsPerPageChange(num);
    //               setDropdownOpen(false);
    //             }}
    //             className="cursor-pointer px-3 py-1 hover:bg-gray-100 dark:hover:bg-[#3b3a3a]"
    //           >
    //             {num}
    //           </li>
    //         ))}
    //       </ul>
    //     )}
    //   </div>
    // </div>
    <div className="flex items-center justify-center">
      <div>
        <span className="w-[30%] text-small text-default-400"></span>
        <nav
          role="navigation"
          aria-label="pagination navigation"
          data-slot="base"
          data-controls="true"
          data-dots-jump="5"
          data-total={pages}
          data-active-page={page}
          className="pr-4"
        >
          <ul
            className={`list-style-none flex h-9 items-center rounded-[12px] border-white bg-[#F4F4F5] shadow-sm dark:bg-[#222222]`}
          >
            <li>
              <a
                className={`relative block w-9 rounded bg-transparent px-3 py-2.5 text-sm text-black transition-all duration-300 dark:text-white ${
                  page === 1
                    ? 'pointer-events-none opacity-25'
                    : 'hover:rounded-l-[12px] hover:rounded-r-none hover:bg-[#D4D4D880] dark:hover:bg-accent'
                }`}
                href="#"
                onClick={handlePrevious}
                aria-label={t('download.previousPage')}
                aria-disabled={page === 1}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </a>
            </li>

            {getPagination().map((item, index) => (
              <li key={index} className="cursor-pointer">
                {item === '...' ? (
                  <span
                    className="group flex h-9 w-9 min-w-9 touch-none select-none flex-wrap items-end justify-center truncate border-r-2 border-gray-400 border-opacity-5 px-1 py-2 text-sm text-black outline-none tap-highlight-transparent first-of-type:rounded-e-none last-of-type:rounded-s-none hover:bg-[#D4D4D880] active:bg-default-300 data-[disabled=true]:pointer-events-none data-[focus-visible=true]:z-10 data-[pressed=true]:scale-[0.97] data-[disabled=true]:text-default-300 data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-offset-2 data-[focus-visible=true]:outline-focus dark:text-white dark:hover:bg-accent [&:not(:first-of-type):not(:last-of-type)]:rounded-none [&[data-hover=true]:not([data-active=true])]:bg-default-200"
                    onClick={() => {
                      if (index < getPagination().length / 2) {
                        if (page > 5) {
                          handlePageClick(page - 5);
                        } else if (page === 5) {
                          handlePageClick(page - 4);
                        }
                      } else {
                        handlePageClick(page + 5);
                      }
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      fill="none"
                      height="1em"
                      shapeRendering="geometricPrecision"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.5"
                      viewBox="0 0 24 24"
                      width="1em"
                      className="group-hover:hidden group-data-[focus-visible=true]:hidden"
                    >
                      <circle
                        cx="12"
                        cy="12"
                        fill="currentColor"
                        r="1"
                      ></circle>

                      <circle
                        cx="19"
                        cy="12"
                        fill="currentColor"
                        r="1"
                      ></circle>

                      <circle cx="5" cy="12" fill="currentColor" r="1"></circle>
                    </svg>

                    {index < getPagination().length / 2 ? (
                      <svg
                        aria-hidden="true"
                        fill="none"
                        focusable="false"
                        height="1em"
                        role="presentation"
                        shapeRendering="geometricPrecision"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.5"
                        viewBox="0 0 24 24"
                        width="1em"
                        className="hidden group-hover:block data-[before=true]:rotate-180 group-data-[focus-visible=true]:block"
                        data-before="true"
                      >
                        <path d="M13 17l5-5-5-5"></path>

                        <path d="M6 17l5-5-5-5"></path>
                      </svg>
                    ) : (
                      <svg
                        aria-hidden="true"
                        fill="none"
                        focusable="false"
                        height="1em"
                        role="presentation"
                        shapeRendering="geometricPrecision"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.5"
                        viewBox="0 0 24 24"
                        width="1em"
                        className="hidden group-hover:block data-[before=true]:rotate-180 group-data-[focus-visible=true]:block"
                      >
                        <path d="M13 17l5-5-5-5"></path>

                        <path d="M6 17l5-5-5-5"></path>
                      </svg>
                    )}
                  </span>
                ) : (
                  <div className="flex">
                    {index === 0 && <div className="" />}

                    <div className="">
                      <div
                        className={`relative flex items-center ${
                          index === 0 ? 'justify-center' : 'justify-start'
                        } w-9 gap-1.5 rounded-[12px] px-1 py-2 text-sm text-black transition-all duration-100 

                                                    ${
                                                      page === item
                                                        ? 'rounded-[12px] bg-[#D4D4D8] text-black dark:bg-[#3b3a3a] dark:text-white'
                                                        : 'hover:rounded-[12px] hover:bg-[#D4D4D880] dark:text-white dark:hover:bg-accent dark:hover:text-white'
                                                    }`}
                        onClick={() => handlePageClick(item as number)}
                      >
                        {index >= 1 && (
                          <span className=" ">
                            <svg
                              width="6"
                              height="6"
                              viewBox="0 0 6 6"
                              fill="currentColor"
                              xmlns="http://www.w3.org/2000/svg"
                            >
                              <circle cx="3" cy="3" r="3" />
                            </svg>
                          </span>
                        )}

                        {item}
                      </div>
                    </div>
                  </div>
                )}
              </li>
            ))}

            <li>
              <a
                className={`relative block w-9 rounded bg-transparent px-3 py-2.5 text-sm text-black transition-all duration-300 dark:text-white ${
                  page >= pages
                    ? 'pointer-events-none opacity-25'
                    : 'hover:rounded-l-none hover:rounded-r-[12px] hover:bg-[#D4D4D880] dark:hover:bg-accent'
                }`}
                href="#"
                onClick={handleNext}
                aria-label={t('download.nextPage')}
                aria-disabled={page >= pages}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <div className="flex items-center gap-4">
        <span className="text-sm">
          {tx('Total')} {totalRecords} {tx('records')}
        </span>
        <div ref={dropdownRef} className="relative z-10">
          <div
            className="flex w-[78px] items-center justify-between rounded-[6px] bg-white px-4 py-2 text-sm text-black dark:bg-[#222222] dark:text-white"
            onClick={() => setDropdownOpen(!dropdownOpen)}
          >
            {rowsPerPage}

            <ChevronDownIconbold className="text-md font-bold text-[#546AF4] dark:text-white" />
          </div>

          {dropdownOpen && (
            <ul className="absolute bottom-full mb-1 w-full rounded-lg border border-gray-100 bg-white p-2 text-black shadow-xl dark:border-none dark:bg-[#222222] dark:p-0">
              {[10, 25, 50].map((num) => (
                <li
                  key={num}
                  onClick={() => {
                    onRowsPerPageChange(num);
                    setDropdownOpen(false);
                  }}
                  className="cursor-pointer rounded-[4px] p-1 text-sm text-[#25213B] hover:bg-[#E5F2FF] dark:px-2 dark:text-white dark:hover:bg-[#3b3a3a]"
                >
                  {num}
                </li>
              ))}

              <li
                onClick={() => {
                  onRowsPerPageChange(100);
                  setDropdownOpen(false);
                }}
                className="cursor-pointer rounded-[4px] p-1 text-sm text-[#25213B] hover:bg-[#E5F2FF] dark:px-2 dark:text-white dark:hover:bg-[#3b3a3a]"
              >
                100
              </li>
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
