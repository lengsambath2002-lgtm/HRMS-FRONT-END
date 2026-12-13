'use client';
import { tx } from '@/lib/i18n/tableKm';

import React, { useState, useRef, useEffect } from 'react';
import {
  Button,
  Input,
  Chip,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Spinner
} from '@nextui-org/react';
import {
  uploadSalaryFile,
  exportOvertimeExcel
} from '@/features/salary/api/salaryImport';
import { showToast } from '@/features/leave/api/leaveManage';
import { updateOvertime } from '@/features/overtime/api/overTime';
import {
  Upload,
  FileText,
  X,
  CheckCircle2,
  XCircle,
  Download,
  ChevronRight,
  ChevronLeft
} from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import Image from 'next/image';
import no_data from '@/public/no_data.svg';
// types only: SheetJS (~300 KB) is loaded when a file is imported, not with the page
import type * as XLSXTypes from 'xlsx';

interface ValidationResult {
  rowNumber: number;
  internalId: string;
  employeeId: string;
  employeeName: string;
  team: string;
  overtimeDate: string | null;
  startTime: string | null;
  endTime: string | null;
  startDate: string;
  endDate: string;
  totalHours: number;
  calTotalHours: number;
  basicSalary: number;
  overtimeFee: number;
  mealFee: number;
  totalFee: number;
  objective: string;
  dayOfWeek: string;
  holiday: string;
}

interface UploadResponse {
  status: boolean;
  statusCode: number;
  message: string;
  payload: {
    totalRecords: number;
    successfulRecords: number;
    failedRecords: number;
    validations: ValidationResult[];
    message: string;
  };
}

interface EditedTime {
  startTime: string;
  endTime: string;
  originalStartTime: string;
  originalEndTime: string;
  overTimeType: string;
}

interface ParsedFileData {
  loginId: string;
  fullName: string;
  salary: string | number;
}

interface OvertimeStepManagementProps {
  overtimeTable: React.ReactNode;
  isLoading?: boolean;
  showStepIndicator?: boolean;
  initialStartDate?: string;
  initialEndDate?: string;
  onStepChange?: (step: number) => void;
  editedTimes?: Record<number, EditedTime>;
  setEditedTimes?: React.Dispatch<
    React.SetStateAction<Record<number, EditedTime>>
  >;
  refreshData?: () => void;
  onClose?: () => void;
}

