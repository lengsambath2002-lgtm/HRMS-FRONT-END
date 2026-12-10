import ihttps from './ihttp';

export const getUseManage = async (useInttId: string) => {
  return ihttps.get(`new/manager/admin/user_management/allUser/${useInttId}`);
};

export const getUsersManagement = async (request: any) => {
  return ihttps.get(
    `admin/user_management/organization?page=${request.pageable.page}&size=${request.pageable.size}&sort=${request.pageable.sort[0]}`
  );
};

export const getDetailUser = async (userId: any) => {
  try {
    const response = await ihttps.get(
      `new/manager/admin/user_management/${userId}`
    );
    return response;
  } catch (error) {
    throw error;
  }
};

export const assignManagers = async (bizplayId: string[], managers: any) => {
  try {
    const response = await ihttps.post(
      `admin/manage-user/${bizplayId.join(',')}/assign-managers`,
      managers
    );
    return response;
  } catch (error) {
    throw error;
  }
};

export const updateAssignManagers = async (
  bizplayId: string[],
  managers: any
) => {
  try {
    const response = await ihttps.put(
      `admin/manage-user/${bizplayId.join(',')}/assign-managers`,
      managers
    );
    return response;
  } catch (error) {
    throw error;
  }
};

export const getUserWithManager = async (bizplayId: string[]) => {
  try {
    const response = await ihttps.get(
      `admin/manage-user/${bizplayId.join(',')}/managers`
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

export const AssignRole = async (bizplayIds: string[], role: string) => {
  try {
    const response = await ihttps.put(
      `admin/user_management/update/user/${bizplayIds.join(',')}/role/${role}`
    );
    return response;
  } catch (error) {
    return error;
  }
};

/** Assign multiple roles so user ends up with all of them (current + new). */
export const AssignRoles = async (bizplayIds: string[], roles: string[]) => {
  if (!roles?.length) return;
  const uniqueRoles = [...new Set(roles.filter(Boolean))];
  if (uniqueRoles.length === 1) {
    return AssignRole(bizplayIds, uniqueRoles[0]);
  }
  try {
    return await ihttps.put(
      `admin/user_management/update/user/${bizplayIds.join(
        ','
      )}/role/${uniqueRoles.join(',')}`
    );
  } catch (_) {
    for (const role of uniqueRoles) {
      await AssignRole(bizplayIds, role);
    }
  }
};

//compare user in organization
export const compareUserInOrganization = async (organizationId: string) => {
  try {
    const response = await ihttps.get(
      `/admin/user_management/compare/${organizationId}`
    );
    return response.data;
  } catch (error) {
    throw error;
  }
};

export const syncUser = async () => {
  return ihttps.post(`admin/user_management/sync`);
};

// Remove user by bizplayId
export const removeUserByBizplayId = async (bizplayId: string) => {
  try {
    const response = await ihttps.put(
      `new/manager/admin/user_management/remove-user/${bizplayId}`
    );
    return response;
  } catch (error) {
    throw error;
  }
};
// Remove account with OTP verification
export const removeAccount = async (
  userId: string,
  useInttId: string,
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

// Function to insert user via approval
export const insertUser = async (userData: {
  userId: string;
  status: string;
  activeStatus: string;
  use_INTT_ID: string;
  eml: string;
  dvsn_NM: string;
  prfl_PHTG: string;
  jbcl_NM: string;
  clph_NO: string;
  flnm: string;
  dvsn_CD: string;
  clph_NTNL_CD: string;
  emp_NO: string;
  etr_DT: string;
}) => {
  try {
    const response = await ihttps.post(
      `/admin/user_management/insert_user`,
      userData
    );
    const data = await response.data;
    return data;
  } catch (error) {
    throw error;
  }
};

// Get all work hours
export const getAllWorkHours = async () => {
  try {
    const response = await ihttps.get(`admin/hourset/getAllHourSet`);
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

// Get all work types
export const getAllWorkTypes = async () => {
  try {
    const response = await ihttps.get(`admin/WorkHour_set/AllWorkHOurs`);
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
    return response.data;
  } catch (error: any) {
    const message = error?.data?.message;
    throw new Error(message);
  }
};

//compare user info
export const compareUserInfo = async (
  userId: string,
  organizationId: string
) => {
  try {
    const response = await ihttps.get(
      `/subordinate/compare/info/${userId}/${organizationId}`
    );
    return response.data;
  } catch (error) {
    throw error;
  }
};

//sync user info
export const syncUserInfo = async (
  bizplayId: string,
  organizationId: string
) => {
  try {
    const response = await ihttps.post(
      `/subordinate/sync/${bizplayId}/${organizationId}`
    );
    return response.data;
  } catch (error) {
    console.log('error', error);
    throw error;
  }
};
