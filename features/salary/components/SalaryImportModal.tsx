// 'use client';

// import {
//   Modal,
//   ModalContent,
//   ModalHeader,
//   ModalBody,
//   ModalFooter,
//   Button,
//   Input,
//   Chip
// } from '@nextui-org/react';
// import React, { useState, useRef, useEffect } from 'react';
// import { uploadSalaryFile } from '@/features/salary/api/salaryImport';
// import { showToast } from '@/features/leave/api/leaveManage';
// import { downloadExcel } from '@/lib/api/excel';
// import {
//   Upload,
//   FileText,
//   X,
//   CheckCircle2,
//   XCircle,
//   Download
// } from 'lucide-react';
// import { format } from 'date-fns';
// import toast from 'react-hot-toast';

// interface ValidationResult {
//   rowNumber: number;
//   employeeId: string;
//   employeeName: string;
//   status: 'SUCCESS' | 'FAILED';
//   message: string;
//   salaryMonth: string;
//   salary: number;
// }

// interface UploadResponse {
//   status: boolean;
//   statusCode: number;
//   message: string;
//   payload: {
//     totalRecords: number;
//     successfulRecords: number;
//     failedRecords: number;
//     validations: ValidationResult[];
//     message: string;
//   };
// }

// interface SalaryImportModalProps {
//   isOpen: boolean;
//   setIsOpen: (value: boolean) => void;
// }

// export const SalaryImportModal = ({
//   isOpen,
//   setIsOpen
// }: SalaryImportModalProps) => {
//   const [selectedFile, setSelectedFile] = useState<File | null>(null);
//   const [salaryMonth, setSalaryMonth] = useState<string>('');
//   const [isUploading, setIsUploading] = useState(false);
//   const [uploadResult, setUploadResult] = useState<UploadResponse | null>(null);
//   const fileInputRef = useRef<HTMLInputElement>(null);

//   // Get current month in YYYY-MM format as default
//   const getCurrentMonth = () => {
//     const now = new Date();
//     return format(now, 'yyyy-MM');
//   };

//   // Initialize with current month when modal opens
//   useEffect(() => {
//     if (isOpen && !salaryMonth) {
//       setSalaryMonth(getCurrentMonth());
//     }
//   }, [isOpen, salaryMonth]);

//   // Reset state when modal closes
//   const handleClose = () => {
//     setIsOpen(false);
//     setSelectedFile(null);
//     setUploadResult(null);
//     setSalaryMonth(getCurrentMonth());
//     if (fileInputRef.current) {
//       fileInputRef.current.value = '';
//     }
//   };

//   const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
//     const file = event.target.files?.[0];
//     if (file) {
//       // Validate file type
//       const validExtensions = ['.xlsx', '.xls', '.csv'];
//       const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();

//       if (!validExtensions.includes(fileExtension)) {
//         showToast('Please select a valid Excel (.xlsx, .xls) or CSV file');
//         return;
//       }

//       setSelectedFile(file);
//       setUploadResult(null); // Clear previous results
//     }
//   };

//   const handleRemoveFile = () => {
//     setSelectedFile(null);
//     setUploadResult(null);
//     if (fileInputRef.current) {
//       fileInputRef.current.value = '';
//     }
//   };

//   const handleUpload = async () => {
//     if (!selectedFile) {
//       showToast('Please select a file to upload');
//       return;
//     }

//     if (!salaryMonth || !/^\d{4}-\d{2}$/.test(salaryMonth)) {
//       showToast('Please select a valid salary month in YYYY-MM format');
//       return;
//     }

//     setIsUploading(true);
//     try {
//       const response = await uploadSalaryFile(selectedFile, salaryMonth);
//       setUploadResult(response as UploadResponse);
//       toast.success(`${response.message}`);
//     } catch (error: any) {
//       console.error('Upload error:', error);
//       setUploadResult(null);
//     } finally {
//       setIsUploading(false);
//     }
//   };

//   const handleExportData = () => {
//     if (!uploadResult || !uploadResult.payload.validations) {
//       showToast('No data to export');
//       return;
//     }

//     // Format data for export
//     const exportData = uploadResult.payload.validations.map((validation) => ({
//       'Row Number': validation.rowNumber,
//       'Employee ID': validation.employeeId,
//       'Employee Name': validation.employeeName,
//       'Salary Month': validation.salaryMonth,
//       Salary: `$${validation.salary.toFixed(2)}`
//     }));

//     // Generate filename with salary month
//     const fileName = `salary_import_${salaryMonth}.xlsx`;

//     try {
//       downloadExcel(exportData, fileName);
//       toast.success('Export completed successfully');
//     } catch (error: any) {
//       console.error('Export error:', error);
//       showToast('Failed to export data');
//     }
//   };

//   return (
//     <Modal
//       isOpen={isOpen}
//       onOpenChange={(open) => {
//         if (!open) {
//           handleClose();
//         } else {
//           setIsOpen(true);
//         }
//       }}
//       size="2xl"
//       scrollBehavior="inside"
//       classNames={{
//         base: 'max-h-[70vh]',
//         body: 'py-6 custom-scroll'
//       }}
//     >
//       <ModalContent>
//         {(onClose) => (
//           <>
//             <ModalHeader className="flex flex-col gap-1">
//               <div className="flex items-center gap-2">
//                 <FileText size={24} className="text-[#596AF4]" />
//                 <span>Salary Import</span>
//               </div>
//               <p className="text-sm font-normal text-gray-500">
//                 Import monthly employee salary from Excel or CSV file.
//               </p>
//             </ModalHeader>
//             <ModalBody>
//               <div className="space-y-6">
//                 {/* Salary Month Selection */}
//                 <div>
//                   <label className="mb-2 block text-sm font-medium text-black dark:text-white">
//                     Salary Month <span className="text-red-500">*</span>
//                   </label>
//                   <Input
//                     type="month"
//                     value={salaryMonth}
//                     onChange={(e) => setSalaryMonth(e.target.value)}
//                     className="w-full max-w-xs"
//                     placeholder="YYYY-MM"
//                   />
//                   <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
//                     Select the month for which salary is being imported (format:
//                     YYYY-MM)
//                   </p>
//                 </div>