export const OvertimeStepManagement = ({
  overtimeTable,
  isLoading = false,
  showStepIndicator = true,
  initialStartDate,
  initialEndDate,
  onStepChange,
  editedTimes = {},
  setEditedTimes,
  refreshData,
  onClose
}: OvertimeStepManagementProps) => {
  const [currentStep, setCurrentStep] = useState(1);

  // Notify parent when step changes
  useEffect(() => {
    onStepChange?.(currentStep);
  }, [currentStep, onStepChange]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [startDate, setStartDate] = useState<string>(initialStartDate || '');
  const [endDate, setEndDate] = useState<string>(initialEndDate || '');
  const [isUploading, setIsUploading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [uploadResult, setUploadResult] = useState<UploadResponse | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [parsedFileData, setParsedFileData] = useState<ParsedFileData[]>([]);
  const [isParsing, setIsParsing] = useState(false);

  const parseFile = async (file: File): Promise<ParsedFileData[]> => {
    const xlsxModule: any = await import('xlsx');
    const XLSX: typeof XLSXTypes = xlsxModule.read
      ? xlsxModule
      : xlsxModule.default;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = (e) => {
        try {
          const data = e.target?.result;
          if (!data) {
            reject(new Error('Failed to read file'));
            return;
          }

          let workbook: XLSXTypes.WorkBook;
          if (file.name.endsWith('.csv')) {
            // Parse CSV
            const text = data as string;
            workbook = XLSX.read(text, { type: 'string' });
          } else {
            // Parse Excel
            workbook = XLSX.read(data, { type: 'binary' });
          }

          // Get first sheet
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];

          // Convert to JSON
          const jsonData = XLSX.utils.sheet_to_json(worksheet, {
            header: 1,
            defval: ''
          }) as any[][];

          if (jsonData.length === 0) {
            resolve([]);
            return;
          }

          // Find header row (look for LoginId, Full Name, salary)
          let headerRowIndex = 0;
          const headerRow = jsonData[0] || [];

          // Normalize header names (case-insensitive, handle variations)
          const normalizeHeader = (header: string) =>
            String(header || '')
              .toLowerCase()
              .trim()
              .replace(/\s+/g, ' ');

          // First column: LoginId or InternalId (template may use either)
          const isIdColumn = (h: any) => {
            const n = normalizeHeader(h);
            return (
              n.includes('loginid') ||
              n.includes('login id') ||
              n.includes('internalid') ||
              n.includes('internal id')
            );
          };

          const loginIdIndex = headerRow.findIndex(isIdColumn);
          const fullNameIndex = headerRow.findIndex(
            (h: any) =>
              normalizeHeader(h).includes('fullname') ||
              normalizeHeader(h).includes('full name') ||
              normalizeHeader(h).includes('name')
          );
          const salaryIndex = headerRow.findIndex((h: any) =>
            normalizeHeader(h).includes('salary')
          );

          // If headers not found in first row, try to find them
          if (
            loginIdIndex === -1 ||
            fullNameIndex === -1 ||
            salaryIndex === -1
          ) {
            // Try to find header row
            for (let i = 0; i < Math.min(5, jsonData.length); i++) {
              const row = jsonData[i] || [];
              const loginIdIdx = row.findIndex(isIdColumn);
              const fullNameIdx = row.findIndex(
                (h: any) =>
                  normalizeHeader(h).includes('fullname') ||
                  normalizeHeader(h).includes('full name') ||
                  normalizeHeader(h).includes('name')
              );
              const salaryIdx = row.findIndex((h: any) =>
                normalizeHeader(h).includes('salary')
              );

              if (loginIdIdx !== -1 && fullNameIdx !== -1 && salaryIdx !== -1) {
                headerRowIndex = i;
                break;
              }
            }
          }

          // Re-read with found header row
          const finalHeaderRow = jsonData[headerRowIndex] || [];
          const finalLoginIdIndex = finalHeaderRow.findIndex(isIdColumn);
          const finalFullNameIndex = finalHeaderRow.findIndex(
            (h: any) =>
              normalizeHeader(h).includes('fullname') ||
              normalizeHeader(h).includes('full name') ||
              normalizeHeader(h).includes('name')
          );
          const finalSalaryIndex = finalHeaderRow.findIndex((h: any) =>
            normalizeHeader(h).includes('salary')
          );

          if (
            finalLoginIdIndex === -1 ||
            finalFullNameIndex === -1 ||
            finalSalaryIndex === -1
          ) {
            reject(
              new Error(
                'Required columns not found. Expected: LoginId or InternalId, Full Name, salary'
              )
            );
            return;
          }

          // Parse data rows
          const parsedData: ParsedFileData[] = [];
          for (let i = headerRowIndex + 1; i < jsonData.length; i++) {
            const row = jsonData[i] || [];
            const loginId = String(row[finalLoginIdIndex] || '').trim();
            const fullName = String(row[finalFullNameIndex] || '').trim();
            const salary = row[finalSalaryIndex] || '';

            // Skip empty rows
            if (!loginId && !fullName && !salary) {
              continue;
            }

            parsedData.push({
              loginId,
              fullName,
              salary
            });
          }

          resolve(parsedData);
        } catch (error: any) {
          reject(new Error(`Failed to parse file: ${error.message}`));
        }
      };

      reader.onerror = () => {
        reject(new Error('Failed to read file'));
      };

      if (file.name.endsWith('.csv')) {
        reader.readAsText(file);
      } else {
        reader.readAsBinaryString(file);
      }
    });
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type
      const validExtensions = ['.xlsx', '.xls', '.csv'];
      const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();

      if (!validExtensions.includes(fileExtension)) {
        showToast('Please select a valid Excel (.xlsx, .xls) or CSV file');
        return;
      }

      setSelectedFile(file);
      setUploadResult(null); // Clear previous results
      setParsedFileData([]); // Clear previous parsed data

      // Parse file to show preview
      setIsParsing(true);
      try {
        const parsedData = await parseFile(file);
        setParsedFileData(parsedData);
        if (parsedData.length === 0) {
          showToast('No data found in file');
        }
      } catch (error: any) {
        console.error('Parse error:', error);
        showToast(error.message || 'Failed to parse file');
        setSelectedFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      } finally {
        setIsParsing(false);
      }
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setUploadResult(null);
    setParsedFileData([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleUploadFile = async (): Promise<boolean> => {
    if (!selectedFile) {
      showToast('Please select a file to upload');
      return false;
    }

    if (
      !startDate ||
      !endDate ||
      !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(endDate)
    ) {
      showToast(
        'Please select a valid start and end date in YYYY-MM-DD format'
      );
      return false;
    }

    // Validate that end date is after or equal to start date
    const start = new Date(startDate);
    const end = new Date(endDate);
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);

    if (end < start) {
      showToast('End date must be after or equal to start date');
      return false;
    }

    // Note: API may require end date to be strictly after start date
    // If both dates are the same, the API will return an error
    if (end.getTime() === start.getTime()) {
      // Allow same date, but API will validate and show error if it requires strictly after
    }

    setIsUploading(true);
    try {
      const response = await uploadSalaryFile(selectedFile, startDate, endDate);

      // Only set upload result if response is successful and has payload
      if (response && response.status && response.payload) {
        setUploadResult(response as UploadResponse);
        toast.success(`${response.message}`);
        // Move to step 3 after successful upload
        setCurrentStep(3);
        return true;
      } else {
        throw new Error(response?.message || 'Invalid response from server');
      }
    } catch (error: any) {
      console.error('Upload error:', error);
      const errorMessage =
        error?.response?.data?.message ||
        error?.message ||
        'Failed to upload file';
      toast.error(errorMessage);
      setUploadResult(null);
    } finally {
      setIsUploading(false);
    }
    return false;
  };

  // Helper function to format time for input (convert 12h to 24h if needed)
  const formatTimeForInput = (time: string): string => {
    if (!time) return '';

    // If already in HH:MM format, return as is
    if (/^\d{2}:\d{2}$/.test(time)) {
      return time;
    }

    // Handle HH:MM:SS format (strip seconds)
    if (/^\d{2}:\d{2}:\d{2}$/.test(time)) {
      return time.substring(0, 5);
    }

    // If in 12-hour format (e.g., "1:30 PM")
    if (time.includes('AM') || time.includes('PM')) {
      const [timePart, period] = time.split(' ');
      const [hours, minutes] = timePart.split(':');
      let hour24 = parseInt(hours, 10);
      if (period === 'PM' && hour24 !== 12) {
        hour24 += 12;
      } else if (period === 'AM' && hour24 === 12) {
        hour24 = 0;
      }
      return `${String(hour24).padStart(2, '0')}:${minutes || '00'}`;
    }

    // Try to parse and format if it's in a different format
    const timeMatch = time.match(/(\d{1,2}):?(\d{2})?/);
    if (timeMatch) {
      const hours = parseInt(timeMatch[1], 10);
      const minutes = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
        2,
        '0'
      )}`;
    }

    return time;
  };

  // Save edited times to the backend
  const handleSaveTimes = async (): Promise<boolean> => {
    if (!editedTimes || !setEditedTimes) {
      return true;
    }

    // Filter only times that actually changed from original
    const updates = Object.entries(editedTimes)
      .map(([overtimeIdStr, edited]) => {
        const overtimeId = parseInt(overtimeIdStr, 10);
        const originalStartFormatted = formatTimeForInput(
          edited.originalStartTime
        );
        const originalEndFormatted = formatTimeForInput(edited.originalEndTime);
        const hasChanged =
          edited.startTime !== originalStartFormatted ||
          edited.endTime !== originalEndFormatted;

        return hasChanged ? { overtimeId, edited } : null;
      })
      .filter(
        (update): update is { overtimeId: number; edited: EditedTime } =>
          update !== null
      );

    if (updates.length === 0) {
      return true;
    }

    try {
      // Format time for API
      const formatTime = (time: string) => {
        if (!time) return { hour: 0, minute: 0 };
        const [h, m] = time.split(':');
        return {
          hour: parseInt(h, 10),
          minute: parseInt(m, 10)
        };
      };

      // Get overTimeType - convert from display format to API format
      const getOverTimeType = (type: string) => {
        if (type === 'Weekday ') return 'WEEK_DAY';
        if (type === 'Weekend') return 'WEEKEND';
        if (type === 'Holiday') return 'HOLIDAY';
        return type || 'WEEK_DAY';
      };

      // Update all edited times in parallel
      await Promise.all(
        updates.map(({ overtimeId, edited }) => {
          const requestBody = {
            overTimeType: getOverTimeType(edited.overTimeType),
            start_time: formatTime(edited.startTime),
            end_time: formatTime(edited.endTime)
          };
          return updateOvertime(overtimeId, requestBody);
        })
      );

      toast.success(`update overtime successfully`);
      refreshData?.();
      setEditedTimes({});
      return true;
    } catch (error: any) {
      toast.error(
        error?.data?.message ||
          error?.message ||
          'Failed to update overtime times'
      );
      return false;
    }
  };

  const handleExportData = async () => {
    if (!selectedFile || !startDate || !endDate) {
      showToast('Missing file or date range');
      return;
    }

    setIsExporting(true);
    try {
      await exportOvertimeExcel(selectedFile, startDate, endDate);
      toast.success('Report downloaded successfully');

      setCurrentStep(1);
      setUploadResult(null);
      setSelectedFile(null);
      setParsedFileData([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      if (onClose) {
        onClose();
      }
    } catch (error: any) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        'Failed to download report';
      toast.error(msg);
      showToast(msg);
    } finally {
      setIsExporting(false);
    }
  };

  const handleNext = async () => {
    if (currentStep === 1) {
      const hasEdits = Object.keys(editedTimes).length > 0;

      if (hasEdits) {
        setIsSaving(true);
        const success = await handleSaveTimes();
        setIsSaving(false);
        if (!success) return;
      }

      setCurrentStep(2);
    } else if (currentStep === 2) {
      // Upload file
      const success = await handleUploadFile();
      if (success) {
        setCurrentStep(3);
      }
    } else if (currentStep < 3) {
      setCurrentStep(currentStep + 1);
    }
  };

  const steps = [
    { number: 1, title: 'Get Employees Overtime' },
    { number: 2, title: 'Upload File' },
    { number: 3, title: 'Preview Data' }
  ];

  return (
    <div className="w-full">
      {/* Step Indicator - Only show when showStepIndicator is true */}
      {showStepIndicator && (
        <div className="mb-6">
          <div className="flex items-center justify-between px-32 py-6">
            {steps.map((step, index) => (
              <React.Fragment key={step.number}>
                <div className="flex flex-col items-center">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full border-2 transition-all ${
                      currentStep === step.number
                        ? 'border-[#596AF4] bg-[#596AF4] text-white'
                        : currentStep > step.number
                        ? 'border-[#596AF4] bg-[#596AF4] text-white'
                        : 'border-gray-300 bg-white text-gray-400 dark:border-gray-600 dark:bg-[#222222]'
                    } ${
                      step.number === 3 && !uploadResult
                        ? 'cursor-not-allowed opacity-50'
                        : 'cursor-default'
                    }`}
                  >
                    {currentStep > step.number ? (
                      <CheckCircle2 size={24} />
                    ) : (
                      <span className="text-lg font-semibold">
                        {step.number}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 text-center">
                    <p
                      className={`text-sm font-medium ${
                        currentStep === step.number
                          ? 'text-[#596AF4]'
                          : currentStep > step.number
                          ? 'text-[#596AF4]'
                          : 'text-gray-500 dark:text-gray-400'
                      }`}
                    >
                      {step.title}
                    </p>
                  </div>
                </div>
                {index < steps.length - 1 && (
                  <div
                    className={`mx-4 h-1 flex-1 transition-all ${
                      currentStep > step.number
                        ? 'bg-[#596AF4]'
                        : 'bg-gray-300 dark:bg-gray-600'
                    }`}
                  />
                )}
              </React.Fragment>
            ))}
          </div>
          {/* Next button - shows "Download Report" in step 3 */}
          <div className="flex items-center justify-end">
            <Button
              color="primary"
              onPress={currentStep === 3 ? handleExportData : handleNext}
              isDisabled={
                (currentStep === 1 && isSaving) ||
                (currentStep === 2 &&
                  (!selectedFile || !startDate || !endDate || isUploading)) ||
                (currentStep === 3 && isExporting)
              }
              isLoading={
                (currentStep === 1 && isSaving) ||
                (currentStep === 2 && isUploading)
              }
              startContent={
                currentStep === 3 && !isExporting && <Download size={18} />
              }
            >
              {(() => {
                if (currentStep === 1 && isSaving) return <Spinner size="sm" />;
                if (currentStep === 2 && isUploading) return 'Uploading...';
                if (currentStep === 3 && isExporting) return 'Exporting...';
                if (currentStep === 3) return 'Download Report';
                return 'Next';
              })()}
              {currentStep !== 3 && <ChevronRight size={18} />}
            </Button>
          </div>
        </div>
      )}

      {/* Step Content */}
      <div className="">
        {currentStep === 1 && <div>{overtimeTable}</div>}

        {currentStep === 2 && (
          <div className="flex flex-col items-center justify-center space-y-6">
            {/* <h2 className="text-xl font-semibold text-black dark:text-white">
              {tx('Upload Salary File')}
            </h2> */}
            {/* File Upload Section */}
            <div className="">
              {/* <label className="mb-2 block text-sm font-medium text-black dark:text-white">
                File <span className="text-red-500">*</span>
              </label> */}
              {!selectedFile ? (
                <div className="w-full">
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleFileChange}
                    className="hidden"
                    id="salary-file-upload"
                    accept=".xlsx,.xls,.csv"
                    disabled={isUploading}
                  />
                  <label
                    htmlFor="salary-file-upload"
                    className="flex w-full max-w-md cursor-pointer items-center gap-2 rounded-[8px] border border-[#E4E4E7] bg-[#F4F4F5] px-[10px] py-3 text-sm text-black hover:bg-[#E4E4E7] dark:bg-[#222222] dark:text-white dark:hover:bg-[#333333]"
                  >
                    <Upload size={20} />
                    <span>{tx('Choose Excel or CSV File')}</span>
                  </label>
                </div>
              ) : (
                <label
                  htmlFor="salary-file-upload"
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 py-2 dark:bg-[#222222]"
                  onClick={() => {
                    if (fileInputRef.current) {
                      fileInputRef.current.value = '';
                    }
                  }}
                >
                  <div className="flex items-center gap-3">
                    <FileText size={20} className="text-[#596AF4]" />
                    <div className="flex justify-between gap-3">
                      <p className="text-sm font-medium text-black dark:text-white">
                        {selectedFile.name}
                      </p>
                      <p className="flex items-center text-xs text-gray-500 dark:text-gray-400">
                        {(selectedFile.size / 1024).toFixed(2)} KB
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      handleRemoveFile();
                    }}
                    className="rounded p-1 hover:bg-gray-200 dark:hover:bg-gray-700"
                    disabled={isUploading}
                  >
                    <X size={18} />
                  </button>

                  {/* Hidden input stays active */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    id="salary-file-upload"
                    onChange={handleFileChange}
                    accept=".xlsx,.xls,.csv"
                  />
                </label>
              )}
              {/* <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {tx('Expected columns: LoginId, Full Name, salary')}
              </p> */}
            </div>
            <div className="w-full">
              {isParsing ? (
                <div className="flex items-center justify-center py-8">
                  <Spinner size="lg" />
                  <span className="ml-3 text-sm text-gray-500 dark:text-gray-400">
                    {tx('Parsing file...')}
                  </span>
                </div>
              ) : parsedFileData.length > 0 ? (
                <div className="custom-scroll max-h-[400px] overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <Table
                    aria-label={tx('File Preview Table')}
                    removeWrapper
                    classNames={{
                      th: 'bg-gray-50 dark:bg-[#333333] sticky top-0 z-10',
                      td: 'dark:bg-[#222222]'
                    }}
                  >
                    <TableHeader>
                      <TableColumn>{tx('LoginId')}</TableColumn>
                      <TableColumn>{tx('Full Name')}</TableColumn>
                      <TableColumn>{tx('Salary')}</TableColumn>
                    </TableHeader>
                    <TableBody
                      emptyContent={
                        <div className="flex flex-col items-center justify-center py-8">
                          <Image
                            width={100}
                            height={100}
                            alt="No data"
                            src={no_data}
                          />
                          <p className="mt-2 text-sm text-gray-500">
                            {tx('No data found')}
                          </p>
                        </div>
                      }
                    >
                      {parsedFileData.map((row, index) => (
                        <TableRow key={index}>
                          <TableCell className="text-black dark:text-white">
                            {row.loginId || '-'}
                          </TableCell>
                          <TableCell className="text-black dark:text-white">
                            {row.fullName || '-'}
                          </TableCell>
                          <TableCell className="text-black dark:text-white">
                            {row.salary || '-'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="custom-scroll max-h-[400px] overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <Table
                    aria-label={tx('File Preview Table')}
                    removeWrapper
                    classNames={{
                      th: 'bg-gray-50 dark:bg-[#333333] sticky top-0 z-10',
                      td: 'dark:bg-[#222222]'
                    }}
                  >
                    <TableHeader>
                      <TableColumn>{tx('LoginId')}</TableColumn>
                      <TableColumn>{tx('Full Name')}</TableColumn>
                      <TableColumn>{tx('Salary')}</TableColumn>
                    </TableHeader>
                    <TableBody
                      emptyContent={
                        <div className="flex flex-col items-center justify-center py-8">
                          <Image
                            width={100}
                            height={100}
                            alt="No data"
                            src={no_data}
                          />
                          <p className="mt-2 text-sm text-gray-500">
                            {tx('No data found')}
                          </p>
                        </div>
                      }
                    >
                      <></>
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        )}

        {currentStep === 3 && (
          <div className="space-y-6">
            {uploadResult && uploadResult.payload && (
              <div className="space-y-4">
                {/* Validation Results Table */}
                {uploadResult.payload.validations &&
                uploadResult.payload.validations.length > 0 ? (
                  <div className="custom-scroll max-h-[500px] overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700">
                    <Table
                      aria-label={tx('Validation Results Table')}
                      removeWrapper
                      classNames={{
                        th: 'bg-gray-50 dark:bg-[#333333] sticky top-0 z-10',
                        td: 'dark:bg-[#222222]'
                      }}
                    >
                      <TableHeader>
                        <TableColumn>{tx('Internal ID')}</TableColumn>
                        <TableColumn>{tx('Employee Name')}</TableColumn>
                        <TableColumn>{tx('Team')}</TableColumn>
                        <TableColumn>{tx('Overtime Date')}</TableColumn>
                        <TableColumn>{tx('Start Time')}</TableColumn>
                        <TableColumn>{tx('End Time')}</TableColumn>
                        <TableColumn>{tx('Total Hours')}</TableColumn>
                        <TableColumn>{tx('Objective')}</TableColumn>
                        <TableColumn>{tx('Calc.Total Hours')}</TableColumn>
                        <TableColumn>{tx('Basic Salary')}</TableColumn>
                        <TableColumn>{tx('Overtime Fee')}</TableColumn>
                        <TableColumn>{tx('Meal Fee')}</TableColumn>
                        <TableColumn>{tx('Total Fee')}</TableColumn>
                        <TableColumn>{tx('Day of Week')}</TableColumn>
                        <TableColumn>{tx('Holiday')}</TableColumn>
                      </TableHeader>
                      <TableBody
                        emptyContent={
                          <div className="flex flex-col items-center justify-center py-8">
                            <Image
                              width={100}
                              height={100}
                              alt="No data"
                              src={no_data}
                            />
                            <p className="mt-2 text-sm text-gray-500">
                              {tx('No validation results')}
                            </p>
                          </div>
                        }
                      >
                        {uploadResult.payload.validations.map(
                          (validation, index) => (
                            <TableRow key={index}>
                              <TableCell className="text-black dark:text-white">
                                {validation.internalId || '-'}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.employeeName}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.team}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.overtimeDate || '-'}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.startTime || '-'}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.endTime || '-'}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.totalHours || '-'}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.objective || '-'}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.calTotalHours || '-'}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                ${validation.basicSalary.toFixed(2)}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                ${validation.overtimeFee.toFixed(2)}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                ${validation.mealFee.toFixed(2)}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                ${validation.totalFee.toFixed(2)}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.dayOfWeek || '-'}
                              </TableCell>
                              <TableCell className="text-black dark:text-white">
                                {validation.holiday || '-'}
                              </TableCell>
                            </TableRow>
                          )
                        )}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12">
                    <Image
                      width={150}
                      height={150}
                      alt="No data"
                      src={no_data}
                    />
                    <p className="mt-4 text-sm text-gray-500">
                      {tx('No results available')}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
