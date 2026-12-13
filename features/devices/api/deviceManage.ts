import ihttps from '@/lib/api/ihttp';
import { showToast } from '@/features/leave/api/leaveManage';
import { errorMessage } from '@/features/employees/api/management';

export const fetchAllDevices = async () => {
  try {
    return await ihttps.get(`admin/device-management/devices`);
  } catch (error) {
    showToast(`Failed to fetch devices: ${errorMessage(error)}`);
    throw error;
  }
};

export const processDeviceApproval = async (
  deviceId: string,
  userId: number,
  approved: boolean
) => {
  try {
    return await ihttps.post(`admin/device-management/process-approval`, {
      deviceId,
      userId,
      approved
    });
  } catch (error) {
    showToast(`Failed to process approval: ${errorMessage(error)}`);
    throw error;
  }
};

export const updateDeviceStatus = async (
  deviceId: string,
  userId: number,
  status: 'ACTIVE' | 'INACTIVE'
) => {
  try {
    const response = await ihttps.patch(
      `/admin/device-management/device/${deviceId}/${userId}/status?status=${status}`,
      {},
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );
    return response.data;
  } catch (error) {
    throw error;
  }
};

export const fetchDeviceApprovals = async () => {
  try {
    return await ihttps.get(`admin/device-management/pending-approvals`);
  } catch (error) {
    showToast(`Failed to fetch device approvals: ${errorMessage(error)}`);
    throw error;
  }
};

export const deviceByUserId = async (userId: number) => {
  try {
    return await ihttps.get(`admin/device-management/device/${userId}`);
  } catch (error) {
    showToast(`Failed to fetch device by user id: ${errorMessage(error)}`);
    throw error;
  }
};

export const deleteDevice = async (deviceIds: string | string[]) => {
  try {
    const ids = Array.isArray(deviceIds) ? deviceIds.join(',') : deviceIds;
    return await ihttps.delete(`admin/device-management/devices/${ids}`);
  } catch (error: any) {
    showToast(error.response.data.message);
    throw error;
  }
};
