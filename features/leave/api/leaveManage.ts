import ihttps from '@/lib/api/ihttp';
import toast from 'react-hot-toast';
import debounce from 'lodash.debounce';
export const showToast = debounce((message) => {
  toast.error(message);
}, 100);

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
