import { API_URL } from '@/lib/api/ihttp';
import { showToast } from '@/features/leave/api/leaveManage';
import { MOCK_MODE, mockFetch } from '@/lib/mock';

// Demo mode answers file calls from lib/mock instead of the network.
const doFetch = (url: string, init: RequestInit) =>
  MOCK_MODE ? mockFetch(url, init) : fetch(url, init);

export const uploadSalaryFile = async (
  file: File,
  startDate: string,
  endDate: string
) => {
  try {
    const token = localStorage.getItem('tid');
    if (!token) {
      throw new Error('Missing access token');
    }

    // Create FormData
    const formData = new FormData();
    formData.append('file', file);

    // Upload for validation (returns JSON)
    const uploadUrl = `${API_URL}/admin/salary-import/upload?startDate=${encodeURIComponent(
      startDate
    )}&endDate=${encodeURIComponent(endDate)}`;

    const response = await doFetch(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: formData
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.message || 'Upload failed');
    }
    return data;
  } catch (error: any) {
    const errorMessage =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to upload salary file';
    showToast(`Error: ${errorMessage}`);
    throw error;
  }
};

/**
 * POST /admin/salary-import/export-overtime with file + startDate/endDate;
 * returns Excel file and triggers download.
 */
export const exportOvertimeExcel = async (
  file: File,
  startDate: string,
  endDate: string
): Promise<void> => {
  const token = localStorage.getItem('tid');
  if (!token) {
    throw new Error('Missing access token');
  }
  const formData = new FormData();
  formData.append('file', file);
  const url = `${API_URL}/admin/salary-import/export-overtime?startDate=${encodeURIComponent(
    startDate
  )}&endDate=${encodeURIComponent(endDate)}`;
  const response = await doFetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`
    },
    body: formData
  });
  if (!response.ok) {
    const text = await response.text();
    let message = 'Export failed';
    try {
      const json = JSON.parse(text);
      message = json?.message || message;
    } catch {
      message = text || message;
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition');
  let fileName = `overtime_import_${startDate}_to_${endDate}.xlsx`;
  if (disposition) {
    const match = /filename[*]?=(?:UTF-8'')?["']?([^"'\s;]+)["']?/i.exec(
      disposition
    );
    if (match?.[1]) fileName = decodeURIComponent(match[1].trim());
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
};

/**
 * GET /admin/salary-import/download-template
 * Fetches the Excel template as binary and triggers download so the file opens correctly.
 */
export const downloadSalaryImportTemplate = async (): Promise<void> => {
  const token = localStorage.getItem('tid');
  if (!token) {
    throw new Error('Missing access token');
  }
  const url = `${API_URL}/admin/salary-import/download-template`;
  const response = await doFetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  if (!response.ok) {
    const text = await response.text();
    let message = 'Download failed';
    try {
      const json = JSON.parse(text);
      message = json?.message || message;
    } catch {
      message = text || message;
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition');
  let fileName = 'salary_import_template.xlsx';
  if (disposition) {
    const match = /filename[*]?=(?:UTF-8'')?["']?([^"'\s;]+)["']?/i.exec(
      disposition
    );
    if (match?.[1]) fileName = decodeURIComponent(match[1].trim());
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
};
