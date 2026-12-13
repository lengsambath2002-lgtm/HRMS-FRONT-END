import ihttps from '@/lib/api/ihttp';
import { showToast } from '@/features/leave/api/leaveManage';
import { errorMessage } from '@/features/employees/api/management';

export const myOverTime = async (request: any) => {
  return ihttps.get(
    `overtime/my_overtime_request?startDate=${request.startDate}&endDate=${request.endDate}&page=${request.pageable.page}&size=${request.pageable.size}&sort=${request.pageable.sort[0]}`
  );
};

export const allOverTimeRuquest = async (request: any) => {
  try {
    let query = `new/manager/admin/overtime/allOvertimeRequest?startDate=${request.startDate}&endDate=${request.endDate}&page=${request.pageable.page}&size=${request.pageable.size}&sortDirection=${request.pageable.sort}`;
    if (request.dvsn_CD) {
      query += `&dvsn_CD=${request.dvsn_CD}`;
    }
    return ihttps.get(query);
  } catch (error) {
    showToast(`API is error: ${errorMessage(error)}`);
    // console.log('Error', error);
  }
};

/** The employee withdraws their own overtime request before the final approval. */
export const cancelMyOvertime = (overtimeId: number | string) =>
  ihttps.post(`overtime/${overtimeId}/cancel`);

export const addOverTime = async (requestBody: any) => {
  return ihttps.post(`overtime/request`, requestBody);
};

export const overTimeRequestByID = async (overTimeRequestId: any) => {
  const response = ihttps.get(
    `/overtime/overtime_request_id/${overTimeRequestId}`
  );
  return response;
};

// export const upDateOvertime = async (param: any, requestBody: any) => {
//   try {
//     const response = await ihttps.put(
//       `overtime/overTimeRequest/${param}`,
//       requestBody
//     );
//     return response;
//   } catch (error) {
//     // console.log('error', error);
//     return error;
//   }
// };

// export const upDateStatus = async (
//   overtime_overtime_request_id: any,
//   userId: any,
//   updateStatus: any
// ) => {
//   try {
//     const requestBody = { updateStatus };
//     const response = await ihttps.put(
//       `manager/admin_overtime_request/${overtime_overtime_request_id}/${userId}updateStatus`,
//       requestBody.updateStatus,
//       {
//         headers: {
//           'Content-Type': 'application/json'
//         }
//       }
//     );
//     return response;
//   } catch (error) {
//     // console.log('error', error);
//     return error;
//   }
// };

export const upDateNewStatusOvertime = async (
  overtime_request_id: number[],
  overtimeStatus: string
) => {
  try {
    const token = localStorage.getItem('token');
    const overtimeIds = overtime_request_id.join(',');
    const response = await ihttps.put(
      `/manager/admin/overtime/updateOvertime/${overtimeIds}/${overtimeStatus}`, // Append status as query param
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

/** HR deletes an overtime request (with its approvals and history). Throws on failure. */
export const deleteOvertimeAsHr = (overtimeId: number | string) =>
  ihttps.delete(`new/manager/admin/overtime/${overtimeId}`);

export const deleteOverTime = async (overtimeRequestId: any) => {
  try {
    const response = await ihttps.delete(
      `new/manager/admin/overtime/${overtimeRequestId}`,
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );
    return response;
  } catch (error) {
    return error;
  }
};

export const getOvertimeType = async () => {
  try {
    const response = await ihttps.get(`/overtime/overtime_types`);
    return response;
  } catch (error) {
    return error;
  }
};
export const updateOvertime = async (
  overtimeId: number,
  requestBody: {
    overTimeType: string;
    start_time: { hour: number; minute: number };
    end_time: { hour: number; minute: number };
  }
) => {
  try {
    const response = await ihttps.put(
      `admin/overtime/${overtimeId}`,
      requestBody
    );
    return response;
  } catch (error) {
    console.log('error updating overtime:', error);
    throw error;
  }
};