//                 {/* File Upload Section */}
//                 <div>
//                   <label className="mb-2 block text-sm font-medium text-black dark:text-white">
//                     Salary File <span className="text-red-500">*</span>
//                   </label>
//                   {!selectedFile ? (
//                     <div className="flex items-center gap-2">
//                       <input
//                         ref={fileInputRef}
//                         type="file"
//                         onChange={handleFileChange}
//                         className="hidden"
//                         id="salary-file-upload-modal"
//                         accept=".xlsx,.xls,.csv"
//                         disabled={isUploading}
//                       />
//                       <label
//                         htmlFor="salary-file-upload-modal"
//                         className="flex w-full max-w-md cursor-pointer items-center gap-2 rounded-[8px] border border-[#E4E4E7] bg-[#F4F4F5] px-[10px] py-3 text-sm text-black hover:bg-[#E4E4E7] dark:bg-[#222222] dark:text-white dark:hover:bg-[#333333]"
//                       >
//                         <Upload size={20} />
//                         <span>Choose Excel or CSV File</span>
//                       </label>
//                     </div>
//                   ) : (
//                     <div className="flex items-center justify-between rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 py-2 dark:bg-[#222222]">
//                       <div className="flex items-center gap-3">
//                         <FileText size={20} className="text-[#596AF4]" />
//                         <div className="flex justify-between gap-3">
//                           <p className="text-sm font-medium text-black dark:text-white">
//                             {selectedFile.name}
//                           </p>
//                           <p className="flex items-center text-xs text-gray-500 dark:text-gray-400">
//                             {(selectedFile.size / 1024).toFixed(2)} KB
//                           </p>
//                         </div>
//                       </div>
//                       <button
//                         onClick={handleRemoveFile}
//                         className="rounded p-1 hover:bg-gray-200 dark:hover:bg-gray-700"
//                         disabled={isUploading}
//                       >
//                         <X size={18} />
//                       </button>
//                     </div>
//                   )}
//                   <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
//                     Expected columns: LoginId, Full Name, salary
//                   </p>
//                 </div>

//                 {/* Results Section */}
//                 {uploadResult && (
//                   <div className="space-y-4">
//                     {/* Validation Details Table */}
//                     {uploadResult.payload.validations &&
//                       uploadResult.payload.validations.length > 0 && (
//                         <div className="custom-scroll max-h-96 overflow-y-auto">
//                           <table className="w-full border-collapse text-sm">
//                             <thead className="sticky top-0 bg-white dark:bg-gray-800">
//                               <tr className="border-b border-gray-200 dark:border-gray-700">
//                                 <th className="px-4 py-2 text-left text-sm font-medium text-gray-700 dark:text-gray-300">
//                                   Row
//                                 </th>
//                                 <th className="px-4 py-2 text-left text-sm font-medium text-gray-700 dark:text-gray-300">
//                                   Employee ID
//                                 </th>
//                                 <th className="px-4 py-2 text-left text-sm font-medium text-gray-700 dark:text-gray-300">
//                                   Employee Name
//                                 </th>
//                                 <th className="px-4 py-2 text-left text-sm font-medium text-gray-700 dark:text-gray-300">
//                                   Salary
//                                 </th>
//                               </tr>
//                             </thead>
//                             <tbody>
//                               {uploadResult.payload.validations.map(
//                                 (
//                                   validation: ValidationResult,
//                                   index: number
//                                 ) => (
//                                   <tr
//                                     key={index}
//                                     className="border-b border-gray-100 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800"
//                                   >
//                                     <td className="px-4 py-2 text-sm text-black dark:text-white">
//                                       {validation.rowNumber}
//                                     </td>
//                                     <td className="px-4 py-2 text-sm text-black dark:text-white">
//                                       {validation.employeeId}
//                                     </td>
//                                     <td className="px-4 py-2 text-sm text-black dark:text-white">
//                                       {validation.employeeName}
//                                     </td>
//                                     <td className="px-4 py-2 text-sm text-black dark:text-white">
//                                       ${validation.salary.toFixed(2)}
//                                     </td>
//                                   </tr>
//                                 )
//                               )}
//                             </tbody>
//                           </table>
//                         </div>
//                       )}
//                   </div>
//                 )}
//               </div>
//             </ModalBody>
//             <ModalFooter>
//               <Button
//                 color="danger"
//                 variant="light"
//                 onPress={onClose}
//                 isDisabled={isUploading}
//               >
//                 Close
//               </Button>
//               {uploadResult ? (
//                 <Button
//                   color="success"
//                   variant="flat"
//                   onPress={handleExportData}
//                   startContent={<Download size={18} />}
//                 >
//                   Export
//                 </Button>
//               ) : (
//                 <Button
//                   color="primary"
//                   onPress={handleUpload}
//                   isDisabled={!selectedFile || !salaryMonth || isUploading}
//                   isLoading={isUploading}
//                 >
//                   {isUploading ? 'Uploading...' : 'Upload'}
//                 </Button>
//               )}
//             </ModalFooter>
//           </>
//         )}
//       </ModalContent>
//     </Modal>
//   );
// };
