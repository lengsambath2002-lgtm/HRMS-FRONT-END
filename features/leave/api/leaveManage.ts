import ihttps from '@/lib/api/ihttp';
import toast from 'react-hot-toast';
import debounce from 'lodash.debounce';
import { errorMessage } from '@/features/employees/api/management';
export const showToast = debounce((message) => {
  toast.error(message);
}, 100);

export const leaveManagementList = async (request: any) => {
  try {
    let query = `team/leave-requests?startDate=${request.startDate}&endDate=${request.endDate}&page=${request.pageable.page}&size=${request.pageable.size}&sortDirection=${request.pageable.sort}`;
    if (request.dvsn_CD) {
      query += `&dvsn_CD=${request.dvsn_CD}`;
    }
    const response = await ihttps.get(query);
    return response;
  } catch (error) {
    // showToast(`API is error: ${error}`);
    // console.log('Error', error);
    return error;
  }
};

export const getleavemsByID = async (leaveid: any, userId: any) => {
  try {
    const response = await ihttps.get(
      `admin/leave/leaveRequestById/${leaveid}/${userId}`
    );
    return response;
  } catch (error) {
    showToast(`API is error: ${errorMessage(error)}`);
    // console.log('error', error);
    return error;
  }
};
/** HR deletes a leave request (with its history and attachment). Throws on failure. */
export const deleteLeaveAsHr = (leaveId: number | string) =>
  ihttps.delete(`admin/leave-requests/${leaveId}`);

export const upDateStatusLeave = async (
  leaveStatus: string,
  leaveId: number[]
) => {
  try {
    const token = localStorage.getItem('token');
    const leaveIds = leaveId.join(',');
    const response = await ihttps.put(
      `team/leave-requests/${leaveIds}/status/${leaveStatus}`,
      null,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );
    return response.data;
  } catch (error) {
    console.log('error', error);
    throw error;
  }
};

//update leave status new api
export const upDateNewStatusLeave = async (
  status: string,
  leaveId: number | number[]
) => {
  try {
    const idPath = Array.isArray(leaveId) ? leaveId.join(',') : String(leaveId);
    const response = await ihttps.put(
      `team/leave-requests/${idPath}/status/${status}`,
      null,
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );
    return response.data;
  } catch (error) {
    throw error;
  }
};

// Update annual leave balance for multiple users using the correct API endpoint
export const updateAnnualLeaveBalanceMultiple = async (request: {
  login_id: string | string[];
  annual_leave_balance: number;
}) => {
  try {
    let queryString = '';
    if (Array.isArray(request.login_id)) {
      request.login_id.forEach((id, index) => {
        queryString += `${index === 0 ? '' : '&'}login_id=${id}`;
      });
    } else {
      queryString += `login_id=${request.login_id}`;
    }
    queryString += `&annual_leave_balance=${request.annual_leave_balance}`;
    const response = await ihttps.put(
      `admin/leave_balance/update/annual_leave_balance?${queryString}`,
      null
    );

    return response;
  } catch (error) {
    console.error('Error updating annual leave balance:', error);
    throw error;
  }
};
