// import ihttp, { api, api_test } from '@/lib/api/ihttp';
import ihttps, { API_URL } from '@/lib/api/ihttp';
import { MOCK_MODE, mockFetch } from '@/lib/mock';

/* ----- My leaves -----*/
export const myLeave = async (request: any) => {
  try {
    const response = await ihttps.get(
      `leave/my_leaves?startDate=${request.startDate}&endDate=${request.endDate}&page=${request.pageable.page}&size=${request.pageable.size}&sort=${request.pageable.sort[0]}`
    );
    return response;
  } catch (error) {
    return error;
  }
};

/* -----  Request leaves ----- */
export const addleave = async (requestBody: any) => {
  try {
    const response = await ihttps.post(`leave/request`, requestBody);
    return response.data;
  } catch (error) {
    throw error;
  }
};

export const deleteMyLeave = async (id: any) => {
  try {
    const response = await ihttps.delete(`leave/delete/leave/${id}`);
    return response;
  } catch (error) {
    return error;
  }
};

export const updateMyLeave = async (id: any, requestBody: any) => {
  try {
    const response = await ihttps.put(
      `leave/updateleaveRequest/${id}?leaveTypeId=${requestBody.leaveTypeId}&startDate=${requestBody.startDate}&endDate=${requestBody.endDate}&reason=${requestBody.reason}&startShift=${requestBody.startShift}&endShift=${requestBody.endShift}&approverLoginId=${requestBody.approverLoginId}&referrerLoginIds=${requestBody.referrerLoginIds}`
    );
    return response;
  } catch (error) {
    return error;
  }
};

/** The employee cancels their own request while nobody has approved it yet. Throws on failure. */
/** The employee withdraws their own request before the final approval (kept as CANCELLED). */
export const cancelMyLeave = (leaveId: number | string) =>
  ihttps.post(`leave/${leaveId}/cancel`);

export const getLeaveById = (id: any) => {
  return ihttps.get(`leave/getLeaveBy/${id}`);
};

/* -----  List leave type ----- */
export const leavesTypes = async (): Promise<any> => {
  try {
    const response = await ihttps.get(`leave/leave_types`);
    return response;
  } catch (error) {
    throw error;
  }
};

export const request = () => {
  return ihttps.post(`leave/request`);
};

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
/* -----  Get all leave by department in timeframe (Calendar)  ----- */
export const calendarOfDepartment = async (request: any) => {
  try {
    let query = `leave/get/all/leave/team/calendar?start_date=${request.startDate}&end_date=${request.endDate}`;
    if (request.dvsn_CD) {
      query += `&dvsn_CD=${request.dvsn_CD}`;
    }
    const response = await ihttps.get(query);
    return response;
  } catch (error) {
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
