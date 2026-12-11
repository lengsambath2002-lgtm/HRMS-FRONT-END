// Only types here: ExcelJS (~900 KB) and file-saver are loaded when someone exports, not with the page.
import type ExcelJS from 'exceljs';

const loadExcel = async () => {
  const [excelModule, saverModule] = await Promise.all([
    import('exceljs'),
    import('file-saver')
  ]);
  // CommonJS packages: depending on the bundler the API is on the module or on its default export
  const em: any = excelModule;
  const sm: any = saverModule;
  const Excel: typeof ExcelJS = em.Workbook ? em : em.default;
  const saveAs: (data: Blob, filename?: string) => void =
    typeof sm.saveAs === 'function'
      ? sm.saveAs
      : typeof sm.default === 'function'
      ? sm.default
      : sm.default.saveAs;
  return { Excel, saveAs };
};

// Define styling options interface
interface ExcelStyleOptions {
  headerBackgroundColor?: string;
  headerTextColor?: string;
  headerFontSize?: number;
  headerFontWeight?: 'bold' | 'normal';
  dataBackgroundColor?: string;
  dataTextColor?: string;
  dataFontSize?: number;
  borderColor?: string;
  borderStyle?: 'thin' | 'medium' | 'thick';
}

// Enhanced styling options with vibrant colors
const defaultStyleOptions: ExcelStyleOptions = {
  headerBackgroundColor: '#1e40af', // Vibrant blue header
  headerTextColor: '#ffffff', // White text
  headerFontSize: 12,
  headerFontWeight: 'bold',
  dataBackgroundColor: '#ffffff', // White background
  dataTextColor: '#1f2937', // Dark gray text
  dataFontSize: 11,
  borderColor: '#e5e7eb', // Light gray border
  borderStyle: 'thin'
};

export const downloadExcel = async (
  data: unknown[],
  fileName = 'reports.xlsx',
  styleOptions: ExcelStyleOptions = {}
) => {
  const { Excel, saveAs } = await loadExcel();
  const workbook = new Excel.Workbook();
  const worksheet = workbook.addWorksheet('Sheet1');

  // Merge default and custom style options
  const styles = { ...defaultStyleOptions, ...styleOptions };

  // Add data to worksheet
  if (data.length > 0) {
    // Add headers
    const headers = Object.keys(data[0] as Record<string, unknown>);
    worksheet.addRow(headers);

    // Add data rows
    data.forEach((row) => {
      const values = headers.map(
        (header) => (row as Record<string, unknown>)[header]
      );
      worksheet.addRow(values);
    });

    // Apply styling
    applyExcelStyling(worksheet, styles);
  }

  // Generate buffer and download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  saveAs(blob, fileName);
};
// Function to apply styling to Excel worksheet using ExcelJS
const applyExcelStyling = (
  worksheet: ExcelJS.Worksheet,
  styles: ExcelStyleOptions
) => {
  if (!worksheet || worksheet.rowCount === 0) return;

  // Style header row (row 1)
  const headerRow = worksheet.getRow(1);
  headerRow.height = 30;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb: styles.headerBackgroundColor?.replace('#', 'FF') || 'FF1e40af'
      }
    };
    cell.font = {
      color: { argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF' },
      size: styles.headerFontSize || 12,
      bold: styles.headerFontWeight === 'bold'
    };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle'
    };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF1e40af' } },
      bottom: { style: 'medium', color: { argb: 'FF1e40af' } },
      left: {
        style: 'thin',
        color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
      },
      right: {
        style: 'thin',
        color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
      }
    };
  });

  // Style data rows
  for (let rowNum = 2; rowNum <= worksheet.rowCount; rowNum++) {
    const row = worksheet.getRow(rowNum);
    row.height = 22;

    const isEvenRow = (rowNum - 1) % 2 === 0;
    const rowIndex = rowNum - 1;

    // Create colorful alternating pattern
    let alternatingColor = 'FFFFFFFF'; // Default white

    if (isEvenRow) {
      // Even rows - use light blue
      alternatingColor = 'FFE0F2F7';
    } else {
      // Odd rows - use very light blue
      alternatingColor = 'FFF0F9FF';
    }

    // Check if this row contains holiday or weekend data
    // const rowData = row.values as unknown[];
    // const hasHolidayOrWeekend = rowData.some(cell => {
    //   if (typeof cell === 'string') {
    //     const cellLower = cell.toLowerCase();
    //     return cellLower.includes('holiday')
    //   }
    //   return false;
    // });

    // // Apply red color for holidays and weekends
    // if (hasHolidayOrWeekend) {
    //   alternatingColor = 'FFFFE6E6'; // Light red background
    // }

    // Style all cells in the row, including empty ones
    for (let colNum = 1; colNum <= worksheet.columnCount; colNum++) {
      const cell = worksheet.getCell(rowNum, colNum);
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: alternatingColor }
      };
      cell.font = {
        color: { argb: styles.dataTextColor?.replace('#', 'FF') || 'FF1f2937' },
        size: styles.dataFontSize || 11
      };
      cell.alignment = {
        vertical: 'middle'
      };
      cell.border = {
        top: {
          style: 'thin',
          color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
        },
        bottom: {
          style: 'thin',
          color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
        },
        left: {
          style: 'thin',
          color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
        },
        right: {
          style: 'thin',
          color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
        }
      };
    }
  }

  // Set column widths for better readability
  worksheet.columns.forEach((column, index) => {
    const header = column.header as string;
    let width = 15; // Default width

    // Special handling for REMARK DAY column
    if (header && header.toUpperCase().includes('REMARK')) {
      // Find the maximum content length in this column
      let maxContentLength = header.length;
      for (let rowNum = 2; rowNum <= worksheet.rowCount; rowNum++) {
        const cell = worksheet.getCell(rowNum, index + 1);
        if (cell.value && typeof cell.value === 'string') {
          maxContentLength = Math.max(maxContentLength, cell.value.length);
        }
      }
      // Set width based on content, with some padding
      width = Math.min(Math.max(maxContentLength + 5, 20), 50);
    }
    column.width = width;
  });

  // Freeze header row
  worksheet.views = [{ state: 'frozen', ySplit: 1 }];
};

