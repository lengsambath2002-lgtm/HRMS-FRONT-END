import ihttps from '@/lib/api/ihttp';

export const getLeaveAllBalances = async (requestBody: any) => {
  try {
    let query = `subordinate/get/leave_balance_detail?filter_date=${requestBody.filterDate}&page=${requestBody.pageable.page}&size=${requestBody.pageable.size}&sortDirection=${requestBody.pageable.sort}`;
    if (requestBody.dvsn_CD) {
      query += `&dvsn_CD=${requestBody.dvsn_CD}`;
    }
    const response = await ihttps.get(query);
    return response;
  } catch (error) {
    return { success: false, message: 'Failed to fetch leave balances', error };
  }
};

/** Generate the company's leave balances for a period: usable from startDate, expired after endDate. */
export const initializeLeavePeriod = (startDate: string, endDate: string) =>
  ihttps.post('admin/leave_balance/initialize/period', { startDate, endDate });

export const initializeLeaveBalance = async (year: number) => {
  try {
    const response = await ihttps.post(
      `admin/leave_balance/initialize/leave_balance/${year}`,
      {}
    );
    return response;
  } catch (error) {
    throw error;
  }
};

export const deleteLeaveBalanceByYear = async (year: number) => {
  try {
    const response = await ihttps.delete(
      `admin/leave_balance/delete/leave_balance?year=${year}`
    );
    return response;
  } catch (error) {
    throw error;
  }
};

export const updateLeaveBalance = async (
  userId: number,
  leaveTypeBalances: Record<string, number>,
  year?: number
) => {
  try {
    const token = localStorage.getItem('token');
    // Default to current year if not provided
    const currentYear = year ?? new Date().getFullYear();

    const response = await ihttps.put(
      `admin/leave_balance/update/user/${userId}/leave_balance`,
      {
        leaveTypeBalances,
        year: currentYear
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    return response;
  } catch (error) {
    console.log(error);
    throw error;
  }
};
