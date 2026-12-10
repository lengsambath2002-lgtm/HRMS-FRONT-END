import ihttps from './ihttp';
import { api_local } from './BizWeb/inteceptor';
export const attendancesDepartment = async (department_id: number) => {
  return ihttps.get(`admin/attendances/organization=${department_id}`);
};

// export const attendancesByUser = (request: any) => {
//   return ihttps.get(
//     `attendance/AttendenceByUser?startDate=${request.startDate}&endDate=${request.endDate}&page=${request.pageable.page}&size=${request.pageable.size}&sort=${request.pageable.sort[0]}`
//   );
// };
export const attendancesByUser = (request: any) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  let url = `attendance/AttendenceByUser_present?startDate=${request.startDate}&endDate=${request.endDate}`;
  if (request?.filter) {
    url += `&filter=${request.filter}`;
  }
  return ihttps.get(url, {
    headers: {
      Authorization: `Bearer ${tid}`
    }
  });
};

export const getNewAttendancesOrganization = async (request: any) => {
  const { startDate, endDate, dvsn_CD } = request;
  let query = `/new/manager/admin/attendances/ledger?startDate=${startDate}&endDate=${endDate}`;

  // Add dvsn_CD to query if provided
  if (dvsn_CD && dvsn_CD.trim() !== '') {
    query += `&dvsn_CD=${dvsn_CD}`;
  }
  const response = await ihttps.get(query);
  return response;
};

export const getUserAttendanceDetail = (request: {
  bizplayId: string;
  startDate: string;
  endDate: string;
  filter?: string;
}) => {
  const { bizplayId, startDate, endDate, filter } = request;
  let url = `/new/manager/admin/attendances/userAttendances?startDate=${startDate}&endDate=${endDate}&bizplayId=${bizplayId}`;
  if (filter) {
    url += `&filter=${filter}`;
  }
  return ihttps.get(url);
};

export const getUserAttendanceDetailWithDetail = (request: any) => {
  const { startDate, endDate, bizplayId, dvsn_CD } = request;
  return ihttps.get(
    `/new/manager/admin/attendances/users_attendance_detail?startDate=${startDate}&endDate=${endDate}&bizplayId=${bizplayId}&dvsn_CD=${dvsn_CD}`
  );
};

export const allAttendancesTotalCount = () => {
  return ihttps.get(`admin/attendances/all-attendance/total/current-date`);
};

export const getAttendanceByID = async (attendanceId: any) => {
  const response = await ihttps.get(`attendance/attendance/${attendanceId}`);
  return response;
};

// Get attendance user by ID
export const getAttendanceUserById = async (user_id: number) => {
  try {
    const response = await ihttps.get(`attendance/attendance/${user_id}`);
    return response;
  } catch (error) {
    // console.error('Error fetching attendance by user:', error);
    throw error;
  }
};

// Update attendance work hours and scan times
export const updateAttendanceWorkHours = async (
  attendanceId: string,
  workHoursData: {
    hourSetId?: number;
    scanTimeIn?: string;
    scanTimeOut?: string;
  }
) => {
  try {
    const response = await ihttps.put(
      `/admin/attendances/${attendanceId}`,
      workHoursData
    );
    return response;
  } catch (error) {
    throw error;
  }
};
export const checkInAttendance = async (request: {
  userId: string;
  useInttId: string;
  otpCode: string;
}) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  try {
    return ihttps.post(`/attendance/check_in_scan_ip`, request, {
      headers: {
        Authorization: `Bearer ${tid}`
      }
    });
  } catch (error) {
    throw error;
  }
};
export const checkOutAttendance = async (request: {
  userId: string;
  useInttId: string;
  otpCode: string;
}) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  try {
    return ihttps.post(`/attendance/check_out_scan_ip`, request, {
      headers: {
        Authorization: `Bearer ${tid}`
      }
    });
  } catch (error) {
    throw error;
  }
};
//Available Checkin and Checkout
export const availableCheckAttendance = async (request: {
  userId: string;
  availableChecking: string;
}) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  return ihttps.put(
    `/admin/user_management/update/available_checking/${request.userId}/${request.availableChecking}`,
    {
      headers: {
        Authorization: `Bearer ${tid}`
      }
    }
  );
};

//Toggle Multiple Device Access
export const toggleMultipleDevice = async (request: {
  userId: string;
  allowMultipleDevice: string;
}) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  return ihttps.put(
    `/admin/manage-user/multi_device/${request.userId}/${request.allowMultipleDevice}`,
    {
      headers: {
        Authorization: `Bearer ${tid}`
      }
    }
  );
};