// Multi-sheet export (summary + detail)
export const downloadExcelWithDetail = async (
  summaryData: unknown[],
  detailData: unknown[],
  fileName = 'reports.xlsx',
  styleOptions: ExcelStyleOptions = {}
) => {
  const { Excel, saveAs } = await loadExcel();
  const workbook = new Excel.Workbook();
  const styles = { ...defaultStyleOptions, ...styleOptions };

  // Create summary sheet
  const summarySheet = workbook.addWorksheet('Attendance Summary');
  if (summaryData.length > 0) {
    const headers = Object.keys(summaryData[0] as Record<string, unknown>);
    summarySheet.addRow(headers);
    summaryData.forEach((row) => {
      const values = headers.map(
        (header) => (row as Record<string, unknown>)[header]
      );
      summarySheet.addRow(values);
    });
    applyExcelStyling(summarySheet, styles);
  }

  // Create detail sheet
  const detailSheet = workbook.addWorksheet('Attendance Detail');
  if (detailData.length > 0) {
    const headers = Object.keys(detailData[0] as Record<string, unknown>);
    detailSheet.addRow(headers);
    detailData.forEach((row) => {
      const values = headers.map(
        (header) => (row as Record<string, unknown>)[header]
      );
      detailSheet.addRow(values);
    });
    applyExcelStyling(detailSheet, styles);
  }

  // Generate buffer and download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  saveAs(blob, fileName);
};

// Specialized function for leave balance export with merged headers
export const downloadLeaveBalanceExcel = async (
  data: unknown[],
  fileName = 'leave_balances.xlsx',
  styleOptions: ExcelStyleOptions = {}
) => {
  const { Excel, saveAs } = await loadExcel();
  const workbook = new Excel.Workbook();
  const worksheet = workbook.addWorksheet('Leave Balances');

  // Merge default and custom style options
  const styles = { ...defaultStyleOptions, ...styleOptions };

  if (data.length > 0) {
    // Define header structure with merged cells
    // Row 1: Main category headers (merged across 3 columns each)
    // Row 2: Sub-headers (Entitled, Taken, Balance)

    // First row: Main headers
    const mainHeaders = [
      'Full Name',
      'Hired Date',
      'Position',
      'Annual leave',
      '',
      '',
      'Maternity leave',
      '',
      '',
      'Special leave',
      '',
      '',
      'Sick leave',
      '',
      '',
      'Work related leave',
      '',
      ''
    ];

    // Second row: Sub-headers (first 3 columns empty, rest are sub-headers)
    const subHeaders = [
      '',
      '',
      '',
      'Entitled',
      'Taken',
      'Balance',
      'Entitled',
      'Taken',
      'Balance',
      'Entitled',
      'Taken',
      'Balance',
      'Entitled',
      'Taken',
      'Balance',
      'Entitled',
      'Taken',
      'Balance'
    ];

    // Add header rows
    worksheet.addRow(mainHeaders);
    worksheet.addRow(subHeaders);

    // Merge cells for main category headers
    // Annual leave (columns D-F, row 1)
    worksheet.mergeCells(1, 4, 1, 6);
    // Maternity leave (columns G-I, row 1)
    worksheet.mergeCells(1, 7, 1, 9);
    // Special leave (columns K-M, row 1)
    worksheet.mergeCells(1, 10, 1, 12);
    // Sick leave (columns N-P, row 1)
    worksheet.mergeCells(1, 13, 1, 15);
    // Work related leave (columns Q-S, row 1)
    worksheet.mergeCells(1, 16, 1, 18);

    // Add data rows
    data.forEach((row) => {
      const rowData = row as Record<string, unknown>;
      const values = [
        rowData.fullName || '',
        rowData.hiredDate || '',
        rowData.position || '',
        rowData.annualLeaveEntitled ?? '',
        rowData.annualLeaveTaken ?? '',
        rowData.annualLeaveBalance ?? '',
        rowData.maternityLeaveEntitled ?? '',
        rowData.maternityLeaveTaken ?? '',
        rowData.maternityLeaveBalance ?? '',
        rowData.specialLeaveEntitled ?? '',
        rowData.specialLeaveTaken ?? '',
        rowData.specialLeaveBalance ?? '',
        rowData.sickLeaveEntitled ?? '',
        rowData.sickLeaveTaken ?? '',
        rowData.sickLeaveBalance ?? '',
        rowData.workRelatedLeaveEntitled ?? '',
        rowData.workRelatedLeaveTaken ?? '',
        rowData.workRelatedLeaveBalance ?? ''
      ];
      worksheet.addRow(values);
    });

    // Apply specialized styling for leave balance
    applyLeaveBalanceStyling(worksheet, styles);
  }

  // Generate buffer and download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  saveAs(blob, fileName);
};

