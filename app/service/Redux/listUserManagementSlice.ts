import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface Organization {
  id: string;
  name: string;
}

interface Department {
  id: number;
  name: string;
  departmentCode: string;
  parentDepartmentCode: string;
  managerId: string;
  organization: Organization;
}

interface DefaultWorkHour {
  id: number;
  startWorkTime: string;
  endWorkTime: string;
}

interface User {
  id: number;
  name: string;
  fullName: string;
  email: string;
  phone: string;
  position: string;
  profilePhoto: string;
  roles: string;
  bizplayId: string;
  default_work_hour: DefaultWorkHour;
  department: Department;
}

interface ListUserState {
  users: User[];
}

const initialState: ListUserState = {
  users: []
};

const listUserManagementSlice = createSlice({
  name: 'listUserManagement',
  initialState,
  reducers: {
    setUsers(state, action: PayloadAction<User[]>) {
      state.users = action.payload;
    }
  }
});

// Export actions and reducer
export const { setUsers } = listUserManagementSlice.actions;
export default listUserManagementSlice.reducer;
