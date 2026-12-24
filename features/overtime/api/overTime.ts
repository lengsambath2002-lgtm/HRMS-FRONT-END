import ihttps from '@/lib/api/ihttp';
import { showToast } from '@/features/leave/api/leaveManage';
import { errorMessage } from '@/features/employees/api/management';

export const myOverTime = async (request: any) => {
  return ihttps.get(
    `v1/requests/mine?docId=overtime&startDate=${request.startDate}&endDate=${request.endDate}&page=${request.pageable.page}&size=${request.pageable.size}`
  );
};

export const allOverTimeRuquest = async (request: any) => {
  try {
    let query = `v1/approvals?docId=overtime&startDate=${request.startDate}&endDate=${request.endDate}&page=${request.pageable.page}&size=${request.pageable.size}&sortDirection=${request.pageable.sort}`;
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
  ihttps.post(`v1/requests/${overtimeId}/cancel?docId=overtime`);

export const addOverTime = async (requestBody: any) => {
  return ihttps.post(`v1/requests`, {
    docId: 'overtime',
    values: requestBody
  });
};

export const overTimeRequestByID = async (overTimeRequestId: any) => {
  const response = ihttps.get(
    `v1/requests/${overTimeRequestId}?docId=overtime`
  );
  return response;
};

export const upDateNewStatusOvertime = async (
  overtime_request_id: number[],
  overtimeStatus: string
) => {
  try {
    const response = await ihttps.post(`v1/approvals/decide`, {
      docId: 'overtime',
      ids: overtime_request_id,
      decision: overtimeStatus
    });
    return response.data;
  } catch (error) {
    console.log('error', error);
    throw error;
  }
};

/** HR deletes an overtime request (with its approvals and history). Throws on failure. */
export const deleteOvertimeAsHr = (overtimeId: number | string) =>
  ihttps.delete(`admin/overtime-requests/${overtimeId}`);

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
