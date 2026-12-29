import ihttps, { API_URL } from '@/lib/api/ihttp';
import { MOCK_MODE, mockFetch } from '@/lib/mock';

// Leave requests are sent and read through the one Request / Approve API (features/requests/api/requests.ts).
// What is left here: attachments and public holidays used by the leave and overtime dialogs.

/* -----  Upload file ----- */
export const uploadFile = async (file: File) => {
  try {
    const token = localStorage.getItem('tid');
    if (!token) {
      throw new Error('Missing access token');
    }

    // Create FormData
    const formData = new FormData();
    formData.append('file', file);
    const uploadUrl = `${API_URL}/files/upload`;
    // demo mode: answered in the browser (lib/mock)
    const response = await (MOCK_MODE ? mockFetch : fetch)(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: formData
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({
        message: `Upload failed with status ${response.status}`
      }));
      throw new Error(
        errorData.message || `Upload failed with status ${response.status}`
      );
    }
    const data = await response.json();
    return data;
  } catch (error: any) {
    console.error('File upload error:', error);
    throw error;
  }
};

/* -----  Get file by filename ----- */
export const getFile = async (filename: string) => {
  try {
    const token = localStorage.getItem('tid');
    if (!token) {
      throw new Error('Missing access token');
    }
    const fileUrl = `${API_URL}/files/${filename}`;
    if (MOCK_MODE) {
      // demo mode: the mock answers with the stored file's data: URL; fetch that for the bytes
      const meta = await mockFetch(fileUrl, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const url = meta.ok ? (await meta.json())?.payload?.url : null;
      if (!url) throw new Error('File not found');
      return await fetch(url);
    }
    const response = await fetch(fileUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({
        message: `Failed to get file with status ${response.status}`
      }));
      throw new Error(
        errorData.message || `Failed to get file with status ${response.status}`
      );
    }

    return response;
  } catch (error: any) {
    console.error('Get file error:', error);
    throw error;
  }
};

/* -----  Delete file ----- */
export const deleteFile = async (filename: string) => {
  try {
    if (!filename || filename.trim() === '') {
      return null;
    }
    const response = await ihttps.delete(`files/${filename}`);
    return response;
  } catch (error) {
    console.log('error', error);
    throw error;
  }
};
export const getHolidays = async (startDate: string, endDate: string) => {
  try {
    const response = await ihttps.get(`holidays/get/all/holidays`, {
      params: {
        start_date: startDate,
        end_date: endDate
      }
    });
    return response;
  } catch (error) {
    throw error;
  }
};
