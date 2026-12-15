import ihttps from '@/lib/api/ihttp';
import { invalidateShared, sharedRequest } from '@/lib/sharedRequest';

/** All active users of my company (HR admins). */
export const getUseManage = async () => {
  return ihttps.get(`admin/user_management/users`);
};

export const assignManagers = async (loginId: string[], managers: any) => {
  try {
    const response = await ihttps.post(
      `admin/manage-user/${loginId.join(',')}/assign-managers`,
      managers
    );
    return response;
  } catch (error) {
    throw error;
  }
};

export const updateAssignManagers = async (
  loginId: string[],
  managers: any
) => {
  try {
    const response = await ihttps.put(
      `admin/manage-user/${loginId.join(',')}/assign-managers`,
      managers
    );
    return response;
  } catch (error) {
    throw error;
  }
};

export const getUserWithManager = async (loginId: string[]) => {
  try {
    const response = await ihttps.get(
      `admin/manage-user/${loginId.join(',')}/managers`
    );
    return response;
  } catch (error) {
    throw error;
  }
};

export const listUserMoreDetail = async (user_id: string | number) => {
  try {
    const response = await ihttps.get(
      `admin/leave_balance/get/leave_balance/${user_id}`
    );
    return response;
  } catch (error) {
    throw error;
  }
};

export const updateUserInformation = async (
  user_id: string | number,
  requestBody: any // Accept full object
) => {
  try {
    const response = await ihttps.put(
      `admin/leave_balance/update/leave_balance/${user_id}`,
      requestBody,
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );
    return response.data;
  } catch (error: any) {
    const message =
      error.response?.data?.detail ||
      error.response?.data?.message ||
      error.message ||
      'Unknown error occurred';

    throw new Error(message);
  }
};

export const AssignRole = async (loginIds: string[], role: string) => {
  try {
    const response = await ihttps.put(
      `admin/user_management/update/user/${loginIds.join(',')}/role/${role}`
    );
    return response;
  } catch (error) {
    return error;
  }
};

/**
 * Set the users' roles to exactly `roles` in one call. The backend's
 * PUT .../update/user/{loginIds}/role/{r1,r2} replaces the whole set, so there is no
 * one-call-per-role fallback (each such call would replace the previous one). Errors are thrown.
 */
export const AssignRoles = async (loginIds: string[], roles: string[]) => {
  const uniqueRoles = Array.from(new Set((roles || []).filter(Boolean)));
  if (!uniqueRoles.length) return;
  return ihttps.put(
    `admin/user_management/update/user/${loginIds
      .map(encodeURIComponent)
      .join(',')}/role/${uniqueRoles.join(',')}`
  );
};

export const syncUser = async () => {
  return ihttps.post(`admin/user_management/sync`);
};

// Remove user by loginId
export const removeUserByLoginId = async (loginId: string) => {
  try {
    const response = await ihttps.put(
      `admin/user_management/users/${encodeURIComponent(loginId)}/remove`
    );
    return response;
  } catch (error) {
    throw error;
  }
};
// Remove account with OTP verification
export const removeAccount = async (
  userId: string,
  useInttId: string | undefined,
  otpCode: string
) => {
  try {
    const token = localStorage.getItem('tid');
    const res = await ihttps.put(
      '/summary/delete-auth',
      {
        userId,
        useInttId,
        otpCode
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    return res.data;
  } catch (error) {
    throw error;
  }
};

/**
 * GET /admin/hourset/catalog → { hourSets, workTypes }: both work-hour lists in one call.
 * The screens that need both (UpdateWorkHoursModal, update-user-info) ask for them at the same
 * time, so the reply is shared for a moment; createHours drops it.
 */
export const getWorkHourCatalog = () =>
  sharedRequest(
    'hourCatalog',
    () => ihttps.get('admin/hourset/catalog'),
    3_000
  ) as Promise<any>;

const catalogError = (error: any) =>
  new Error(
    error?.response?.data?.detail ||
      error?.response?.data?.message ||
      error?.data?.message ||
      error?.message ||
      'Unknown error occurred'
  );

// Get all work hours (the catalog's hourSets, shaped like the old getAllHourSet reply)
export const getAllWorkHours = async () => {
  try {
    const response = await getWorkHourCatalog();
    return {
      ...response.data,
      payload: response.data?.payload?.hourSets ?? []
    };
  } catch (error: any) {
    throw catalogError(error);
  }
};

// Get all work types (the catalog's workTypes, shaped like the old AllWorkHOurs reply)
export const getAllWorkTypes = async () => {
  try {
    const response = await getWorkHourCatalog();
    return {
      ...response.data,
      payload: response.data?.payload?.workTypes ?? []
    };
  } catch (error: any) {
    throw catalogError(error);
  }
};

// Create custom work hours
export const createHours = async (requestBody: {
  startWorkTime: string;
  endWorkTime: string;
  workHourSetId?: number;
}) => {
  try {
    const response = await ihttps.post(
      `admin/hourset/createHours`,
      requestBody,
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );
    // the next read of the work hours includes the new one
    invalidateShared('hourCatalog');
    return response.data;
  } catch (error: any) {
    const message = error?.data?.message;
    throw new Error(message);
  }
};
