import ihttps from './ihttp';
import toast from 'react-hot-toast';
import debounce from 'lodash.debounce';
import { errorMessage } from './management';
export const getleaveManage = async () => {
  try {
    const response = await ihttps.get(`manager/admin/leave/getAllLeaveRequest`);
    return response;
  } catch (error) {
    return error;
  }
};
export const showToast = debounce((message) => {
  toast.error(message);
}, 100);

export const leaveManagementList = async (request: any) => {
  try {
    let query = `new/manager/admin/leave/getAllLeaveRequest?startDate=${request.startDate}&endDate=${request.endDate}&page=${request.pageable.page}&size=${request.pageable.size}&sortDirection=${request.pageable.sort}`;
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
export const deleteleavemsByID = async (leaveid: any, userId: any) => {
  try {
    const response = await ihttps.delete(
      `/manager/admin/leave/deleteLeaveRequest/${leaveid}/${userId}`
    );
    return response;
  } catch (error) {
    showToast(`API is error: ${errorMessage(error)}`);
    // console.log('error', error);
    return error;
  }
};

export const upDateStatusLeave = async (
  leaveStatus: string,
  leaveId: number[]
) => {
  try {
    const token = localStorage.getItem('token');
    const leaveIds = leaveId.join(',');
    const response = await ihttps.put(
      `manager/admin/leave/updateLeave/${leaveIds}/${leaveStatus}`,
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

// export const upDateNewStatusLeave = async (status: string, leaveId: any) => {
//   try {
//     const response = await ihttps.put(
//       `manager/admin/leave/updateLeave/status/${leaveId}?leaveStatus=${status}`, // Append status as query param
//       {
//         headers: {
//           'Content-Type': 'application/json'
//         }
//       }
//     );
//     // console.log('Response upNewDateStatusLeave', response);
//     return response.data;
//   } catch (error) {
//     // console.log('error', error);
//     throw error;
//   }
// };

//update leave status new api
export const upDateNewStatusLeave = async (
  status: string,
  leaveId: number | number[]
) => {
  try {
    const idPath = Array.isArray(leaveId) ? leaveId.join(',') : String(leaveId);
    const response = await ihttps.put(
      `manager/admin/leave/updateLeave/${idPath}/${status}`,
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

export const updateAnnualLeave = async (userId: number, leaveData: any) => {
  try {
    const response = await ihttps.post(
      `admin/leave_balance/assign/leave_type/${userId}`,
      leaveData
    );
    return response;
  } catch (error) {
    // console.error('Error update annual leave:', error);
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