// Function to apply specialized styling for leave balance worksheet
const applyLeaveBalanceStyling = (
  worksheet: ExcelJS.Worksheet,
  styles: ExcelStyleOptions
) => {
  if (!worksheet || worksheet.rowCount === 0) return;

  // Style main header row (row 1) - blue background (original style)
  const mainHeaderRow = worksheet.getRow(1);
  mainHeaderRow.height = 30;
  mainHeaderRow.eachCell((cell, colNumber) => {
    // Style all cells in main header row (including merged cells)
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb: styles.headerBackgroundColor?.replace('#', 'FF') || 'FF1e40af'
      } // Yellow background
    };
    cell.font = {
      color: { argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF' }, // Black text
      // color: { argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF' },
      size: styles.headerFontSize || 12,
      bold: styles.headerFontWeight === 'bold'
    };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true
    };
    cell.border = {
      top: {
        style: 'thin',
        color: {
          argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF'
        }
      },
      bottom: {
        style: 'thin',
        color: {
          argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF'
        }
      },
      left: {
        style: 'thin',
        color: {
          argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF'
        }
      },
      right: {
        style: 'thin',
        color: {
          argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF'
        }
      }
    };
  });

  // Style sub-header row (row 2) - blue background (original style)
  const subHeaderRow = worksheet.getRow(2);
  subHeaderRow.height = 30;
  subHeaderRow.eachCell((cell, colNumber) => {
    // Style all cells in sub-header row
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb: styles.headerBackgroundColor?.replace('#', 'FF') || 'FF1e40af'
      } // Yellow background
      // fgColor: {
      //   argb: styles.headerBackgroundColor?.replace('#', 'FF') || 'FF1e40af'
      // }
    };
    cell.font = {
      color: { argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF' }, // Black text
      // color: { argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF' },
      size: styles.headerFontSize || 12,
      bold: styles.headerFontWeight === 'bold'
    };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true
    };
    cell.border = {
      top: {
        style: 'thin',
        color: {
          argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF'
        }
      },
      bottom: {
        style: 'thin',
        color: {
          argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF'
        }
      },
      left: {
        style: 'thin',
        color: {
          argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF'
        }
      },
      right: {
        style: 'thin',
        color: {
          argb: styles.headerTextColor?.replace('#', 'FF') || 'FFFFFFFF'
        }
      }
    };
  });

  // Style data rows (starting from row 3)
  for (let rowNum = 3; rowNum <= worksheet.rowCount; rowNum++) {
    const row = worksheet.getRow(rowNum);
    row.height = 22;

    // White background for data rows
    row.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFFFFF' } // White background
      };
      cell.font = {
        color: { argb: styles.dataTextColor?.replace('#', 'FF') || 'FF1f2937' },
        size: styles.dataFontSize || 11
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center'
      };
      cell.border = {
        top: {
          style: 'thin',
          color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
        },
        bottom: {
          style: 'thin',
          color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
        },
        left: {
          style: 'thin',
          color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
        },
        right: {
          style: 'thin',
          color: { argb: styles.borderColor?.replace('#', 'FF') || 'FFe5e7eb' }
        }
      };
    });
  }

  // Set column widths
  worksheet.columns.forEach((column, index) => {
    let width = 15; // Default width

    // Adjust widths for specific columns
    if (index === 0) {
      // Full Name column
      width = 25;
    } else if (index === 1) {
      // Hired Date column
      width = 15;
    } else if (index === 2) {
      // Position column
      width = 25;
    } else {
      // Leave balance columns (Entitled, Taken, Balance)
      width = 12;
    }

    column.width = width;
  });

  // Freeze header rows
  worksheet.views = [{ state: 'frozen', ySplit: 2 }];
};

// Export the style options interface for use in other components
export type { ExcelStyleOptions };
